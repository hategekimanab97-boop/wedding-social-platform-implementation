'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { authCallbackUrl, friendlyAuthError, safeNext } from '@/lib/auth-client'
import { AuthShell, FormError } from '@/components/auth/auth-shell'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { Label } from '@/components/ui/label'
import { formatCooldown, useResendCooldown } from '@/components/auth/use-resend-cooldown'

export function LoginForm() {
  const params = useSearchParams()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [resendMessage, setResendMessage] = useState<string | null>(null)
  const [needsVerification, setNeedsVerification] = useState(false)
  const [resending, setResending] = useState(false)
  const [loading, setLoading] = useState(false)
  const { secondsRemaining, startCooldown, ready: cooldownReady } = useResendCooldown(`signup-email-resend:${email.trim().toLowerCase()}`)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setResendMessage(null)
    setNeedsVerification(false)
    let signInError
    try {
      ;({ error: signInError } = await createClient().auth.signInWithPassword({ email: email.trim(), password }))
    } catch {
      setError('Could not reach the sign-in service. Please try again.')
      setLoading(false)
      return
    }
    if (signInError) {
      setError(friendlyAuthError(signInError))
      setNeedsVerification(
        signInError.code === 'email_not_confirmed' || signInError.message.toLowerCase().includes('not confirmed'),
      )
      setLoading(false)
      return
    }
    // Full navigation so the server resolves the verified role and portal.
    window.location.assign(safeNext(params.get('next')))
  }

  async function resendVerification() {
    if (!cooldownReady || secondsRemaining > 0) return
    setResending(true)
    setError(null)
    setResendMessage(null)
    try {
      const { error } = await createClient().auth.resend({
        type: 'signup',
        email: email.trim(),
        options: { emailRedirectTo: authCallbackUrl('/') },
      })
      if (error) {
        if (error.status === 429) startCooldown()
        setError(friendlyAuthError(error))
        return
      }
      setResendMessage('If this account still needs verification, another email is on its way.')
      startCooldown()
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? friendlyAuthError(requestError)
          : 'We could not resend the verification email. Please try again.',
      )
    } finally {
      setResending(false)
    }
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to share memories with Deborah & Justin."
      footer={
        <>
          New guest?{' '}
          <Link href="/auth/register" className="font-medium text-primary underline-offset-4 hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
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
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <Link href="/auth/forgot-password" className="text-xs text-muted-foreground hover:text-foreground">
              Forgot password?
            </Link>
          </div>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <FormError message={error ?? (params.get('error') ? 'We could not complete your request. Please try signing in again.' : null)} />
        {resendMessage && <p role="status" className="text-sm text-muted-foreground">{resendMessage}</p>}
        {needsVerification && (
          <Button
            type="button"
            variant="outline"
            className="h-10"
            disabled={resending || !cooldownReady || secondsRemaining > 0}
            onClick={resendVerification}
          >
            {resending && <Loader2 className="animate-spin" aria-hidden="true" />}
            {secondsRemaining > 0
              ? `Resend verification email in ${formatCooldown(secondsRemaining)}`
              : 'Resend verification email'}
          </Button>
        )}
        <Button type="submit" size="lg" className="h-10" disabled={loading}>
          {loading && <Loader2 className="animate-spin" aria-hidden="true" />}
          Sign in
        </Button>
      </form>
    </AuthShell>
  )
}
