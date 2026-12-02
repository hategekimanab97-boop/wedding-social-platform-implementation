'use client'

import { useEffect } from 'react'
import useSWR from 'swr'
import { createClient } from '@/lib/supabase/client'
import { usePortal } from '@/components/portal/portal-context'

export interface InboxRow {
  guestId: string | null
  name: string
  avatarPath: string | null
  conversationId: string | null
  lastMessageAt: string | null
  preview: string | null
  unread: boolean
}

export interface MessageSummary {
  conversation_id: string
  last_message_at: string
  preview: string | null
  unread: boolean
}

export function useInbox() {
  const { weddingId, userId } = usePortal()
  const swr = useSWR(['inbox', weddingId, userId], async () => {
    const supabase = createClient()
    const [guests, convs, summaries] = await Promise.all([
      supabase
        .from('wedding_guests')
        .select('guest_id, profile:profiles(full_name, avatar_path)')
        .eq('wedding_id', weddingId)
        .eq('hidden_from_inbox', false),
      supabase.from('conversations').select('id, guest_id').eq('wedding_id', weddingId),
      supabase.rpc('couple_message_summaries', { w: weddingId }),
    ])
    if (guests.error) throw guests.error
    if (convs.error) throw convs.error
    // Older databases may not yet have the privacy RPC during deployment.
    // Never fall back to their shared previews or notifications.
    if (summaries.error && summaries.error.code !== 'PGRST202') throw summaries.error
    const convByGuest = new Map((convs.data ?? []).filter((c) => c.guest_id).map((c) => [c.guest_id, c]))
    const summaryByConversation = new Map(((summaries.data ?? []) as MessageSummary[]).map((s) => [s.conversation_id, s]))
    const rows: InboxRow[] = ((guests.data ?? []) as unknown as { guest_id: string; profile: { full_name: string; avatar_path: string | null } | null }[]).map(
      (g) => {
        const c = convByGuest.get(g.guest_id)
        const summary = c ? summaryByConversation.get(c.id) : undefined
        return {
          guestId: g.guest_id,
          name: g.profile?.full_name ?? 'Guest',
          avatarPath: g.profile?.avatar_path ?? null,
          conversationId: c?.id ?? null,
          lastMessageAt: summary?.last_message_at ?? null,
          preview: summary?.preview ?? null,
          unread: summary?.unread ?? false,
        }
      },
    )
    rows.push(
      ...((convs.data ?? [])
        .filter((conversation) => conversation.guest_id === null && summaryByConversation.has(conversation.id))
        .map((conversation) => ({
          guestId: null,
          name: 'Deleted account',
          avatarPath: null,
          conversationId: conversation.id,
          lastMessageAt: summaryByConversation.get(conversation.id)?.last_message_at ?? null,
          preview: summaryByConversation.get(conversation.id)?.preview ?? null,
          unread: summaryByConversation.get(conversation.id)?.unread ?? false,
        }))),
    )
    return rows.sort((a, b) => {
      if (a.lastMessageAt && b.lastMessageAt) return b.lastMessageAt.localeCompare(a.lastMessageAt)
      if (a.lastMessageAt) return -1
      if (b.lastMessageAt) return 1
      return a.name.localeCompare(b.name)
    })
  })

  const { mutate } = swr
  useEffect(() => {
    const supabase = createClient()
    const filter = `wedding_id=eq.${weddingId}`
    const channel = supabase
      .channel(`inbox-${weddingId}-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter }, () => mutate())
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'message_reads' }, () => mutate())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'wedding_guests', filter }, () => mutate())
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [weddingId, userId, mutate])

  return swr
}
