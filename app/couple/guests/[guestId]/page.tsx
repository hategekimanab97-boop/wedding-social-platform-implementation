import { notFound } from 'next/navigation'
import { CoupleConversation } from '@/components/couple/inbox/couple-conversation'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function GuestConversationPage({ params }: { params: Promise<{ guestId: string }> }) {
  const { guestId } = await params
  if (!UUID.test(guestId)) notFound()
  return <CoupleConversation guestId={guestId} />
}
