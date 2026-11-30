import type { Metadata } from 'next'
import { NotificationsView } from '@/components/couple/notifications-view'

export const metadata: Metadata = { title: 'Notifications' }

export default function NotificationsPage() {
  return <NotificationsView />
}
