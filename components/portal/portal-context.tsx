'use client'

import { createContext, useContext, useEffect } from 'react'
import useSWR from 'swr'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { CLOSED_MESSAGE, isSubmissionOpen, type SessionContext, type Wedding } from '@/lib/types'

const PortalContext = createContext<SessionContext | null>(null)

export function PortalProvider({ value, children }: { value: SessionContext; children: React.ReactNode }) {
  return <PortalContext.Provider value={value}>{children}</PortalContext.Provider>
}

export function usePortal() {
  const ctx = useContext(PortalContext)
  if (!ctx) throw new Error('usePortal must be used inside PortalProvider')
  return ctx
}

export function useProfile(userId: string) {
  return useSWR(['profile', userId], async () => {
    const { data } = await createClient()
      .from('profiles')
      .select('id, full_name, avatar_path')
      .eq('id', userId)
      .single()
    return data
  })
}

export function useWedding() {
  const { weddingId } = usePortal()
  const swr = useSWR<Wedding | null>(['wedding', weddingId], async () => {
    const { data } = await createClient()
      .from('weddings')
      .select(
        'id, title, wedding_date, venue, location, description, timezone, submissions_closed, submissions_close_at, closed_at',
      )
      .eq('id', weddingId)
      .single()
    return data
  })

  const { mutate } = swr
  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel(`wedding-${weddingId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'weddings', filter: `id=eq.${weddingId}` }, () =>
        mutate(),
      )
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [weddingId, mutate])

  return swr
}

/** Returns a guard that shows the closure notice and returns false when submissions are closed. */
export function useSubmissionGuard() {
  const { data: wedding, mutate } = useWedding()
  return async () => {
    const fresh = await mutate()
    if (!isSubmissionOpen(fresh ?? wedding)) {
      toast.error(CLOSED_MESSAGE)
      return false
    }
    return true
  }
}
