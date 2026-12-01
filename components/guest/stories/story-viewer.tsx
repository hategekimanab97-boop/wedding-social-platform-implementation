'use client'

import { useCallback, useEffect, useState } from 'react'
import useSWR from 'swr'
import { ChevronLeft, ChevronRight, Eye, Pause, Play, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { useSignedUrl } from '@/lib/media'
import { timeAgo } from '@/lib/format'
import { usePortal } from '@/components/portal/portal-context'
import { UserAvatar } from '@/components/user-avatar'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import type { StoryGroup } from './use-stories'

const DURATION = 5000

export function StoryViewer({
  groups,
  startIndex,
  onClose,
  onDeleted,
}: {
  groups: StoryGroup[]
  startIndex: number
  onClose: () => void
  onDeleted: () => void
}) {
  const { userId } = usePortal()
  const [g, setG] = useState(startIndex)
  const [s, setS] = useState(0)
  const [paused, setPaused] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [showViewers, setShowViewers] = useState(false)

  const group = groups[g]
  const story = group?.stories[s]
  const isOwner = story?.author_id === userId
  const url = useSignedUrl('guest-stories', story?.image_path, story?.expires_at)

  const next = useCallback(() => {
    setElapsed(0)
    if (!group) return onClose()
    if (s < group.stories.length - 1) setS(s + 1)
    else if (g < groups.length - 1) {
      setG(g + 1)
      setS(0)
    } else onClose()
  }, [g, s, group, groups.length, onClose])

  const prev = () => {
    setElapsed(0)
    if (s > 0) setS(s - 1)
    else if (g > 0) {
      setG(g - 1)
      setS(0)
    }
  }

  useEffect(() => {
    if (paused || showViewers || !url) return
    const t = setInterval(() => setElapsed((e) => e + 100), 100)
    return () => clearInterval(t)
  }, [paused, showViewers, url])

  useEffect(() => {
    if (!story) return
    const remaining = Date.parse(story.expires_at) - Date.now()
    if (remaining <= 0) {
      next()
      return
    }
    const timer = setTimeout(next, remaining)
    return () => clearTimeout(timer)
  }, [story?.id, story?.expires_at, next])

  useEffect(() => {
    if (elapsed >= DURATION) next()
  }, [elapsed, next])

  useEffect(() => {
    if (!story || isOwner) return
    createClient()
      .from('story_views')
      .upsert({ story_id: story.id, viewer_id: userId }, { onConflict: 'story_id,viewer_id', ignoreDuplicates: true })
      .then(() => null)
  }, [story, isOwner, userId])

  const { data: viewers } = useSWR(isOwner && story ? ['story-views', story.id] : null, async () => {
    const { data } = await createClient()
      .from('story_views')
      .select('viewer_id, viewed_at, viewer:profiles(full_name, avatar_path)')
      .eq('story_id', story!.id)
      .order('viewed_at', { ascending: false })
    return (data ?? []) as unknown as {
      viewer_id: string
      viewed_at: string
      viewer: { full_name: string; avatar_path: string | null } | null
    }[]
  })

  async function remove() {
    if (!story) return
    const supabase = createClient()
    const { error } = await supabase.from('stories').delete().eq('id', story.id).eq('author_id', userId)
    if (error) return toast.error('Could not delete this story.')
    await supabase.storage.from('guest-stories').remove([story.image_path])
    toast.success('Story deleted')
    onDeleted()
    onClose()
  }

  if (!group || !story) return null

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        className="flex h-dvh max-h-dvh w-full max-w-full flex-col gap-0 rounded-none border-0 bg-black p-0 text-white sm:h-[90dvh] sm:max-w-[min(420px,95vw)] sm:rounded-2xl"
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') next()
          if (e.key === 'ArrowLeft') prev()
        }}
      >
        <DialogTitle className="sr-only">{group.name}&apos;s story</DialogTitle>
        <div className="absolute inset-x-0 top-0 z-10 flex flex-col gap-3 bg-gradient-to-b from-black/70 to-transparent p-3">
          <div className="flex gap-1" aria-hidden="true">
            {group.stories.map((st, i) => (
              <div key={st.id} className="h-0.5 flex-1 overflow-hidden rounded-full bg-white/30">
                <div
                  className="h-full bg-white"
                  style={{ width: i < s ? '100%' : i === s ? `${Math.min(100, (elapsed / DURATION) * 100)}%` : '0%' }}
                />
              </div>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <UserAvatar name={group.name} path={group.avatarPath} className="size-8" />
            <p className="text-sm font-semibold">{group.name}</p>
            <time className="text-xs text-white/70" dateTime={story.created_at}>
              {timeAgo(story.created_at)}
            </time>
            <div className="ml-auto flex items-center">
              <Button
                variant="ghost"
                size="icon"
                className="text-white hover:bg-white/10 hover:text-white"
                aria-label={paused ? 'Play' : 'Pause'}
                onClick={() => setPaused((p) => !p)}
              >
                {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
              </Button>
              {isOwner && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-white hover:bg-white/10 hover:text-white"
                  aria-label="Delete story"
                  onClick={remove}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              )}
              <Button
                variant="ghost"
                size="icon"
                className="text-white hover:bg-white/10 hover:text-white"
                aria-label="Close stories"
                onClick={onClose}
              >
                <X aria-hidden="true" />
              </Button>
            </div>
          </div>
        </div>

        <div className="relative flex flex-1 items-center justify-center overflow-hidden">
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt={`Story by ${group.name}`} className="max-h-full w-full object-contain" />
          ) : (
            <div className="size-10 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-label="Loading" />
          )}
          <button type="button" className="absolute inset-y-0 left-0 w-1/3" onClick={prev} aria-label="Previous story">
            <ChevronLeft className="ml-2 hidden size-8 opacity-70 sm:block" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="absolute inset-y-0 right-0 flex w-1/3 items-center justify-end"
            onClick={next}
            aria-label="Next story"
          >
            <ChevronRight className="mr-2 hidden size-8 opacity-70 sm:block" aria-hidden="true" />
          </button>
        </div>

        {isOwner && (
          <div className="relative z-10 border-t border-white/10 bg-black/80 p-3">
            <button
              type="button"
              className="flex items-center gap-2 text-sm"
              onClick={() => setShowViewers((v) => !v)}
              aria-expanded={showViewers}
            >
              <Eye className="size-4" aria-hidden="true" /> {viewers?.length ?? 0} viewer
              {viewers?.length === 1 ? '' : 's'}
            </button>
            {showViewers && (
              <ul className="mt-3 flex max-h-56 flex-col gap-3 overflow-y-auto">
                {viewers?.length === 0 && <li className="text-sm text-white/60">No one has viewed this yet.</li>}
                {viewers?.map((v) => (
                  <li key={v.viewer_id} className="flex items-center gap-3">
                    <UserAvatar name={v.viewer?.full_name} path={v.viewer?.avatar_path} className="size-8" />
                    <span className="text-sm">{v.viewer?.full_name}</span>
                    <span className="ml-auto text-xs text-white/60">{timeAgo(v.viewed_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
