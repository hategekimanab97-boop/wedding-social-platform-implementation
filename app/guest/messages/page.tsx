import type { Metadata } from 'next'
import { GuestMessagesView } from '@/components/guest/messages/guest-messages-view'

export const metadata: Metadata = { title: 'Messages' }

export default function MessagesPage() {
  return <GuestMessagesView />
}
