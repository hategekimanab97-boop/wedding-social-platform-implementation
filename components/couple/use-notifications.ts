'use client'

import { useEffect } from 'react'
import useSWR from 'swr'
import { createClient } from '@/lib/supabase/client'
import { usePortal } from '@/components/portal/portal-context'
import type { MessageSummary } from './inbox/use-inbox'

export interface NotificationRow {
  id: string
  conversation_id: string
  is_read: boolean
  updated_at: string
  conversation: {
    guest_id: string | null
    last_message_preview: string | null
    last_message_at: string | null
    guest: { full_name: string; avatar_path: string | null } | null
  } | null
}

/** A separate unread summary for the current couple member. */
export function useNotifications() {
  const { weddingId, userId } = usePortal()
  const swr = useSWR(['notifications', weddingId, userId], async () => {
    const supabase = createClient()
    const [summaries, conversations] = await Promise.all([
      supabase.rpc('couple_message_summaries', { w: weddingId }),
      supabase.from('conversations').select('id, guest_id, guest:profiles(full_name, avatar_path)').eq('wedding_id', weddingId),
    ])
    if (summaries.error && summaries.error.code !== 'PGRST202') throw summaries.error
    if (conversations.error) throw conversations.error
    const byId = new Map((conversations.data ?? []).map((c) => [c.id, c]))
    return ((summaries.data ?? []) as MessageSummary[]).map((summary): NotificationRow => {
      const conversation = byId.get(summary.conversation_id)
      return {
        id: summary.conversation_id,
        conversation_id: summary.conversation_id,
        is_read: !summary.unread,
        updated_at: summary.last_message_at,
        conversation: conversation ? {
          guest_id: conversation.guest_id,
          guest: conversation.guest as unknown as { full_name: string; avatar_path: string | null } | null,
          last_message_preview: summary.preview,
          last_message_at: summary.last_message_at,
        } : null,
      }
    }).sort((a, b) => b.updated_at.localeCompare(a.updated_at))
  })

  const { mutate } = swr
  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel(`notifications-${weddingId}-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages', filter: `wedding_id=eq.${weddingId}` },
        () => mutate(),
      )
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'message_reads' }, () => mutate())
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [weddingId, userId, mutate])

  return swr
}

export function useUnreadConversations() {
  const swr = useNotifications()
  return { ...swr, data: swr.data?.filter((n) => !n.is_read) }
}
