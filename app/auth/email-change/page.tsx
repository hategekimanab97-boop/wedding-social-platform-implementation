import Link from 'next/link'
import { AuthShell } from '@/components/auth/auth-shell'
import { createClient } from '@/lib/supabase/server'

export default async function EmailChangePage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams
  const { data: { user } } = await (await createClient()).auth.getUser()
  const pending = user?.new_email
  return (
    <AuthShell title={pending ? 'Email change pending' : 'Email confirmation'}>
      <div className="flex flex-col gap-4 text-center text-sm text-muted-foreground">
        {pending ? (
          <>
            <p>Your email has not changed yet. The current address is <span className="font-medium text-foreground">{user?.email}</span>; the requested address is <span className="font-medium text-foreground">{pending}</span>.</p>
            <p>Check both inboxes and confirm each email if requested. Use the latest messages; requesting new links invalidates the earlier ones.</p>
          </>
        ) : status === 'pending' ? (
          <p>One confirmation was accepted. To complete the change, open and confirm the email sent to the other address. The original email remains active until both confirmations are complete.</p>
        ) : user ? (
          <p>Your account currently uses <span className="font-medium text-foreground">{user.email}</span>. Use this address the next time you sign in. If this is not your requested address, check both inboxes and your profile for a pending change.</p>
        ) : (
          <p>Sign in and check your profile to see whether the email change is complete. If it is pending, check both inboxes and confirm each email if requested.</p>
        )}
        <Link href="/" className="font-medium text-primary hover:underline">Continue to your account</Link>
        <Link href="/auth/login" className="font-medium text-primary hover:underline">Sign in</Link>
      </div>
    </AuthShell>
  )
}
