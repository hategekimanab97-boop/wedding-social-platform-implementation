'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { authCallbackUrl, friendlyAuthError } from '@/lib/auth-client'
import { AuthShell, FormError } from '@/components/auth/auth-shell'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatCooldown, useResendCooldown } from '@/components/auth/use-resend-cooldown'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [resent, setResent] = useState(false)
  const { secondsRemaining, startCooldown, ready: cooldownReady } = useResendCooldown(`password-reset-email-resend:${email.trim().toLowerCase()}`)

  async function sendResetLink(isResend = false) {
    if (!cooldownReady || secondsRemaining > 0) return
    setLoading(true)
    setError(null)
    setResent(false)
    try {
      const { error } = await createClient().auth.resetPasswordForEmail(email.trim(), {
        redirectTo: authCallbackUrl('/auth/reset-password'),
      })
      if (error) {
        if (error.status === 429) startCooldown()
        setError(friendlyAuthError(error))
        return
      }

      // Same response whether or not the account exists.
      if (isResend) setResent(true)
      setSent(true)
      startCooldown()
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? friendlyAuthError(requestError)
          : 'We could not send the reset link. Please try again.',
      )
    } finally {
      setLoading(false)
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    await sendResetLink()
  }

  return (
    <AuthShell
      title="Reset password"
      subtitle={sent ? undefined : 'Enter your email and we will send you a secure reset link.'}
      footer={
        <Link href="/auth/login" className="font-medium text-primary hover:underline">
          Back to sign in
        </Link>
      }
    >
      {sent ? (
        <div className="flex flex-col items-center gap-4 text-center text-sm text-muted-foreground">
          <p>
            If an account exists for <span className="font-medium text-foreground">{email}</span>, a reset link has
            been requested.
          </p>
          <FormError message={error} />
          {resent && (
            <p role="status">If an account exists for this address, another reset link has been requested.</p>
          )}
          {secondsRemaining > 0 && (
            <p className="text-xs" role="status">
              You can request another reset email in {formatCooldown(secondsRemaining)}.
            </p>
          )}
          <Button
            type="button"
            variant="outline"
            disabled={loading || !cooldownReady || secondsRemaining > 0}
            onClick={() => void sendResetLink(true)}
          >
            {loading && <Loader2 className="animate-spin" aria-hidden="true" />}
            {secondsRemaining > 0
              ? `Resend reset link in ${formatCooldown(secondsRemaining)}`
              : 'Resend reset link'}
          </Button>
        </div>
      ) : (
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
          <FormError message={error} />
          <Button
            type="submit"
            size="lg"
            className="h-10"
            disabled={loading || !cooldownReady || secondsRemaining > 0}
          >
            {loading && <Loader2 className="animate-spin" aria-hidden="true" />}
            {secondsRemaining > 0 ? `Try again in ${formatCooldown(secondsRemaining)}` : 'Send reset link'}
          </Button>
        </form>
      )}
    </AuthShell>
  )
}
