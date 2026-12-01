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

export function useInbox() {
  const { weddingId } = usePortal()
  const swr = useSWR(['inbox', weddingId], async () => {
    const supabase = createClient()
    const [guests, convs, notes] = await Promise.all([
      supabase
        .from('wedding_guests')
        .select('guest_id, profile:profiles(full_name, avatar_path)')
        .eq('wedding_id', weddingId)
        .eq('hidden_from_inbox', false),
      supabase.from('conversations').select('id, guest_id, last_message_at, last_message_preview').eq('wedding_id', weddingId),
      supabase.from('notifications').select('conversation_id, is_read').eq('wedding_id', weddingId),
    ])
    if (guests.error) throw guests.error
    if (convs.error) throw convs.error
    if (notes.error) throw notes.error
    const convByGuest = new Map((convs.data ?? []).filter((c) => c.guest_id).map((c) => [c.guest_id, c]))
    const unreadConv = new Set((notes.data ?? []).filter((n) => !n.is_read).map((n) => n.conversation_id))
    const rows: InboxRow[] = ((guests.data ?? []) as unknown as { guest_id: string; profile: { full_name: string; avatar_path: string | null } | null }[]).map(
      (g) => {
        const c = convByGuest.get(g.guest_id)
        return {
          guestId: g.guest_id,
          name: g.profile?.full_name ?? 'Guest',
          avatarPath: g.profile?.avatar_path ?? null,
          conversationId: c?.id ?? null,
          lastMessageAt: c?.last_message_at ?? null,
          preview: c?.last_message_preview ?? null,
          unread: c ? unreadConv.has(c.id) : false,
        }
      },
    )
    rows.push(
      ...((convs.data ?? [])
        .filter((conversation) => conversation.guest_id === null && conversation.last_message_at !== null)
        .map((conversation) => ({
          guestId: null,
          name: 'Deleted account',
          avatarPath: null,
          conversationId: conversation.id,
          lastMessageAt: conversation.last_message_at,
          preview: conversation.last_message_preview,
          unread: unreadConv.has(conversation.id),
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
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations', filter }, () => mutate())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter }, () => mutate())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'wedding_guests', filter }, () => mutate())
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [weddingId, mutate])

  return swr
}
