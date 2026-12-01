'use client'

import { useEffect, useMemo } from 'react'
import useSWR from 'swr'
import { createClient } from '@/lib/supabase/client'
import { usePortal } from '@/components/portal/portal-context'

export interface Story {
  id: string
  author_id: string
  image_path: string
  created_at: string
  expires_at: string
  author: { full_name: string; avatar_path: string | null } | null
}

export interface StoryGroup {
  authorId: string
  name: string
  avatarPath: string | null
  stories: Story[]
  latest: string
}

export function useStories() {
  const { weddingId, userId } = usePortal()
  const swr = useSWR(
    ['stories', weddingId],
    async () => {
      const { data, error } = await createClient()
        .from('stories')
        .select('id, author_id, image_path, created_at, expires_at, author:profiles!stories_author_profile_fkey(full_name, avatar_path)')
        .eq('wedding_id', weddingId)
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: true })
      if (error) throw error
      return data as unknown as Story[]
    },
    { refreshInterval: 60_000 },
  )

  const { mutate } = swr

  useEffect(() => {
    const expiries = (swr.data ?? []).map((story) => Date.parse(story.expires_at))
    const nextExpiry = Math.min(...expiries.filter(Number.isFinite))
    if (!Number.isFinite(nextExpiry)) return

    const timer = setTimeout(() => {
      void mutate()
    }, Math.max(0, nextExpiry - Date.now() + 10))
    return () => clearTimeout(timer)
  }, [swr.data, mutate])

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel(`stories-${weddingId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'stories', filter: `wedding_id=eq.${weddingId}` }, () =>
        mutate(),
      )
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [weddingId, mutate])

  const groups = useMemo(() => {
    const map = new Map<string, StoryGroup>()
    for (const s of swr.data ?? []) {
      const g = map.get(s.author_id) ?? {
        authorId: s.author_id,
        name: s.author?.full_name ?? 'Guest',
        avatarPath: s.author?.avatar_path ?? null,
        stories: [],
        latest: s.created_at,
      }
      g.stories.push(s)
      g.latest = s.created_at
      map.set(s.author_id, g)
    }
    const all = [...map.values()].sort((a, b) => b.latest.localeCompare(a.latest))
    return {
      mine: all.find((g) => g.authorId === userId) ?? null,
      others: all.filter((g) => g.authorId !== userId),
    }
  }, [swr.data, userId])

  return { ...swr, groups }
}
