import { notFound } from 'next/navigation'
import { CoupleConversation } from '@/components/couple/inbox/couple-conversation'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function DeletedGuestConversationPage({
  params,
}: {
  params: Promise<{ conversationId: string }>
}) {
  const { conversationId } = await params
  if (!UUID.test(conversationId)) notFound()
  return <CoupleConversation conversationId={conversationId} />
}
