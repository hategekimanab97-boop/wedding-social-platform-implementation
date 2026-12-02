import Link from 'next/link'
import { AuthShell } from '@/components/auth/auth-shell'
import { SignOutButton } from '@/components/auth/sign-out-button'

const MESSAGES: Record<string, string> = {
  link: 'This link is invalid or has expired. Please request a new one.',
  'recovery-config': 'Password recovery is temporarily unavailable. Please contact the couple for help.',
  unavailable: 'The authentication service is temporarily unavailable. Please try again later.',
  'no-access': 'Your account is not yet associated with this wedding. Please contact Deborah or Justin.',
}

export default async function AuthErrorPage({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const { reason } = await searchParams
  return (
    <AuthShell title="Something needs attention">
      <div className="flex flex-col items-center gap-4 text-center text-sm text-muted-foreground">
        <p>{MESSAGES[reason ?? ''] ?? 'An authentication error occurred. Please try again.'}</p>
        <div className="flex gap-4">
          <Link href="/auth/login" className="font-medium text-primary hover:underline">
            Sign in
          </Link>
          {reason === 'link' && (
            <Link href="/auth/forgot-password" className="font-medium text-primary hover:underline">Request a reset link</Link>
          )}
          {reason === 'no-access' && <SignOutButton variant="link" />}
        </div>
      </div>
    </AuthShell>
  )
}
