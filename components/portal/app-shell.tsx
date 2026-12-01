'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { LucideIcon } from 'lucide-react'
import { LogoMark } from '@/components/logo'
import { ThemeToggle } from '@/components/portal/theme-toggle'
import { cn } from '@/lib/utils'

export interface NavItem {
  href: string
  label: string
  icon: LucideIcon
  badge?: number
}

function Badge({ count }: { count?: number }) {
  if (!count) return null
  return (
    <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold leading-none text-white">
      {count > 99 ? '99+' : count}
      <span className="sr-only"> unread</span>
    </span>
  )
}

export function AppShell({ items, children, label }: { items: NavItem[]; children: React.ReactNode; label: string }) {
  const pathname = usePathname()
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`)

  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-20 shrink-0 flex-col border-r bg-sidebar px-3 py-6 lg:flex lg:w-64">
        <Link href={items[0].href} className="mb-8 flex items-center gap-3 px-2" aria-label="Home">
          <LogoMark className="size-10 shrink-0 text-base" />
          <span className="hidden font-serif text-xl font-semibold italic lg:inline">Deborah &amp; Justin</span>
        </Link>
        <nav aria-label={label} className="flex flex-1 flex-col gap-1">
          {items.map((item) => {
            const active = isActive(item.href)
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-4 rounded-xl px-3 py-3 text-sm transition-colors hover:bg-sidebar-accent',
                  active ? 'font-semibold text-foreground' : 'text-muted-foreground',
                )}
              >
                <span className="relative">
                  <item.icon className="size-6" strokeWidth={active ? 2.4 : 1.8} aria-hidden="true" />
                  <Badge count={item.badge} />
                </span>
                <span className="hidden lg:inline">{item.label}</span>
                <span className="sr-only lg:hidden">{item.label}</span>
              </Link>
            )
          })}
        </nav>
        <ThemeToggle className="self-center lg:self-start" />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-background/90 px-4 backdrop-blur lg:hidden">
          <Link href={items[0].href} className="flex items-center gap-2" aria-label="Home">
            <LogoMark className="size-8 text-sm" />
            <span className="font-serif text-lg font-semibold italic">Deborah &amp; Justin</span>
          </Link>
          <ThemeToggle />
        </header>
        <main className="flex-1 pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-0">{children}</main>
        <nav
          aria-label={label}
          className="fixed inset-x-0 bottom-0 z-30 flex h-[calc(4rem+env(safe-area-inset-bottom))] items-stretch justify-around border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
        >
          {items.map((item) => {
            const active = isActive(item.href)
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-center text-[11px] leading-tight',
                  active ? 'text-foreground' : 'text-muted-foreground',
                )}
              >
                <span className="relative">
                  <item.icon className="size-6" strokeWidth={active ? 2.4 : 1.8} aria-hidden="true" />
                  <Badge count={item.badge} />
                </span>
                {item.label}
              </Link>
            )
          })}
        </nav>
      </div>
    </div>
  )
}

export function PageHeader({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 pb-2 pt-5 md:px-8 md:pt-8">
      <h1 className="font-serif text-3xl font-semibold">{title}</h1>
      {children && <div className="flex items-center gap-2">{children}</div>}
    </div>
  )
}
