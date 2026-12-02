import Link from 'next/link'
import { AuthShell } from '@/components/auth/auth-shell'

export default async function EmailChangePage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams
  return (
    <AuthShell title={status === 'complete' ? 'Email updated' : 'Confirmation received'}>
      <div className="flex flex-col gap-4 text-center text-sm text-muted-foreground">
        <p>{status === 'complete'
          ? 'Your email has been changed. Use the new address the next time you sign in.'
          : 'If another confirmation is required, open the email sent to your other address. Your current email remains active until the change is complete.'}</p>
        <Link href="/" className="font-medium text-primary hover:underline">Continue to your account</Link>
        <Link href="/auth/login" className="font-medium text-primary hover:underline">Sign in</Link>
      </div>
    </AuthShell>
  )
}
