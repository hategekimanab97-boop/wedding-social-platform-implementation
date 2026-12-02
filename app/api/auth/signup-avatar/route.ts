import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { NextResponse, type NextRequest } from 'next/server'

const AVATAR_BUCKET = 'profile-images'
const AVATAR_MAX_BYTES = 5 * 1024 * 1024
const AVATAR_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
}
const SIGNUP_AVATAR_METADATA = ['signup_avatar_token', 'signup_avatar_expires_at', 'signup_avatar_path'] as const

type AvatarIdentity = { userId: string; token: string }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}

function isAvatarPath(value: unknown, userId: string, extension: string): value is string {
  return (
    typeof value === 'string' &&
    new RegExp(
      `^${userId}/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\\.${extension}$`,
      'i',
    ).test(value)
  )
}

function originIsValid(request: NextRequest) {
  const originHeader = request.headers.get('origin')
  if (!originHeader) return false

  let origin: URL
  try {
    origin = new URL(originHeader)
  } catch {
    return false
  }

  const requestHost =
    request.headers.get('x-forwarded-host')?.split(',')[0].trim() || request.headers.get('host')
  const requestProtocol =
    request.headers.get('x-forwarded-proto')?.split(',')[0].trim() ||
    request.nextUrl.protocol.replace(':', '')

  return Boolean(
    requestHost &&
      origin.host === requestHost.toLowerCase() &&
      origin.protocol === `${requestProtocol.toLowerCase()}:`,
  )
}

function getAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!supabaseUrl || !serviceRoleKey) {
    console.error('Signup avatar upload is unavailable because Supabase server credentials are not configured.')
    return null
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

async function readPayload(request: Request): Promise<unknown | null> {
  try {
    return await request.json()
  } catch {
    return null
  }
}

function readIdentity(payload: unknown): AvatarIdentity | null {
  if (
    !isRecord(payload) ||
    typeof payload.userId !== 'string' ||
    !isUuid(payload.userId) ||
    typeof payload.token !== 'string' ||
    payload.token.length < 64 ||
    payload.token.length > 128
  ) {
    return null
  }

  return { userId: payload.userId, token: payload.token }
}

async function findSignupUser(
  admin: NonNullable<ReturnType<typeof getAdminClient>>,
  { userId, token }: AvatarIdentity,
) {
  const { data, error } = await admin.auth.admin.getUserById(userId)
  if (error || !data.user) {
    if (error) console.error('Could not verify the signup avatar owner:', error.message)
    return null
  }

  const metadata = data.user.user_metadata
  const expiresAt =
    isRecord(metadata) && typeof metadata.signup_avatar_expires_at === 'string'
      ? Date.parse(metadata.signup_avatar_expires_at)
      : Number.NaN
  if (
    !isRecord(metadata) ||
    metadata.signup_avatar_token !== token ||
    !Number.isFinite(expiresAt) ||
    expiresAt <= Date.now()
  ) {
    return null
  }

  return data.user
}

async function readProfile(admin: NonNullable<ReturnType<typeof getAdminClient>>, userId: string) {
  const { data, error } = await admin
    .from('profiles')
    .select('avatar_path')
    .eq('id', userId)
    .maybeSingle()
  if (error) {
    console.error('Could not load the signup profile before attaching its image:', error.message)
    return { error: true as const }
  }
  if (!data) return { error: false as const, profile: null }
  return { error: false as const, profile: data }
}

async function clearSignupAvatarMetadata(
  admin: NonNullable<ReturnType<typeof getAdminClient>>,
  userId: string,
  userMetadata: Record<string, unknown>,
) {
  const updatedMetadata = { ...userMetadata }
  for (const key of SIGNUP_AVATAR_METADATA) delete updatedMetadata[key]

  const { error } = await admin.auth.admin.updateUserById(userId, { user_metadata: updatedMetadata })
  if (error) console.error('Could not clear temporary signup avatar metadata:', error.message)
}

export async function POST(request: NextRequest) {
  if (!originIsValid(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  const payload = await readPayload(request)
  const identity = readIdentity(payload)
  if (!identity) return NextResponse.json({ error: 'Invalid signup avatar request.' }, { status: 400 })
  if (!isRecord(payload) || typeof payload.mimeType !== 'string' || !AVATAR_EXTENSIONS[payload.mimeType]) {
    return NextResponse.json({ error: 'Choose a supported image format.' }, { status: 400 })
  }

  const admin = getAdminClient()
  if (!admin) return NextResponse.json({ error: 'Avatar upload is temporarily unavailable.' }, { status: 503 })

  const user = await findSignupUser(admin, identity)
  if (!user || !isRecord(user.user_metadata)) {
    return NextResponse.json({ error: 'Signup avatar authorization is invalid or expired.' }, { status: 403 })
  }

  const { error: profileError, profile } = await readProfile(admin, identity.userId)
  if (profileError) return NextResponse.json({ error: 'Could not load your profile.' }, { status: 500 })
  if (!profile) return NextResponse.json({ error: 'Your signup profile is not ready yet.' }, { status: 409 })
  if (profile.avatar_path) return NextResponse.json({ error: 'A profile image is already attached.' }, { status: 409 })

  const mimeType = payload.mimeType
  const extension = AVATAR_EXTENSIONS[mimeType]
  const currentPath = user.user_metadata.signup_avatar_path
  const path = isAvatarPath(currentPath, identity.userId, extension)
    ? currentPath
    : `${identity.userId}/${crypto.randomUUID()}.${extension}`

  if (path !== currentPath) {
    const updatedMetadata = { ...user.user_metadata, signup_avatar_path: path }
    const { error } = await admin.auth.admin.updateUserById(identity.userId, { user_metadata: updatedMetadata })
    if (error) {
      console.error('Could not authorize the signup avatar path:', error.message)
      return NextResponse.json({ error: 'Could not prepare your profile image upload.' }, { status: 500 })
    }
  }

  const { data, error } = await admin.storage.from(AVATAR_BUCKET).createSignedUploadUrl(path, { upsert: true })
  if (error) {
    console.error('Could not create a signed signup avatar upload:', error.message)
    return NextResponse.json({ error: 'Could not prepare your profile image upload.' }, { status: 502 })
  }

  return NextResponse.json(
    { path: data.path, uploadToken: data.token },
    { headers: { 'Cache-Control': 'private, no-store' } },
  )
}

export async function PUT(request: NextRequest) {
  if (!originIsValid(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  const payload = await readPayload(request)
  const identity = readIdentity(payload)
  if (!identity) return NextResponse.json({ error: 'Invalid signup avatar request.' }, { status: 400 })
  if (
    !isRecord(payload) ||
    typeof payload.path !== 'string' ||
    typeof payload.mimeType !== 'string' ||
    !AVATAR_EXTENSIONS[payload.mimeType] ||
    typeof payload.sizeBytes !== 'number' ||
    !Number.isInteger(payload.sizeBytes) ||
    payload.sizeBytes <= 0 ||
    payload.sizeBytes > AVATAR_MAX_BYTES
  ) {
    return NextResponse.json({ error: 'Invalid signup avatar upload.' }, { status: 400 })
  }

  const admin = getAdminClient()
  if (!admin) return NextResponse.json({ error: 'Avatar upload is temporarily unavailable.' }, { status: 503 })

  const user = await findSignupUser(admin, identity)
  if (!user || !isRecord(user.user_metadata)) {
    return NextResponse.json({ error: 'Signup avatar authorization is invalid or expired.' }, { status: 403 })
  }
  if (user.user_metadata.signup_avatar_path !== payload.path) {
    return NextResponse.json({ error: 'The uploaded profile image does not match this signup.' }, { status: 403 })
  }

  const { error: imageError } = await admin.storage.from(AVATAR_BUCKET).createSignedUrl(payload.path, 60)
  if (imageError) {
    console.error('Could not verify the uploaded signup avatar:', imageError.message)
    return NextResponse.json({ error: 'The profile image has not finished uploading.' }, { status: 409 })
  }

  const { error: profileError, profile } = await readProfile(admin, identity.userId)
  if (profileError) return NextResponse.json({ error: 'Could not load your profile.' }, { status: 500 })
  if (!profile) return NextResponse.json({ error: 'Your signup profile is not ready yet.' }, { status: 409 })
  if (profile.avatar_path && profile.avatar_path !== payload.path) {
    return NextResponse.json({ error: 'A different profile image is already attached.' }, { status: 409 })
  }

  if (!profile.avatar_path) {
    const { data: updatedProfile, error } = await admin
      .from('profiles')
      .update({ avatar_path: payload.path })
      .eq('id', identity.userId)
      .is('avatar_path', null)
      .select('id')
      .maybeSingle()
    if (error) {
      console.error('Could not attach the signup avatar to the profile:', error.message)
      return NextResponse.json({ error: 'Could not attach the profile image.' }, { status: 500 })
    }
    if (!updatedProfile) {
      return NextResponse.json({ error: 'A different profile image is already attached.' }, { status: 409 })
    }

    const { error: trackingError } = await admin.from('media_uploads').insert({
      owner_id: identity.userId,
      bucket: AVATAR_BUCKET,
      path: payload.path,
      mime_type: payload.mimeType,
      size_bytes: payload.sizeBytes,
    })
    if (trackingError) console.error('Could not record the signup avatar upload:', trackingError.message)
  }

  await clearSignupAvatarMetadata(admin, identity.userId, user.user_metadata)
  return NextResponse.json({ attached: true }, { headers: { 'Cache-Control': 'private, no-store' } })
}
