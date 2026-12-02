'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Loader2, MailCheck } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { authCallbackUrl, friendlyAuthError } from '@/lib/auth-client'
import { uploadAvatar, uploadSignupAvatar } from '@/lib/profile-actions'
import { AuthShell, FormError } from '@/components/auth/auth-shell'
import { AvatarPicker } from '@/components/auth/avatar-picker'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatCooldown, useResendCooldown } from '@/components/auth/use-resend-cooldown'

export function RegisterForm() {
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [avatar, setAvatar] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [resent, setResent] = useState(false)
  const [accountExists, setAccountExists] = useState(false)
  const [accountNeedsVerification, setAccountNeedsVerification] = useState(false)
  const [avatarUploadWarning, setAvatarUploadWarning] = useState<string | null>(null)
  const [avatarUploadFailed, setAvatarUploadFailed] = useState(false)
  const { secondsRemaining, startCooldown, ready: cooldownReady } = useResendCooldown('signup-email-resend')

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!cooldownReady || secondsRemaining > 0) return
    if (password.length < 8) return setError('Please choose a password of at least 8 characters.')
    setLoading(true)
    setError(null)
    setResent(false)
    const normalizedEmail = email.trim().toLowerCase()
    let accountCheckResponse: Response
    try {
      accountCheckResponse = await fetch('/api/auth/check-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: normalizedEmail }),
      })
    } catch {
      setError('We could not check this email right now. Please try again.')
      setLoading(false)
      return
    }

    if (!accountCheckResponse.ok) {
      setError(
        accountCheckResponse.status === 429
          ? 'Too many attempts. Please wait and try again.'
          : 'We could not check this email right now. Please try again.',
      )
      setLoading(false)
      return
    }

    let accountCheck: unknown
    try {
      accountCheck = await accountCheckResponse.json()
    } catch {
      setError('We could not check this email right now. Please try again.')
      setLoading(false)
      return
    }
    if (!isAccountCheck(accountCheck)) {
      setError('We could not check this email right now. Please try again.')
      setLoading(false)
      return
    }
    if (accountCheck.exists) {
      setAccountExists(true)
      setAccountNeedsVerification(!accountCheck.emailConfirmed)
      setPassword('')
      setLoading(false)
      return
    }

    const supabase = createClient()
    const signupAvatarToken = avatar ? `${crypto.randomUUID()}${crypto.randomUUID()}` : null
    let signupResult: Awaited<ReturnType<typeof supabase.auth.signUp>>
    try {
      signupResult = await supabase.auth.signUp({
        email: normalizedEmail,
        password,
        options: {
          emailRedirectTo: authCallbackUrl('/'),
          data: {
            full_name: fullName.trim(),
            ...(signupAvatarToken
              ? {
                  signup_avatar_token: signupAvatarToken,
                  signup_avatar_expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
                }
              : {}),
          },
        },
      })
    } catch (signupError) {
      setError(
        signupError instanceof Error
          ? friendlyAuthError(signupError)
          : 'We could not create your account right now. Please try again.',
      )
      setLoading(false)
      return
    }

    const { data, error } = signupResult
    if (error) {
      if (error.status === 429) startCooldown()
      if (error.code === 'user_already_exists' || error.message.toLowerCase().includes('already registered')) {
        setAccountExists(true)
        setAccountNeedsVerification(true)
        setPassword('')
        setLoading(false)
        return
      }
      setError(friendlyAuthError(error))
      setLoading(false)
      return
    }
    if (data.user?.identities?.length === 0) {
      setAccountExists(true)
      setAccountNeedsVerification(true)
      setPassword('')
      setLoading(false)
      return
    }
    let avatarUploadFailedDuringSignup = false
    if (avatar && signupAvatarToken && data.user) {
      try {
        await uploadSignupAvatar(data.user.id, avatar, signupAvatarToken)
      } catch (uploadError) {
        console.error('Could not attach the selected signup photo:', uploadError)
        if (data.session) {
          try {
            await uploadAvatar(data.user.id, avatar, null)
          } catch (fallbackError) {
            console.error('Could not upload the signup photo using the active session:', fallbackError)
            avatarUploadFailedDuringSignup = true
            setAvatarUploadFailed(true)
          }
        } else {
          setAvatarUploadWarning(
            'Your account was created, but we could not save this photo. You can upload it from your profile after verifying your email.',
          )
        }
      }
    }
    if (data.session && data.user) {
      if (avatarUploadFailedDuringSignup) {
        setLoading(false)
        return
      }
      window.location.assign('/')
      return
    }
    setSentTo(normalizedEmail)
    startCooldown()
    setLoading(false)
  }

  async function resendVerification() {
    const targetEmail = (sentTo ?? email).trim().toLowerCase()
    if (!targetEmail || !cooldownReady || secondsRemaining > 0) return
    setLoading(true)
    setError(null)
    setResent(false)
    try {
      const { error } = await createClient().auth.resend({
        type: 'signup',
        email: targetEmail,
        options: { emailRedirectTo: authCallbackUrl('/') },
      })
      if (error) {
        if (error.status === 429) startCooldown()
        setError(friendlyAuthError(error))
        return
      }
      setResent(true)
      startCooldown()
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? friendlyAuthError(requestError)
          : 'We could not resend the verification email. Please try again.',
      )
    } finally {
      setLoading(false)
    }
  }

  if (accountExists) {
    return (
      <AuthShell title="Account already exists" subtitle={`An account is already registered with ${email.trim()}.`}>
        <div className="flex flex-col items-center gap-4 text-center text-sm text-muted-foreground">
          {accountNeedsVerification ? (
            <>
              <p>If this account still needs verification, request another confirmation email.</p>
              <FormError message={error} />
              {resent && (
                <p role="status">If this account still needs verification, another email has been requested.</p>
              )}
              {secondsRemaining > 0 && (
                <p className="text-xs" role="status">
                  You can request another email in {formatCooldown(secondsRemaining)}.
                </p>
              )}
              <Button
                type="button"
                variant="outline"
                disabled={loading || !cooldownReady || secondsRemaining > 0}
                onClick={resendVerification}
              >
                {loading && <Loader2 className="animate-spin" aria-hidden="true" />}
                {secondsRemaining > 0
                  ? `Resend verification email in ${formatCooldown(secondsRemaining)}`
                  : 'Resend verification email'}
              </Button>
            </>
          ) : (
            <>
              <p>Sign in to continue or reset your password.</p>
              <div className="flex flex-wrap justify-center gap-x-4 gap-y-2">
                <Link href="/auth/login" className="font-medium text-primary hover:underline">
                  Sign in
                </Link>
                <Link href="/auth/forgot-password" className="font-medium text-primary hover:underline">
                  Forgot password?
                </Link>
              </div>
            </>
          )}
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setAccountExists(false)
              setAccountNeedsVerification(false)
              setEmail('')
              setPassword('')
              setError(null)
              setResent(false)
            }}
          >
            Use another email
          </Button>
        </div>
      </AuthShell>
    )
  }

  if (avatarUploadFailed) {
    return (
      <AuthShell title="Your account is ready" subtitle="The selected photo could not be saved. You can upload it from your profile.">
        <Button type="button" className="w-full" onClick={() => window.location.assign('/guest/profile')}>
          Go to profile
        </Button>
      </AuthShell>
    )
  }

  if (sentTo) {
    return (
      <AuthShell
        title="Check your email"
        subtitle={`If this address can be used to create or verify an account, we'll send a confirmation link to ${sentTo}.`}
      >
        <div className="flex flex-col items-center gap-4 text-center text-sm text-muted-foreground">
          <MailCheck className="size-10 text-primary" aria-hidden="true" />
          <p>
            If you receive a link, open it to verify your account. You can add a profile photo from your profile once
            you&apos;re in.
          </p>
          {avatarUploadWarning && (
            <p role="alert" className="text-destructive">
              {avatarUploadWarning}
            </p>
          )}
          <FormError message={error} />
          {resent && (
            <p role="status">
              If your account still needs verification, another email has been requested.
            </p>
          )}
          {secondsRemaining > 0 && (
            <p className="text-xs" role="status">
              You can request another email in {formatCooldown(secondsRemaining)}.
            </p>
          )}
          <Button
            type="button"
            variant="outline"
            disabled={loading || !cooldownReady || secondsRemaining > 0}
            onClick={resendVerification}
          >
            {loading && <Loader2 className="animate-spin" aria-hidden="true" />}
            {secondsRemaining > 0
              ? `Resend verification email in ${formatCooldown(secondsRemaining)}`
              : 'Resend verification email'}
          </Button>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      title="Join the celebration"
      subtitle="Create your guest account to share stories and messages."
      footer={
        <>
          Already have an account?{' '}
          <Link href="/auth/login" className="font-medium text-primary underline-offset-4 hover:underline">
            Sign in
          </Link>
          {' · '}
          <Link href="/auth/forgot-password" className="font-medium text-primary underline-offset-4 hover:underline">
            Forgot password?
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <AvatarPicker file={avatar} onChange={setAvatar} />
        <div className="flex flex-col gap-2">
          <Label htmlFor="full_name">Full name</Label>
          <Input
            id="full_name"
            autoComplete="name"
            required
            maxLength={80}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <FormError message={error} />
        <Button
          type="submit"
          size="lg"
          className="h-10"
          disabled={loading || !cooldownReady || secondsRemaining > 0}
        >
          {loading && <Loader2 className="animate-spin" aria-hidden="true" />}
          {secondsRemaining > 0 ? `Try again in ${formatCooldown(secondsRemaining)}` : 'Create account'}
        </Button>
      </form>
    </AuthShell>
  )
}

function isAccountCheck(value: unknown): value is { exists: boolean; emailConfirmed: boolean } {
  return (
    typeof value === 'object' &&
    value !== null &&
    'exists' in value &&
    typeof value.exists === 'boolean' &&
    'emailConfirmed' in value &&
    typeof value.emailConfirmed === 'boolean'
  )
}
