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
import { Label } from '@/components/ui/label'

export function CoupleInvitationForm() {
  const params = useSearchParams()
  const token = params.get('token') ?? ''
  const { data: invite, isLoading } = useSWR(token ? ['invite', token] : null, async () => {
    const { data } = await createClient().rpc('peek_invitation', { token })
    return (data as { role: 'BRIDE' | 'GROOM'; email: string; wedding_title: string }[] | null)?.[0] ?? null
  })

  const [fullName, setFullName] = useState('')
  const [password, setPassword] = useState('')
  const [avatar, setAvatar] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!invite) return
    if (password.length < 8) return setError('Use at least 8 characters.')
    setLoading(true)
    setError(null)
    const supabase = createClient()
    const { data, error } = await supabase.auth.signUp({
      email: invite.email,
      password,
      options: {
        emailRedirectTo: authCallbackUrl('/couple/guests'),
        data: { full_name: fullName.trim(), invite_token: token },
      },
    })
    if (error) {
      setError(
        error.message.toLowerCase().includes('database error')
          ? 'This invitation is invalid or has already been used.'
          : friendlyAuthError(error),
      )
      setLoading(false)
      return
    }
    if (data.session && data.user) {
      if (avatar) await uploadAvatar(data.user.id, avatar, null).catch(() => null)
      window.location.assign('/couple/guests')
      return
    }
    setSent(true)
    setLoading(false)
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

  if (!invite) {
    return (
      <AuthShell title="Invitation unavailable">
        <p className="text-center text-sm text-muted-foreground">
          This couple invitation is invalid, expired or already used. Couple accounts can only be created with a valid
          invitation.{' '}
          <Link href="/auth/login" className="font-medium text-primary hover:underline">
            Sign in
          </Link>
        </p>
      </AuthShell>
    )
  }

  if (sent) {
    return (
      <AuthShell title="Verify your email" subtitle={`We sent a confirmation link to ${invite.email}.`}>
        <div className="flex flex-col items-center gap-3 text-center text-sm text-muted-foreground">
          <MailCheck className="size-10 text-primary" aria-hidden="true" />
          <p>Open it to activate your management account. Add your profile photo once signed in.</p>
        </div>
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
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <FormError message={error} />
        <Button type="submit" size="lg" className="h-10" disabled={loading}>
          {loading && <Loader2 className="animate-spin" aria-hidden="true" />}
          Create {roleLabel.toLowerCase()} account
        </Button>
      </form>
    </AuthShell>
  )
}
