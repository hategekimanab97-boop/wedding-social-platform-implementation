'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useSearchParams } from 'next/navigation'
import useSWR from 'swr'
import { Loader2, MailCheck, ShieldCheck } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { authCallbackUrl, friendlyAuthError } from '@/lib/auth-client'
import { uploadAvatar } from '@/lib/profile-actions'
import { AuthShell, FormError } from '@/components/auth/auth-shell'
import { AvatarPicker } from '@/components/auth/avatar-picker'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { Label } from '@/components/ui/label'
import { formatCooldown, useResendCooldown } from '@/components/auth/use-resend-cooldown'

export function CoupleInvitationForm() {
  const params = useSearchParams()
  const token = params.get('token') ?? ''
  const { data: invite, error: inviteError, isLoading, mutate } = useSWR(token ? ['invite', token] : null, async () => {
    const { data, error } = await createClient().rpc('peek_invitation', { token })
    if (error) throw error
    return (data as { role: 'BRIDE' | 'GROOM'; email: string; wedding_title: string }[] | null)?.[0] ?? null
  })

  const [fullName, setFullName] = useState('')
  const [password, setPassword] = useState('')
  const [avatar, setAvatar] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [sentEmail, setSentEmail] = useState<string | null>(null)
  const [resent, setResent] = useState(false)
  const { secondsRemaining, startCooldown, ready } = useResendCooldown(`signup-email-resend:${(sentEmail ?? invite?.email ?? '').trim().toLowerCase()}`)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!invite || !ready || secondsRemaining > 0) return
    if (password.length < 8) return setError('Use at least 8 characters.')
    setLoading(true)
    setError(null)
    const supabase = createClient()
    let result: Awaited<ReturnType<typeof supabase.auth.signUp>>
    try {
      result = await supabase.auth.signUp({
        email: invite.email,
        password,
        options: {
          emailRedirectTo: authCallbackUrl('/couple/guests'),
          data: { full_name: fullName.trim(), invite_token: token },
        },
      })
    } catch {
      setError('Could not create the account. Please try again.')
      setLoading(false)
      return
    }
    const { data, error } = result
    if (error) {
      if (error.status === 429) startCooldown()
      setError(friendlyAuthError(error))
      setLoading(false)
      return
    }
    if (data.session && data.user) {
      if (avatar) await uploadAvatar(data.user.id, avatar, null).catch(() => null)
      window.location.assign('/couple/guests')
      return
    }
    setSentEmail(invite.email)
    startCooldown()
    setLoading(false)
  }

  async function resendVerification() {
    if (!sentEmail || !ready || secondsRemaining > 0) return
    setLoading(true)
    setError(null)
    try {
      const { error } = await createClient().auth.resend({
        type: 'signup', email: sentEmail,
        options: { emailRedirectTo: authCallbackUrl('/couple/guests') },
      })
      if (error) {
        if (error.status === 429) startCooldown()
        setError(friendlyAuthError(error))
        return
      }
      setResent(true)
      startCooldown()
    } catch {
      setError('Could not resend the verification email. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  if (sentEmail) {
    return (
      <AuthShell title="Verify your email" subtitle={`If confirmation is needed, a link has been requested for ${sentEmail}.`}>
        <div className="flex flex-col items-center gap-3 text-center text-sm text-muted-foreground">
          <MailCheck className="size-10 text-primary" aria-hidden="true" />
          <p>Open it to activate your management account. Add your profile photo once signed in.</p>
          <FormError message={error} />
          {resent && <p role="status">If verification is still needed, another email has been requested.</p>}
          <Button type="button" variant="outline" disabled={loading || !ready || secondsRemaining > 0} onClick={() => void resendVerification()}>
            {secondsRemaining > 0 ? `Resend verification in ${formatCooldown(secondsRemaining)}` : 'Resend verification email'}
          </Button>
          <Link href="/auth/login" className="font-medium text-primary hover:underline">Sign in or request another email</Link>
        </div>
      </AuthShell>
    )
  }

  if (isLoading) {
    return (
      <AuthShell title="Couple onboarding">
        <div className="flex justify-center py-6">
          <Loader2 className="animate-spin text-muted-foreground" aria-label="Checking invitation" />
        </div>
      </AuthShell>
    )
  }

  if (inviteError) {
    return (
      <AuthShell title="Could not check your invitation">
        <div className="flex flex-col items-center gap-4 text-center text-sm text-muted-foreground">
          <p>We could not check this invitation right now. Please try again.</p>
          <Button type="button" variant="outline" onClick={() => void mutate()}>Try again</Button>
        </div>
      </AuthShell>
    )
  }

  if (!invite) {
    return (
      <AuthShell title="Invitation unavailable">
        <p className="text-center text-sm text-muted-foreground">
          This invitation cannot be used. It may be invalid, expired or already used to create an account. If you already created your account, your email verification link may still work. You can also{' '}
          <Link href="/auth/login" className="font-medium text-primary hover:underline">sign in</Link> or{' '}
          <Link href="/auth/resend-verification" className="font-medium text-primary hover:underline">request another verification email</Link>.
        </p>
      </AuthShell>
    )
  }

  const roleLabel = invite.role === 'BRIDE' ? 'Bride' : 'Groom'

  return (
    <AuthShell title="Welcome to your workspace" subtitle="Set up your couple management account.">
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <div className="flex items-start gap-3 rounded-xl bg-accent p-3 text-sm text-accent-foreground">
          <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            <dt className="text-muted-foreground">Authorized role</dt>
            <dd className="font-medium">{roleLabel}</dd>
            <dt className="text-muted-foreground">Workspace</dt>
            <dd className="font-medium">{invite.wedding_title}</dd>
          </dl>
        </div>
        <AvatarPicker file={avatar} onChange={setAvatar} />
        <div className="flex flex-col gap-2">
          <Label htmlFor="full_name">Full name</Label>
          <Input id="full_name" required maxLength={80} value={fullName} onChange={(e) => setFullName(e.target.value)} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" value={invite.email} readOnly disabled />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="password">Password</Label>
          <PasswordInput
            id="password"
            autoComplete="new-password"
            minLength={8}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <FormError message={error} />
        <Button type="submit" size="lg" className="h-10" disabled={loading || !ready || secondsRemaining > 0}>
          {loading && <Loader2 className="animate-spin" aria-hidden="true" />}
          Create {roleLabel.toLowerCase()} account
        </Button>
      </form>
    </AuthShell>
  )
}
