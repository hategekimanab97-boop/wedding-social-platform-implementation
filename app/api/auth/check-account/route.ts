import { NextResponse, type NextRequest } from 'next/server'

const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000
const RATE_LIMIT_MAX_REQUESTS = 10
const requestsByIp = new Map<string, { count: number; resetAt: number }>()

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function userHasEmail(value: unknown, email: string): boolean {
  return isRecord(value) && typeof value.email === 'string' && value.email.toLowerCase() === email
}

function consumeRateLimit(ip: string, now: number): number | null {
  for (const [key, entry] of requestsByIp) {
    if (entry.resetAt <= now) requestsByIp.delete(key)
  }

  const entry = requestsByIp.get(ip)
  if (!entry || entry.resetAt <= now) {
    requestsByIp.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS })
    return null
  }
  if (entry.count >= RATE_LIMIT_MAX_REQUESTS) {
    return Math.max(1, Math.ceil((entry.resetAt - now) / 1000))
  }

  entry.count += 1
  return null
}

export async function POST(request: NextRequest) {
  const originHeader = request.headers.get('origin')
  if (!originHeader) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  let origin: URL
  try {
    origin = new URL(originHeader)
  } catch {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }
  const requestHost =
    request.headers.get('x-forwarded-host')?.split(',')[0].trim() || request.headers.get('host')
  const requestProtocol =
    request.headers.get('x-forwarded-proto')?.split(',')[0].trim() ||
    request.nextUrl.protocol.replace(':', '')
  if (
    !requestHost ||
    origin.host !== requestHost.toLowerCase() ||
    origin.protocol !== `${requestProtocol.toLowerCase()}:`
  ) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  const forwardedIp =
    request.headers.get('x-real-ip') ??
    request.headers.get('x-vercel-forwarded-for') ??
    request.headers.get('x-forwarded-for') ??
    'unknown'
  const clientIp = forwardedIp.split(',')[0].trim()
  const now = Date.now()
  const retryAfter = consumeRateLimit(clientIp, now)
  if (retryAfter !== null) {
    return NextResponse.json(
      { error: 'Too many attempts. Please wait and try again.' },
      { status: 429, headers: { 'Retry-After': String(retryAfter) } },
    )
  }

  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 })
  }

  const email =
    isRecord(payload) && typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : ''
  if (email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 })
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!supabaseUrl || !serviceRoleKey) {
    console.error('Signup account check is unavailable because Supabase server credentials are not configured.')
    return NextResponse.json({ error: 'Account check is temporarily unavailable.' }, { status: 503 })
  }

  let usersUrl: URL
  try {
    usersUrl = new URL('/auth/v1/admin/users', supabaseUrl)
  } catch {
    console.error('Signup account check has an invalid Supabase URL.')
    return NextResponse.json({ error: 'Account check is temporarily unavailable.' }, { status: 503 })
  }
  usersUrl.searchParams.set('filter', email)
  usersUrl.searchParams.set('page', '1')
  usersUrl.searchParams.set('per_page', '1000')

  let usersResponse: Response
  try {
    usersResponse = await fetch(usersUrl, {
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        Accept: 'application/json',
      },
      cache: 'no-store',
    })
  } catch (error) {
    console.error('Signup account check could not reach Supabase Auth:', error)
    return NextResponse.json({ error: 'Account check is temporarily unavailable.' }, { status: 503 })
  }

  if (!usersResponse.ok) {
    console.error(`Signup account check failed with Supabase Auth status ${usersResponse.status}.`)
    return NextResponse.json({ error: 'Account check is temporarily unavailable.' }, { status: 502 })
  }

  let result: unknown
  try {
    result = await usersResponse.json()
  } catch (error) {
    console.error('Signup account check received an invalid response from Supabase Auth:', error)
    return NextResponse.json({ error: 'Account check is temporarily unavailable.' }, { status: 502 })
  }

  if (!isRecord(result) || !Array.isArray(result.users)) {
    console.error('Signup account check received an unexpected response from Supabase Auth.')
    return NextResponse.json({ error: 'Account check is temporarily unavailable.' }, { status: 502 })
  }

  const user = result.users.find((candidate) => userHasEmail(candidate, email))
  const emailConfirmed =
    isRecord(user) && typeof user.email_confirmed_at === 'string' && user.email_confirmed_at.length > 0
  return NextResponse.json(
    { exists: Boolean(user), emailConfirmed },
    { headers: { 'Cache-Control': 'private, no-store' } },
  )
}
