'use client'

import type { AuthError } from '@supabase/supabase-js'
import { safeAuthRedirect } from '@/lib/auth-redirect'

export function authCallbackUrl(next: string) {
  const devRedirect =
    process.env.NODE_ENV === 'development' ? process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL : undefined
  const base = devRedirect ?? `${window.location.origin}/auth/callback`
  const sep = base.includes('?') ? '&' : '?'
  return `${base}${sep}next=${encodeURIComponent(next)}`
}

export function safeNext(next: string | null) {
  return safeAuthRedirect(next)
}

/** Keeps credential failures generic but surfaces actionable states. */
export function friendlyAuthError(error: AuthError | Error): string {
  const code = 'code' in error ? (error as AuthError).code : undefined
  const msg = error.message.toLowerCase()
  if (code === 'email_provider_disabled')
    return 'Email sign-in is disabled for this Supabase project. Enable the Email provider in Supabase Authentication settings.'
  if (code === 'email_not_confirmed' || msg.includes('not confirmed'))
    return 'Please verify your email first. Check your inbox for the confirmation link.'
  if (code === 'weak_password' || msg.includes('password should'))
    return 'Please choose a stronger password (at least 8 characters).'
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit' || msg.includes('rate limit'))
    return 'Too many attempts. Please wait a moment and try again.'
  if (code === 'invalid_credentials' || msg.includes('invalid login')) return 'Invalid email or password.'
  if (code === 'user_already_exists' || msg.includes('already registered'))
    return 'We could not complete this request. If you already have an account, sign in or reset your password.'
  if (code === 'email_address_not_authorized' || msg.includes('email address not authorized'))
    return 'We could not send a verification email to this address yet. Please contact the couple for help.'
  if (code === 'email_address_invalid') return 'Please use a valid email address.'
  if (code === 'same_password') return 'Your new password must be different from the current one.'
  if (code === 'email_exists') return 'That email address is already associated with an account.'
  return 'Something went wrong. Please try again.'
}
