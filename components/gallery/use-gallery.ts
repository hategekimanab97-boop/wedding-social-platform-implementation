'use client'

import { useEffect, useMemo } from 'react'
import useSWR from 'swr'
import { createClient } from '@/lib/supabase/client'
import { usePortal } from '@/components/portal/portal-context'

export interface Album {
  id: string
  name: string
  description: string | null
  created_at: string
}

export interface Photo {
  id: string
  album_id: string | null
  image_path: string
  caption: string | null
  published_at: string
  published_by: string | null
  source_message_id: string | null
  likes: number
  likedByMe: boolean
}

export type SortKey = 'newest' | 'oldest' | 'liked'

export function useAlbums() {
  const { weddingId } = usePortal()
  return useSWR(['albums', weddingId], async () => {
    const { data, error } = await createClient()
      .from('gallery_albums')
      .select('id, name, description, created_at')
      .eq('wedding_id', weddingId)
      .order('created_at', { ascending: true })
    if (error) throw error
    return data as Album[]
  })
}

export function useGallery(sort: SortKey, albumId: string | null) {
  const { weddingId, userId } = usePortal()
  const swr = useSWR(['gallery', weddingId], async () => {
    const { data, error } = await createClient()
      .from('gallery_photos')
      .select('id, album_id, image_path, caption, published_at, published_by, source_message_id, gallery_likes(user_id)')
      .eq('wedding_id', weddingId)
    if (error) throw error
    return (data ?? []).map((p) => {
      const likes = (p.gallery_likes as { user_id: string }[]) ?? []
      return {
        ...p,
        likes: likes.length,
        likedByMe: likes.some((l) => l.user_id === userId),
      }
    }) as Photo[]
  })

  const { mutate } = swr
  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel(`gallery-${weddingId}-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'gallery_photos', filter: `wedding_id=eq.${weddingId}` }, () =>
        mutate(),
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'gallery_likes' }, () => mutate())
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [weddingId, mutate])

  const photos = useMemo(() => {
    const list = (swr.data ?? []).filter((p) => !albumId || p.album_id === albumId)
    return [...list].sort((a, b) => {
      if (sort === 'liked') return b.likes - a.likes || b.published_at.localeCompare(a.published_at)
      if (sort === 'oldest') return a.published_at.localeCompare(b.published_at)
      return b.published_at.localeCompare(a.published_at)
    })
  }, [swr.data, sort, albumId])

  async function toggleLike(photo: Photo) {
    const supabase = createClient()
    mutate(
      (list) =>
        list?.map((p) =>
          p.id === photo.id ? { ...p, likedByMe: !p.likedByMe, likes: p.likes + (p.likedByMe ? -1 : 1) } : p,
        ),
      { revalidate: false },
    )
    const { error } = photo.likedByMe
      ? await supabase.from('gallery_likes').delete().eq('photo_id', photo.id).eq('user_id', userId)
      : await supabase.from('gallery_likes').insert({ photo_id: photo.id, user_id: userId })
    if (error && error.code !== '23505') {
      mutate()
      throw error
    }
  }

  return { ...swr, photos, toggleLike }
}
