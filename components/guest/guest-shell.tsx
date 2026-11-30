'use client'

import { CircleDot, Images, MessageCircle, UserRound } from 'lucide-react'
import { AppShell, type NavItem } from '@/components/portal/app-shell'

const items: NavItem[] = [
  { href: '/guest/stories', label: 'Stories', icon: CircleDot },
  { href: '/guest/messages', label: 'Messages', icon: MessageCircle },
  { href: '/guest/gallery', label: 'Gallery', icon: Images },
  { href: '/guest/profile', label: 'Profile', icon: UserRound },
]

export function GuestShell({ children }: { children: React.ReactNode }) {
  return (
    <AppShell items={items} label="Guest navigation">
      {children}
    </AppShell>
  )
}
