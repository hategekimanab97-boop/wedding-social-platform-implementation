import { AuthShell } from '@/components/auth/auth-shell'
import { Button } from '@/components/ui/button'
import Link from 'next/link'

export default async function ConfirmEmailPage({ searchParams }: {
  searchParams: Promise<{ token_hash?: string; type?: string; next?: string }>
}) {
  const { token_hash, type, next } = await searchParams
  const valid = token_hash && ['signup', 'email', 'recovery', 'email_change'].includes(type ?? '')
  return (
    <AuthShell title="Confirm your request" subtitle="Continue to verify this email link.">
      {valid ? (
        <form action="/auth/callback" method="post" className="flex flex-col gap-4">
          <input type="hidden" name="token_hash" value={token_hash} />
          <input type="hidden" name="type" value={type} />
          <input type="hidden" name="next" value={next ?? '/'} />
          <p className="text-sm text-muted-foreground">Only continue if you requested this change.</p>
          <Button type="submit">Continue</Button>
        </form>
      ) : <Link href="/auth/login" className="text-primary underline">This link is invalid. Return to sign in.</Link>}
    </AuthShell>
  )
}
