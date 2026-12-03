import Link from 'next/link'
import { AuthShell } from '@/components/auth/auth-shell'
import { SignOutButton } from '@/components/auth/sign-out-button'

const MESSAGES: Record<string, string> = {
  link: 'This link is invalid, has expired, or has already been used.',
  verification: 'We could not verify this link. Try signing in or request a new link.',
  browser: 'This link could not be verified in this browser. Try opening it in the browser where you requested it, or request a new link.',
  'recovery-config': 'Password recovery is temporarily unavailable. Please contact the couple for help.',
  unavailable: 'The authentication service is temporarily unavailable. Please try again later.',
  'no-access': 'Your account is not yet associated with this wedding. Please contact Deborah or Justin.',
}

export default async function AuthErrorPage({ searchParams }: { searchParams: Promise<{ reason?: string; type?: string }> }) {
  const { reason, type } = await searchParams
  const linkError = reason === 'link' || reason === 'verification' || reason === 'browser' || reason === 'unavailable'
  return (
    <AuthShell title="Something needs attention">
      <div className="flex flex-col items-center gap-4 text-center text-sm text-muted-foreground">
        <p>{MESSAGES[reason ?? ''] ?? 'An authentication error occurred. Please try again.'}</p>
        {linkError && type === 'email_change' && (
          <p>Sign in and check your profile to see the status of your email change or request new confirmation emails.</p>
        )}
        <div className="flex flex-wrap justify-center gap-4">
          <Link href="/auth/login" className="font-medium text-primary hover:underline">
            Sign in
          </Link>
          {linkError && type !== 'recovery' && type !== 'email_change' && (
            <Link href="/auth/resend-verification" className="font-medium text-primary hover:underline">Resend verification email</Link>
          )}
          {linkError && (type === 'recovery' || !type) && (
            <Link href="/auth/forgot-password" className="font-medium text-primary hover:underline">Request a reset link</Link>
          )}
          {reason === 'no-access' && <SignOutButton variant="link" />}
        </div>
      </div>
    </AuthShell>
  )
}
