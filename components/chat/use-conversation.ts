'use client'

import { useEffect } from 'react'
import useSWR from 'swr'
import { createClient } from '@/lib/supabase/client'
import { usePortal } from '@/components/portal/portal-context'
import type { Message, Profile, Role } from '@/lib/types'

export function useMessages(conversationId: string | null | undefined, onIncoming?: (m: Message) => void) {
  const { role, userId } = usePortal()
  const swr = useSWR(conversationId ? ['messages', conversationId, userId] : null, async () => {
    const { data, error } = await createClient()
      .from('messages')
      .select(
        'id, conversation_id, wedding_id, sender_id, recipient, kind, body, media_path, duration_seconds, client_id, created_at, deleted_at, message_reads(user_id, read_at)',
      )
      .eq('conversation_id', conversationId!)
      .order('created_at', { ascending: true })
    if (error) throw error
    return (data as Message[]).filter((message) => role === 'GUEST' || message.recipient === 'BOTH' || message.recipient === role)
  })

  const { mutate } = swr
  useEffect(() => {
    if (!conversationId) return
    const supabase = createClient()
    const channel = supabase
      .channel(`conversation-${conversationId}-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` },
        (payload) => {
          mutate()
          const message = payload.new as Message
          if (role === 'GUEST' || message.recipient === 'BOTH' || message.recipient === role) onIncoming?.(message)
        },
      )
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` }, () => mutate())
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'message_reads' }, () => mutate())
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [conversationId, mutate, onIncoming, role])

  return swr
}

export type CoupleMember = Profile & { role: Exclude<Role, 'GUEST'> }

export function useCouple() {
  const { weddingId } = usePortal()
  return useSWR(['couple', weddingId], async () => {
    const { data, error } = await createClient()
      .from('wedding_members')
      .select('role, profile:profiles(id, full_name, avatar_path)')
      .eq('wedding_id', weddingId)
      .in('role', ['BRIDE', 'GROOM'])
    if (error) throw error
    const rows = (data ?? []) as unknown as { role: 'BRIDE' | 'GROOM'; profile: Profile }[]
    const members = rows.map((r) => ({ ...r.profile, role: r.role })) as CoupleMember[]
    return {
      bride: members.find((m) => m.role === 'BRIDE') ?? null,
      groom: members.find((m) => m.role === 'GROOM') ?? null,
      byId: new Map(members.map((m) => [m.id, m])),
    }
  })
}
