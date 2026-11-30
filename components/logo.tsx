import { cn } from '@/lib/utils'

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center justify-center rounded-full border border-gold/60 font-serif font-semibold italic text-primary',
        className,
      )}
      aria-hidden="true"
    >
      D<span className="mx-[0.08em] text-gold">&amp;</span>J
    </span>
  )
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn('font-serif text-2xl font-semibold italic tracking-tight', className)}>
      Deborah <span className="text-gold">&amp;</span> Justin
    </span>
  )
}
