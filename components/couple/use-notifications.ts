'use client'

import { useEffect } from 'react'
import useSWR from 'swr'
import { createClient } from '@/lib/supabase/client'
import { usePortal } from '@/components/portal/portal-context'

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

/** One row per conversation: the badge counts unread conversations, not messages. Shared by both couple accounts. */
export function useNotifications() {
  const { weddingId } = usePortal()
  const swr = useSWR(['notifications', weddingId], async () => {
    const { data, error } = await createClient()
      .from('notifications')
      .select(
        'id, conversation_id, is_read, updated_at, conversation:conversations(guest_id, last_message_preview, last_message_at, guest:profiles(full_name, avatar_path))',
      )
      .eq('wedding_id', weddingId)
      .order('updated_at', { ascending: false })
    if (error) throw error
    return data as unknown as NotificationRow[]
  })

  const { mutate } = swr
  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel(`notifications-${weddingId}-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications', filter: `wedding_id=eq.${weddingId}` },
        () => mutate(),
      )
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [weddingId, mutate])

  return swr
}

export function useUnreadConversations() {
  const swr = useNotifications()
  return { ...swr, data: swr.data?.filter((n) => !n.is_read) }
}
