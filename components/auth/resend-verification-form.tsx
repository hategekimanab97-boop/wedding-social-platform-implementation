'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { authCallbackUrl, friendlyAuthError } from '@/lib/auth-client'
import { AuthShell, FormError } from '@/components/auth/auth-shell'
import { formatCooldown, useResendCooldown } from '@/components/auth/use-resend-cooldown'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function ResendVerificationForm() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [loading, setLoading] = useState(false)
  const { secondsRemaining, startCooldown, ready } = useResendCooldown(`signup-email-resend:${email.trim().toLowerCase()}`)

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!ready || secondsRemaining > 0) return
    setLoading(true)
    setError(null)
    setSent(false)
    try {
      const { error } = await createClient().auth.resend({
        type: 'signup',
        email: email.trim().toLowerCase(),
        options: { emailRedirectTo: authCallbackUrl('/') },
      })
      if (error) {
        if (error.status === 429) startCooldown()
        setError(friendlyAuthError(error))
        return
      }
      setSent(true)
      startCooldown()
    } catch {
      setError('We could not request a verification email. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      title="Resend verification email"
      subtitle="Enter the email address you used to create your account."
      footer={<Link href="/auth/login" className="font-medium text-primary hover:underline">Back to sign in</Link>}
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" autoComplete="email" required value={email} onChange={(event) => { setEmail(event.target.value); setSent(false) }} />
        </div>
        <FormError message={error} />
        {sent && <p role="status" className="text-sm text-muted-foreground">If this account still needs verification, another email has been requested. Use the latest link.</p>}
        <Button type="submit" size="lg" className="h-10" disabled={loading || !ready || secondsRemaining > 0}>
          {loading && <Loader2 className="animate-spin" aria-hidden="true" />}
          {secondsRemaining > 0 ? `Resend verification in ${formatCooldown(secondsRemaining)}` : 'Send verification email'}
        </Button>
      </form>
    </AuthShell>
  )
}
