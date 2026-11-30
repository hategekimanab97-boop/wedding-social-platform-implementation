'use client'

import { useRef, useState } from 'react'
import { ImagePlus, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { usePortal, useProfile, useSubmissionGuard, useWedding } from '@/components/portal/portal-context'
import { PageHeader } from '@/components/portal/app-shell'
import { UserAvatar } from '@/components/user-avatar'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useSignedUrl, validateImage } from '@/lib/media'
import { timeAgo, weddingDateLabel } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useStories, type StoryGroup } from './use-stories'
import { StoryComposer } from './story-composer'
import { StoryViewer } from './story-viewer'

export function StoriesView() {
  const { userId } = usePortal()
  const { data: me } = useProfile(userId)
  const { data: wedding } = useWedding()
  const { groups, isLoading, mutate } = useStories()
  const guard = useSubmissionGuard()
  const inputRef = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<File | null>(null)
  const [viewing, setViewing] = useState<{ list: StoryGroup[]; index: number } | null>(null)

  const ordered = [...(groups.mine ? [groups.mine] : []), ...groups.others]

  async function pickImage() {
    if (!(await guard())) return
    inputRef.current?.click()
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col">
      <PageHeader title="Stories">
        <Button onClick={pickImage} aria-label="Add story">
          <ImagePlus aria-hidden="true" /> <span className="hidden sm:inline">Add story</span>
        </Button>
      </PageHeader>

      {wedding && (wedding.wedding_date || wedding.location) && (
        <p className="px-4 text-sm text-muted-foreground md:px-8">
          {[weddingDateLabel(wedding.wedding_date, wedding.timezone), wedding.venue, wedding.location]
            .filter(Boolean)
            .join(' · ')}
        </p>
      )}

      <div className="no-scrollbar flex gap-4 overflow-x-auto px-4 py-5 md:px-8" role="list" aria-label="Live stories">
        <div role="listitem" className="flex w-18 shrink-0 flex-col items-center gap-1.5">
          <div className="relative">
            <button
              type="button"
              onClick={() => (groups.mine ? setViewing({ list: ordered, index: 0 }) : pickImage())}
              aria-label={groups.mine ? 'View your story' : 'Add to your story'}
            >
              <span className={cn('block rounded-full p-[3px]', groups.mine ? 'story-ring' : 'bg-transparent')}>
                <span className="block rounded-full bg-background p-[2px]">
                  <UserAvatar name={me?.full_name} path={me?.avatar_path} className="size-16" />
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={pickImage}
              className="absolute bottom-0 right-0 flex size-6 items-center justify-center rounded-full border-2 border-background bg-primary text-primary-foreground"
              aria-label="Add story"
            >
              <Plus className="size-3.5" strokeWidth={3} aria-hidden="true" />
            </button>
          </div>
          <span className="w-full truncate text-center text-xs">Your story</span>
        </div>

        {isLoading &&
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex shrink-0 flex-col items-center gap-1.5">
              <Skeleton className="size-[74px] rounded-full" />
              <Skeleton className="h-3 w-12" />
            </div>
          ))}

        {groups.others.map((g, i) => (
          <button
            key={g.authorId}
            role="listitem"
            type="button"
            onClick={() => setViewing({ list: ordered, index: i + (groups.mine ? 1 : 0) })}
            className="flex w-18 shrink-0 flex-col items-center gap-1.5"
            aria-label={`View ${g.name}'s story`}
          >
            <span className="story-ring block rounded-full p-[3px]">
              <span className="block rounded-full bg-background p-[2px]">
                <UserAvatar name={g.name} path={g.avatarPath} className="size-16" />
              </span>
            </span>
            <span className="w-full truncate text-center text-xs">{g.name.split(' ')[0]}</span>
          </button>
        ))}
      </div>

      <section className="px-4 pb-8 md:px-8" aria-labelledby="live-heading">
        <h2 id="live-heading" className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Live now
        </h2>
        {!isLoading && ordered.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed py-16 text-center">
            <ImagePlus className="size-10 text-muted-foreground" aria-hidden="true" />
            <p className="font-medium">No stories yet</p>
            <p className="text-sm text-muted-foreground">Be the first to share a moment. Stories last 24 hours.</p>
            <Button onClick={pickImage} variant="outline">
              Add story
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {ordered.map((g, i) => (
              <StoryTile key={g.authorId} group={g} onOpen={() => setViewing({ list: ordered, index: i })} />
            ))}
          </div>
        )}
      </section>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={async (e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          const err = await validateImage(file)
          if (err) return toast.error(err)
          setPending(file)
        }}
      />

      <StoryComposer
        file={pending}
        onClose={() => setPending(null)}
        onPublished={() => {
          setPending(null)
          mutate()
        }}
      />

      {viewing && (
        <StoryViewer
          groups={viewing.list}
          startIndex={viewing.index}
          onClose={() => setViewing(null)}
          onDeleted={() => mutate()}
        />
      )}
    </div>
  )
}

function StoryTile({ group, onOpen }: { group: StoryGroup; onOpen: () => void }) {
  const latest = group.stories[group.stories.length - 1]
  const url = useSignedUrl('guest-stories', latest.image_path)
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group relative aspect-[9/16] overflow-hidden rounded-2xl bg-muted text-left"
      aria-label={`Open ${group.name}'s story`}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="size-full object-cover transition-transform group-hover:scale-105" />
      ) : (
        <Skeleton className="size-full" />
      )}
      <div className="absolute inset-x-0 top-0 flex items-center gap-2 bg-gradient-to-b from-black/60 to-transparent p-3 text-white">
        <span className="story-ring rounded-full p-[2px]">
          <UserAvatar name={group.name} path={group.avatarPath} className="size-8 border-2 border-black/20" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{group.name}</p>
          <p className="text-xs text-white/80">{timeAgo(latest.created_at)}</p>
        </div>
      </div>
      {group.stories.length > 1 && (
        <span className="absolute bottom-3 right-3 rounded-full bg-black/50 px-2 py-0.5 text-xs text-white">
          {group.stories.length}
        </span>
      )}
    </button>
  )
}
