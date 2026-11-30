'use client'

import { Bell, Images, MessageCircle, Settings, UserRound } from 'lucide-react'
import { AppShell, type NavItem } from '@/components/portal/app-shell'
import { useUnreadConversations } from '@/components/couple/use-notifications'

export function CoupleShell({ children }: { children: React.ReactNode }) {
  const { data: unread } = useUnreadConversations()
  const items: NavItem[] = [
    { href: '/couple/guests', label: 'Guests', icon: MessageCircle },
    { href: '/couple/notifications', label: 'Notifications', icon: Bell, badge: unread?.length ?? 0 },
    { href: '/couple/gallery', label: 'Gallery', icon: Images },
    { href: '/couple/profile', label: 'Profile', icon: UserRound },
    { href: '/couple/settings', label: 'Ceremony', icon: Settings },
  ]
  return (
    <AppShell items={items} label="Couple management navigation">
      {children}
    </AppShell>
  )
}
