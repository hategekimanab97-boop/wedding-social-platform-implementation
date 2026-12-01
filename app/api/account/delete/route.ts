import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'

const STORAGE_PAGE_SIZE = 1000

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const authorization = request.headers.get('authorization')
  const accessToken = authorization?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim()
  if (!accessToken) return NextResponse.json({ error: 'Sign in again to delete your account.' }, { status: 401 })

  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    return NextResponse.json({ error: 'A valid password confirmation is required.' }, { status: 400 })
  }
  if (
    !payload ||
    typeof payload !== 'object' ||
    !('password' in payload) ||
    typeof payload.password !== 'string' ||
    payload.password.length === 0 ||
    payload.password.length > 1024
  ) {
    return NextResponse.json({ error: 'A valid password confirmation is required.' }, { status: 400 })
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.error('Account deletion is unavailable because Supabase server credentials are not configured.')
    return NextResponse.json({ error: 'Account deletion is not configured.' }, { status: 500 })
  }

  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { data: authData, error: authError } = await authClient.auth.getUser(accessToken)
  if (authError || !authData.user) {
    return NextResponse.json({ error: 'Your session expired. Sign in again and retry.' }, { status: 401 })
  }
  if (!authData.user.email) {
    return NextResponse.json({ error: 'This account cannot be confirmed with a password.' }, { status: 400 })
  }

  const { error: passwordError } = await authClient.auth.signInWithPassword({
    email: authData.user.email,
    password: payload.password,
  })
  if (passwordError) {
    return NextResponse.json({ error: 'The password is incorrect.' }, { status: 401 })
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  async function listFiles(bucket: string, prefix: string) {
    const paths: string[] = []
    let offset = 0

    while (true) {
      const { data, error } = await admin.storage.from(bucket).list(prefix, {
        limit: STORAGE_PAGE_SIZE,
        offset,
      })
      if (error) throw new Error(`Could not list ${bucket} files: ${error.message}`)

      paths.push(
        ...(data ?? [])
          .filter((entry) => entry.id !== null)
          .map((entry) => `${prefix}/${entry.name}`),
      )
      if ((data?.length ?? 0) < STORAGE_PAGE_SIZE) return paths
      offset += STORAGE_PAGE_SIZE
    }
  }

  const userId = authData.user.id
  const { data: memberships, error: membershipsError } = await admin
    .from('wedding_members')
    .select('wedding_id, role')
    .eq('user_id', userId)

  if (membershipsError) {
    console.error('Could not check account memberships before deletion:', membershipsError.message)
    return NextResponse.json({ error: 'Could not verify account access. Please try again.' }, { status: 500 })
  }

  for (const membership of memberships ?? []) {
    if (membership.role !== 'BRIDE' && membership.role !== 'GROOM') continue
    const { count, error } = await admin
      .from('wedding_members')
      .select('user_id', { count: 'exact', head: true })
      .eq('wedding_id', membership.wedding_id)
      .neq('user_id', userId)
      .in('role', ['BRIDE', 'GROOM'])

    if (error) {
      console.error('Could not check remaining couple managers:', error.message)
      return NextResponse.json({ error: 'Could not verify the remaining couple managers.' }, { status: 500 })
    }
    if (count === 0) {
      return NextResponse.json(
        { error: 'This is the last couple manager. Add another couple manager before deleting this account.' },
        { status: 409 },
      )
    }
  }

  try {
    const prefixes = [
      { bucket: 'profile-images', prefix: userId },
      ...(memberships ?? []).map((membership) => ({
        bucket: 'guest-stories',
        prefix: `${membership.wedding_id}/${userId}`,
      })),
    ]
    const ownedFiles = await Promise.all(
      prefixes.map(async ({ bucket, prefix }) => ({
        bucket,
        paths: await listFiles(bucket, prefix),
      })),
    )

    for (const { bucket, paths } of ownedFiles) {
      for (let start = 0; start < paths.length; start += STORAGE_PAGE_SIZE) {
        const { error } = await admin.storage.from(bucket).remove(paths.slice(start, start + STORAGE_PAGE_SIZE))
        if (error) throw new Error(`Could not remove ${bucket} files: ${error.message}`)
      }
    }
  } catch (error) {
    console.error('Could not remove account-owned profile and story media:', error)
    return NextResponse.json({ error: 'Could not remove account media. Your account was not deleted; please retry.' }, { status: 500 })
  }

  const { error: invitationError } = await admin
    .from('couple_invitations')
    .update({ email: `deleted+${userId}@invalid.example` })
    .eq('used_by', userId)
  if (invitationError) {
    console.error('Could not anonymize the account invitation record:', invitationError.message)
    return NextResponse.json({ error: 'Could not anonymize account records. Please try again.' }, { status: 500 })
  }

  const { error: deleteError } = await admin.auth.admin.deleteUser(userId)
  if (deleteError) {
    console.error('Could not delete the authenticated account:', deleteError.message)
    return NextResponse.json({ error: 'Could not delete the account. Please try again.' }, { status: 500 })
  }

  return NextResponse.json({ deleted: true })
}
