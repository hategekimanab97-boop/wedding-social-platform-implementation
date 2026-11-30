import Link from 'next/link'
import { LogoMark } from '@/components/logo'
import { buttonVariants } from '@/components/ui/button'

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <LogoMark className="size-16 text-2xl" />
      <h1 className="font-serif text-3xl font-semibold">Page not found</h1>
      <p className="max-w-sm text-sm text-muted-foreground">This page doesn&apos;t exist or has moved.</p>
      <Link href="/" className={buttonVariants()}>
        Back to the celebration
      </Link>
    </main>
  )
}
