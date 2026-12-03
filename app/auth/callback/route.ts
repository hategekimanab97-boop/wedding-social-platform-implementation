import { NextResponse, type NextRequest } from 'next/server'
import type { AuthError, EmailOtpType } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { createRecoveryCookie } from '@/lib/recovery-cookie'
import { safeAuthRedirect } from '@/lib/auth-redirect'
import { requestOrigin } from '@/lib/request-origin'

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const origin = requestOrigin(request)
  const code = searchParams.get('code')
  const tokenHash = searchParams.get('token_hash')
  const type = searchParams.get('type')
  const next = searchParams.get('next')
  const callbackType = next === '/auth/reset-password' ? 'recovery' : next?.startsWith('/auth/email-change?') ? 'email_change' : undefined

  // Do not consume email tokens on GET: mail security scanners follow links.
  if (tokenHash && isEmailType(type)) {
    const url = new URL('/auth/confirm', origin)
    url.searchParams.set('token_hash', tokenHash)
    url.searchParams.set('type', type)
    url.searchParams.set('next', safeAuthRedirect(searchParams.get('next')))
    return noStore(NextResponse.redirect(url))
  }

  if (searchParams.get('message')?.startsWith('Confirmation link accepted.')) {
    return noStore(NextResponse.redirect(new URL('/auth/email-change?status=pending', origin)))
  }

  const supabase = await createClient()
  if (code) {
    try {
      const { data, error } = await supabase.auth.exchangeCodeForSession(code)
      if (!error && data.user) {
        if ('redirectType' in data && data.redirectType === 'recovery') return recoveryRedirect(origin, data.user.id)
        return noStore(NextResponse.redirect(new URL(safeAuthRedirect(searchParams.get('next')), origin)))
      }
      return errorRedirect(origin, errorReason(error), callbackType)
    } catch {
      return errorRedirect(origin, 'unavailable', callbackType)
    }
  }

  return errorRedirect(origin, 'verification', callbackType)
}

export async function POST(request: NextRequest) {
  const origin = requestOrigin(request)
  if (request.headers.get('origin') !== origin) return new Response('Invalid origin', { status: 403 })
  const form = await request.formData()
  const tokenHash = form.get('token_hash')
  const type = form.get('type')
  if (typeof tokenHash !== 'string' || typeof type !== 'string' || !isEmailType(type)) {
    return errorRedirect(origin, 'verification', typeof type === 'string' && isEmailType(type) ? type : undefined, 303)
  }
  const supabase = await createClient()
  try {
    const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type })
    if (error) return errorRedirect(origin, errorReason(error), type, 303)
    if (type === 'email_change') {
      const status = data.user ? 'complete' : 'pending'
      return noStore(NextResponse.redirect(new URL(`/auth/email-change?status=${status}`, origin), 303))
    }
    if (type === 'recovery' && data.user) return recoveryRedirect(origin, data.user.id)
    return noStore(NextResponse.redirect(new URL(safeAuthRedirect(form.get('next')), origin), 303))
  } catch {
    return errorRedirect(origin, 'unavailable', type, 303)
  }
}

function errorReason(error: AuthError | null): string {
  if (error?.code === 'otp_expired') return 'link'
  if (error?.code === 'pkce_code_verifier_not_found' || error?.code === 'bad_code_verifier') return 'browser'
  if (error?.name === 'AuthRetryableFetchError' || (error?.status !== undefined && (error.status === 429 || error.status >= 500))) return 'unavailable'
  return 'verification'
}

function errorRedirect(origin: string, reason: string, type?: EmailOtpType, status = 307) {
  const url = new URL('/auth/error', origin)
  url.searchParams.set('reason', reason)
  if (type) url.searchParams.set('type', type)
  return noStore(NextResponse.redirect(url, status))
}

function isEmailType(type: string | null): type is EmailOtpType {
  return type === 'signup' || type === 'email' || type === 'recovery' || type === 'email_change'
}

function noStore(response: NextResponse) {
  response.headers.set('Cache-Control', 'private, no-store')
  response.headers.set('Referrer-Policy', 'no-referrer')
  return response
}

function recoveryRedirect(origin: string, userId: string) {
  const marker = createRecoveryCookie(userId)
  if (!marker) {
    console.error('Password recovery requires AUTH_RECOVERY_SECRET or SUPABASE_SERVICE_ROLE_KEY.')
    return noStore(NextResponse.redirect(new URL('/auth/error?reason=recovery-config', origin), 303))
  }
  const response = NextResponse.redirect(new URL('/auth/reset-password', origin), 303)
  response.cookies.set('recovery-user', marker, {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/auth/reset-password', maxAge: 900,
  })
  return noStore(response)
}
