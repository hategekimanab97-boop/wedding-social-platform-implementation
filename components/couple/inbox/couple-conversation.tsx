'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import useSWR, { useSWRConfig } from 'swr'
import { ArrowLeft, Loader2, Lock } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { clockTime, dayLabel } from '@/lib/format'
import type { Message } from '@/lib/types'
import { usePortal } from '@/components/portal/portal-context'
import { useCouple, useMessages } from '@/components/chat/use-conversation'
import { MessageBubble } from '@/components/chat/message-bubble'
import { UserAvatar } from '@/components/user-avatar'
import { buttonVariants } from '@/components/ui/button'
import { AddToGalleryDialog } from './add-to-gallery-dialog'

export function CoupleConversation({ guestId, conversationId: deletedConversationId }: { guestId?: string; conversationId?: string }) {
  const { weddingId, userId } = usePortal()
  const { mutate: globalMutate } = useSWRConfig()
  const { data: couple } = useCouple()
  const [publishing, setPublishing] = useState<Message | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)

  const conversationKey = guestId ?? deletedConversationId
  const { data: info, isLoading: infoLoading } = useSWR(conversationKey ? ['guest-conv', weddingId, conversationKey] : null, async () => {
    const supabase = createClient()
    if (deletedConversationId) {
      const { data, error } = await supabase
        .from('conversations')
        .select('id')
        .eq('wedding_id', weddingId)
        .eq('id', deletedConversationId)
        .is('guest_id', null)
        .maybeSingle()
      if (error) throw error
      return { profile: null, conversationId: data?.id ?? null }
    }
    if (!guestId) return { profile: null, conversationId: null }
    const [profile, conv] = await Promise.all([
      supabase.from('profiles').select('full_name, avatar_path').eq('id', guestId).maybeSingle(),
      supabase.from('conversations').select('id').eq('wedding_id', weddingId).eq('guest_id', guestId).maybeSingle(),
    ])
    if (profile.error) throw profile.error
    if (conv.error) throw conv.error
    return { profile: profile.data, conversationId: conv.data?.id ?? null }
  })
  const conversationId = info?.conversationId

  const markRead = useCallback(async () => {
    if (!conversationId) return
    const { error } = await createClient().rpc('mark_conversation_read', { conv: conversationId })
    if (error) return
    globalMutate((key) => Array.isArray(key) && (key[0] === 'notifications' || key[0] === 'inbox'))
  }, [conversationId, globalMutate])

  const onIncoming = useCallback(
    (m: Message) => {
      if (m.sender_id !== userId) markRead()
    },
    [markRead, userId],
  )
  const { data: messages, isLoading } = useMessages(conversationId, onIncoming)

  useEffect(() => {
    markRead()
  }, [markRead])

  useEffect(() => {
    if (messages?.some((m) => !m.deleted_at && !(m.message_reads ?? []).some((read) => read.user_id === userId))) void markRead()
  }, [messages, userId, markRead])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' })
  }, [messages?.length])

  const to = (r: Message['recipient']) =>
    r === 'BOTH'
      ? 'both of you'
      : r === 'BRIDE'
        ? (couple?.bride?.full_name ?? 'the former bride account')
        : (couple?.groom?.full_name ?? 'the former groom account')

  const readers = (m: Message) =>
    (m.message_reads ?? []).map((r) => couple?.byId.get(r.user_id)?.full_name.split(' ').slice(-1)[0]).filter(Boolean)

  if (!infoLoading && (guestId ? !info?.profile : !info?.conversationId)) {
    return <p className="m-auto p-8 text-sm text-muted-foreground">This guest could not be found.</p>
  }

  let lastDay = ''

  return (
    <div className="flex h-full w-full flex-col">
      <header className="flex items-center gap-3 border-b px-3 py-3">
        <Link href="/couple/guests" className={buttonVariants({ variant: 'ghost', size: 'icon-lg', className: 'lg:hidden' })} aria-label="Back to guests">
          <ArrowLeft aria-hidden="true" />
        </Link>
        <UserAvatar name={info?.profile?.full_name} path={info?.profile?.avatar_path} className="size-10" />
        <div className="min-w-0">
          <h2 className="truncate font-semibold">{info?.profile?.full_name ?? (info?.conversationId ? 'Deleted account' : '…')}</h2>
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            <Lock className="size-3" aria-hidden="true" /> Private conversation
          </p>
        </div>
      </header>
      <div className="flex flex-1 flex-col gap-2 overflow-y-auto px-4 py-4">
        {(isLoading || infoLoading) && <Loader2 className="mx-auto mt-10 animate-spin text-muted-foreground" aria-label="Loading" />}
        {!infoLoading && !isLoading && !messages?.length && (
          <p className="m-auto text-sm text-muted-foreground">This guest hasn&apos;t sent any messages yet.</p>
        )}
        {messages?.map((m) => {
          const day = dayLabel(m.created_at)
          const showDay = day !== lastDay
          lastDay = day
          const seen = readers(m)
          return (
            <div key={m.id} className="flex flex-col gap-2">
              {showDay && <p className="my-2 text-center text-xs font-medium text-muted-foreground">{day}</p>}
              <MessageBubble
                message={m}
                mine={m.sender_id === userId}
                onAddToGallery={m.kind === 'image' ? () => setPublishing(m) : undefined}
                footer={
                  <span className="px-2 text-[11px] text-muted-foreground">
                    To {to(m.recipient)} · {clockTime(m.created_at)}
                    {seen.length > 0 && ` · Read by ${seen.join(', ')}`}
                  </span>
                }
              />
            </div>
          )
        })}
        <div ref={bottomRef} />
      </div>
      <p className="border-t px-4 py-3 text-center text-xs text-muted-foreground">
        Open an image to add it to the official gallery. The original message stays private.
      </p>
      <AddToGalleryDialog message={publishing} onClose={() => setPublishing(null)} />
    </div>
  )
}
