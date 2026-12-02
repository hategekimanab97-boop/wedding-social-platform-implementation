'use client'

import { useEffect, useRef, useState } from 'react'
import useSWR from 'swr'
import { Camera, KeyRound, Loader2, Mail, Monitor, Moon, ShieldCheck, Sun, Trash2, UserRound } from 'lucide-react'
import { useTheme } from 'next-themes'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { authCallbackUrl, friendlyAuthError } from '@/lib/auth-client'
import { validateImage } from '@/lib/media'
import { removeAvatar, uploadAvatar } from '@/lib/profile-actions'
import { cn } from '@/lib/utils'
import { usePortal, useProfile } from '@/components/portal/portal-context'
import { PageHeader } from '@/components/portal/app-shell'
import { SignOutButton } from '@/components/auth/sign-out-button'
import { formatCooldown, useResendCooldown } from '@/components/auth/use-resend-cooldown'
import { UserAvatar } from '@/components/user-avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { Label } from '@/components/ui/label'
import type { Role } from '@/lib/types'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

const ROLE_LABEL = { GUEST: 'Guest', BRIDE: 'Bride', GROOM: 'Groom' } as const

function Section({ icon: Icon, title, children }: { icon: typeof UserRound; title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl border bg-card p-5" aria-labelledby={`${title}-h`}>
      <h2 id={`${title}-h`} className="flex items-center gap-2 font-semibold">
        <Icon className="size-4 text-primary" aria-hidden="true" /> {title}
      </h2>
      {children}
    </section>
  )
}

export function ProfileView() {
  const { userId, role } = usePortal()
  const { data: profile, mutate } = useProfile(userId)
  const { data: authUser, mutate: mutateUser } = useSWR('auth-user', async () => {
    const { data, error } = await createClient().auth.getUser()
    if (error) throw error
    return data.user
  })
  useEffect(() => {
    const { data: { subscription } } = createClient().auth.onAuthStateChange((event) => {
      if (event === 'USER_UPDATED' || event === 'SIGNED_IN') {
        // Supabase auth callbacks must not await another auth call.
        setTimeout(() => void mutateUser(), 0)
      }
    })
    return () => subscription.unsubscribe()
  }, [mutateUser])
  const fileRef = useRef<HTMLInputElement>(null)
  const [avatarBusy, setAvatarBusy] = useState(false)

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pb-10 md:px-8">
      <PageHeader title="Profile" />
      <div className="flex flex-col items-center gap-3 py-2 text-center sm:flex-row sm:text-left">
        <div className="relative">
          <UserAvatar name={profile?.full_name} path={profile?.avatar_path} className="size-24" />
          {avatarBusy && (
            <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40">
              <Loader2 className="animate-spin text-white" aria-label="Updating photo" />
            </span>
          )}
        </div>
        <div className="flex flex-col gap-2 sm:ml-4">
          <div className="flex items-center justify-center gap-2 sm:justify-start">
            <p className="text-xl font-semibold">{profile?.full_name}</p>
            <Badge variant="secondary">{ROLE_LABEL[role]}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">{authUser?.email}</p>
          <div className="flex justify-center gap-2 sm:justify-start">
            <Button size="sm" variant="outline" disabled={avatarBusy} onClick={() => fileRef.current?.click()}>
              <Camera aria-hidden="true" /> {profile?.avatar_path ? 'Change photo' : 'Upload photo'}
            </Button>
            {profile?.avatar_path && (
              <Button
                size="sm"
                variant="ghost"
                className="text-destructive"
                disabled={avatarBusy}
                onClick={async () => {
                  setAvatarBusy(true)
                  try {
                    await removeAvatar(userId, profile.avatar_path)
                    await mutate()
                    toast.success('Profile photo removed')
                  } catch {
                    toast.error('Could not remove the photo.')
                  } finally {
                    setAvatarBusy(false)
                  }
                }}
              >
                <Trash2 aria-hidden="true" /> Remove
              </Button>
            )}
          </div>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            const err = await validateImage(f, null)
            if (err) return toast.error(err)
            setAvatarBusy(true)
            try {
              await uploadAvatar(userId, f, profile?.avatar_path ?? null)
              await mutate()
              toast.success('Profile photo updated')
            } catch {
              toast.error('Could not upload the photo.')
            } finally {
              setAvatarBusy(false)
            }
          }}
        />
      </div>

      <PersonalInfo name={profile?.full_name ?? ''} onSaved={() => mutate()} />
      <EmailSection email={authUser?.email ?? ''} pending={authUser?.new_email ?? null} onChanged={async () => { await mutateUser() }} />
      <PasswordSection email={authUser?.email ?? ''} />
      <Section icon={ShieldCheck} title="Security">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="text-muted-foreground">Email verified</dt>
          <dd>{authUser?.email_confirmed_at ? 'Yes' : 'Pending'}</dd>
          <dt className="text-muted-foreground">Last sign-in</dt>
          <dd>{authUser?.last_sign_in_at ? new Date(authUser.last_sign_in_at).toLocaleString() : '—'}</dd>
        </dl>
        <div className="flex flex-wrap gap-2">
          <SignOutButton variant="outline" scope="global" label="Sign out of all devices" />
        </div>
      </Section>
      <ThemeSection />
      <DeleteAccountSection role={role} />
      <SignOutButton variant="destructive" className="h-10" />
    </div>
  )
}

function DeleteAccountSection({ role }: { role: Role }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)

  async function deleteAccount() {
    if (confirmation !== 'DELETE') return
    setBusy(true)
    try {
      const supabase = createClient()
      const { data, error: sessionError } = await supabase.auth.getSession()
      if (sessionError || !data.session) {
        toast.error('Your session expired. Sign in again and retry.')
        return
      }

      const response = await fetch('/api/account/delete', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${data.session.access_token}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ password }),
      })
      let result: { error?: string } | null = null
      try {
        result = await response.json()
      } catch {
        result = null
      }
      if (!response.ok) {
        toast.error(result?.error ?? 'Could not delete the account. Please try again.')
        return
      }

      const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' })
      if (signOutError) console.error('Account was deleted, but the local session could not be cleared:', signOutError)
      router.replace('/auth/login')
      router.refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not reach the account service. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section icon={Trash2} title="Delete account">
      <p className="text-sm text-muted-foreground">
        Permanently delete your login, profile and stories. Shared message history will be kept, but your identity will be removed.
      </p>
      {role !== 'GUEST' && (
        <p className="text-sm text-muted-foreground">
          The last couple manager cannot delete their account. Add another BRIDE or GROOM manager first.
        </p>
      )}
      <Button variant="destructive" className="self-start" onClick={() => setOpen(true)}>
        <Trash2 aria-hidden="true" /> Delete account
      </Button>
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!busy) {
            setOpen(nextOpen)
            if (!nextOpen) {
              setPassword('')
              setConfirmation('')
            }
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete your account permanently?</DialogTitle>
            <DialogDescription>
              Your profile and stories will be deleted. Messages and shared attachments will remain with your identity anonymized.
              This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-2">
              <Label htmlFor="delete-account-password">Current password</Label>
              <PasswordInput
                id="delete-account-password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="delete-account-confirmation">Type DELETE to confirm</Label>
              <Input
                id="delete-account-confirmation"
                autoComplete="off"
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                required
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                setOpen(false)
                setPassword('')
                setConfirmation('')
              }}
            >
              Cancel
            </Button>
            <Button variant="destructive" disabled={busy || !password || confirmation !== 'DELETE'} onClick={deleteAccount}>
              {busy && <Loader2 className="animate-spin" aria-hidden="true" />}
              Delete my account
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Section>
  )
}

function PersonalInfo({ name, onSaved }: { name: string; onSaved: () => void }) {
  const { userId } = usePortal()
  const [value, setValue] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const current = value ?? name
  return (
    <Section icon={UserRound} title="Personal information">
      <form
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
        onSubmit={async (e) => {
          e.preventDefault()
          const full_name = current.trim()
          if (!full_name) return toast.error('Name cannot be empty.')
          setBusy(true)
          const { error } = await createClient().from('profiles').update({ full_name }).eq('id', userId)
          setBusy(false)
          if (error) return toast.error('Could not save your name.')
          setValue(null)
          onSaved()
          toast.success('Profile updated')
        }}
      >
        <div className="flex flex-1 flex-col gap-2">
          <Label htmlFor="full_name">Full name</Label>
          <Input id="full_name" maxLength={80} value={current} onChange={(e) => setValue(e.target.value)} required />
        </div>
        <Button type="submit" disabled={busy || current.trim() === name}>
          {busy && <Loader2 className="animate-spin" aria-hidden="true" />} Save
        </Button>
      </form>
    </Section>
  )
}

function EmailSection({ email, pending, onChanged }: { email: string; pending: string | null; onChanged: () => Promise<void> }) {
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const { secondsRemaining, startCooldown, ready } = useResendCooldown(`email-change-resend:${email.toLowerCase()}`)

  async function refreshStatus() {
    setBusy(true)
    try {
      await onChanged()
      toast.success('Email status refreshed.')
    } catch {
      toast.error('Could not refresh the email status. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function resend() {
    if (!email || !ready || secondsRemaining > 0) return
    setBusy(true)
    try {
      const { error } = await createClient().auth.resend({
        type: 'email_change', email, options: { emailRedirectTo: authCallbackUrl('/auth/email-change?status=complete') },
      })
      if (error) {
        if (error.status === 429) startCooldown()
        return toast.error(friendlyAuthError(error))
      }
      startCooldown()
      toast.success('If the change is still pending, confirmation emails have been requested.')
      await onChanged()
    } catch {
      toast.error('Could not request confirmation emails. Please try again.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Section icon={Mail} title="Email">
      <p className="text-sm text-muted-foreground">
        Current: <span className="text-foreground">{email}</span>
        {pending && (
          <>
            {' '}
            · Awaiting verification for <span className="text-foreground">{pending}</span>
          </>
        )}
      </p>
      {pending && (
        <div className="flex flex-col items-start gap-2 text-sm text-muted-foreground">
          <p>Your email has not changed yet. Check both the current and new inboxes and confirm each message if requested. The current address remains active until confirmation is complete.</p>
          <p>Use the most recent messages. Requesting emails again starts the confirmation process over.</p>
          <p>If you no longer have access to your current inbox, contact the couple for help.</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => void refreshStatus()}>Check email status</Button>
            <Button type="button" variant="outline" disabled={busy || !ready || secondsRemaining > 0} onClick={() => void resend()}>
              {secondsRemaining > 0 ? `Request emails again in ${formatCooldown(secondsRemaining)}` : 'Resend confirmation emails'}
            </Button>
          </div>
        </div>
      )}
      <form
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
        onSubmit={async (e) => {
          e.preventDefault()
          const nextEmail = value.trim().toLowerCase()
          if (nextEmail === email.toLowerCase()) return toast.error('Enter a different email address.')
          setBusy(true)
          try {
            const { error } = await createClient().auth.updateUser(
              { email: nextEmail },
              { emailRedirectTo: authCallbackUrl('/auth/email-change?status=complete') },
            )
            if (error) {
              if (error.status === 429) startCooldown()
              return toast.error(friendlyAuthError(error))
            }
            setValue('')
            startCooldown()
            await onChanged()
            toast.success('Check both inboxes and confirm each message if requested. Your current email stays active until verification is complete.')
          } catch {
            toast.error('Could not request the email change. Please try again.')
          } finally {
            setBusy(false)
          }
        }}
      >
        <div className="flex flex-1 flex-col gap-2">
          <Label htmlFor="new_email">New email</Label>
          <Input id="new_email" type="email" required value={value} onChange={(e) => setValue(e.target.value)} />
        </div>
        <Button type="submit" variant="outline" disabled={busy || !email || !value || !ready || secondsRemaining > 0}>
          {busy && <Loader2 className="animate-spin" aria-hidden="true" />} Change email
        </Button>
      </form>
    </Section>
  )
}

function PasswordSection({ email }: { email: string }) {
  const [currentPw, setCurrentPw] = useState('')
  const [next, setNext] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <Section icon={KeyRound} title="Password">
      <form
        className="flex flex-col gap-3"
        onSubmit={async (e) => {
          e.preventDefault()
          if (next.length < 8) return toast.error('Use at least 8 characters.')
          setBusy(true)
          const supabase = createClient()
          const { error: verifyError } = await supabase.auth.signInWithPassword({ email, password: currentPw })
          if (verifyError) {
            setBusy(false)
            return toast.error('Your current password is incorrect.')
          }
          const { error } = await supabase.auth.updateUser({ password: next })
          setBusy(false)
          if (error) return toast.error(friendlyAuthError(error))
          setCurrentPw('')
          setNext('')
          toast.success('Password updated')
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="current_pw">Current password</Label>
            <PasswordInput id="current_pw" autoComplete="current-password" required value={currentPw} onChange={(e) => setCurrentPw(e.target.value)} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="new_pw">New password</Label>
            <PasswordInput id="new_pw" autoComplete="new-password" minLength={8} required value={next} onChange={(e) => setNext(e.target.value)} />
          </div>
        </div>
        <Button type="submit" variant="outline" className="self-start" disabled={busy}>
          {busy && <Loader2 className="animate-spin" aria-hidden="true" />} Update password
        </Button>
      </form>
    </Section>
  )
}

function ThemeSection() {
  const { theme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const options = [
    { value: 'light', label: 'Light', icon: Sun },
    { value: 'dark', label: 'Dark', icon: Moon },
    { value: 'system', label: 'System', icon: Monitor },
  ]
  return (
    <Section icon={Sun} title="Appearance">
      <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-2">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={mounted && theme === o.value}
            onClick={() => setTheme(o.value)}
            className={cn(
              'flex flex-col items-center gap-1.5 rounded-xl border p-3 text-sm',
              mounted && theme === o.value ? 'border-primary bg-accent text-accent-foreground' : 'hover:bg-muted',
            )}
          >
            <o.icon className="size-5" aria-hidden="true" />
            {o.label}
          </button>
        ))}
      </div>
    </Section>
  )
}
