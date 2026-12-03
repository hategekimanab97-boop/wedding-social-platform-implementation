'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { friendlyAuthError } from '@/lib/auth-client'
import { AuthShell, FormError } from '@/components/auth/auth-shell'
import { Button } from '@/components/ui/button'
import { PasswordInput } from '@/components/ui/password-input'
import { Label } from '@/components/ui/label'

export function ResetPasswordForm({ hasRecovery }: { hasRecovery: boolean }) {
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
    try {
      const { error } = await createClient().auth.updateUser({ password })
      if (error) {
        setError(friendlyAuthError(error))
        setLoading(false)
        return
      }
      try {
        await fetch('/auth/recovery/complete', { method: 'POST' })
      } catch {
        // The password has already been updated; the short-lived marker will expire.
      }
      toast.success('Password updated.')
      window.location.assign('/')
    } catch {
      setError('Could not update your password. Please try again.')
      setLoading(false)
    }
  }

  return (
    <AuthShell title="Choose a new password">
      {!hasRecovery ? (
        <div className="flex flex-col gap-3 text-center text-sm text-muted-foreground">
          <p>Your password reset session is unavailable or has expired. Please request a new reset link.</p>
          <Link href="/auth/forgot-password" className="font-medium text-primary hover:underline">
            Request a new link
          </Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="password">New password</Label>
            <PasswordInput
              id="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="confirm">Confirm password</Label>
            <PasswordInput
              id="confirm"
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
