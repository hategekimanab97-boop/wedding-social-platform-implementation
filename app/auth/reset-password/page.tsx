'use client'

import Link from 'next/link'
import { useState } from 'react'
import useSWR from 'swr'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { friendlyAuthError } from '@/lib/auth-client'
import { AuthShell, FormError } from '@/components/auth/auth-shell'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export default function ResetPasswordPage() {
  const { data: hasSession, isLoading } = useSWR('recovery-session', async () => {
    const { data } = await createClient().auth.getUser()
    return Boolean(data.user)
  })
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (password.length < 8) return setError('Use at least 8 characters.')
    if (password !== confirm) return setError('Passwords do not match.')
    setLoading(true)
    setError(null)
    const { error } = await createClient().auth.updateUser({ password })
    if (error) {
      setError(friendlyAuthError(error))
      setLoading(false)
      return
    }
    toast.success('Password updated.')
    window.location.assign('/')
  }

  return (
    <AuthShell title="Choose a new password">
      {isLoading ? (
        <div className="flex justify-center py-6">
          <Loader2 className="animate-spin text-muted-foreground" aria-label="Loading" />
        </div>
      ) : !hasSession ? (
        <div className="flex flex-col gap-3 text-center text-sm text-muted-foreground">
          <p>This reset link is invalid or has expired.</p>
          <Link href="/auth/forgot-password" className="font-medium text-primary hover:underline">
            Request a new link
          </Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="password">New password</Label>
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
          <div className="flex flex-col gap-2">
            <Label htmlFor="confirm">Confirm password</Label>
            <Input
              id="confirm"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </div>
          <FormError message={error} />
          <Button type="submit" size="lg" className="h-10" disabled={loading}>
            {loading && <Loader2 className="animate-spin" aria-hidden="true" />}
            Update password
          </Button>
        </form>
      )}
    </AuthShell>
  )
}
