'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Loader2, MailCheck } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { authCallbackUrl, friendlyAuthError } from '@/lib/auth-client'
import { uploadAvatar } from '@/lib/profile-actions'
import { AuthShell, FormError } from '@/components/auth/auth-shell'
import { AvatarPicker } from '@/components/auth/avatar-picker'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function RegisterForm() {
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [avatar, setAvatar] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [resent, setResent] = useState(false)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (password.length < 8) return setError('Please choose a password of at least 8 characters.')
    setLoading(true)
    setError(null)
    setResent(false)
    const supabase = createClient()
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: authCallbackUrl('/'),
        data: { full_name: fullName.trim() },
      },
    })
    if (error) {
      setError(friendlyAuthError(error))
      setLoading(false)
      return
    }
    if (data.session && data.user) {
      if (avatar) await uploadAvatar(data.user.id, avatar, null).catch(() => null)
      window.location.assign('/')
      return
    }
    setSentTo(email.trim())
    setLoading(false)
  }

  async function resendVerification() {
    if (!sentTo) return
    setLoading(true)
    setError(null)
    setResent(false)
    const { error } = await createClient().auth.resend({
      type: 'signup',
      email: sentTo,
      options: { emailRedirectTo: authCallbackUrl('/') },
    })
    if (error) {
      setError(friendlyAuthError(error))
      setLoading(false)
      return
    }
    setResent(true)
    setLoading(false)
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
          <FormError message={error} />
          {resent && (
            <p role="status">
              If your account still needs verification, another email will be sent.
            </p>
          )}
          <Button type="button" variant="outline" disabled={loading} onClick={resendVerification}>
            {loading && <Loader2 className="animate-spin" aria-hidden="true" />}
            Resend verification email
          </Button>
          <div className="flex flex-wrap justify-center gap-x-4 gap-y-2">
            <Link href="/auth/login" className="font-medium text-primary hover:underline">
              Sign in
            </Link>
            <Link href="/auth/forgot-password" className="font-medium text-primary hover:underline">
              Forgot password?
            </Link>
          </div>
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
        <Button type="submit" size="lg" className="h-10" disabled={loading}>
          {loading && <Loader2 className="animate-spin" aria-hidden="true" />}
          Create account
        </Button>
      </form>
    </AuthShell>
  )
}
