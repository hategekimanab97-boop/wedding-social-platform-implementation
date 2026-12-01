'use client'

import { useRef, useState } from 'react'
import { CalendarHeart, ImagePlus, MapPin, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { usePortal, useProfile, useSubmissionGuard, useWedding } from '@/components/portal/portal-context'
import { PageHeader } from '@/components/portal/app-shell'
import { UserAvatar } from '@/components/user-avatar'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { validateImage } from '@/lib/media'
import { weddingDateLabel } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useStories, type StoryGroup } from './use-stories'
import { StoryComposer } from './story-composer'
import { StoryViewer } from './story-viewer'

export function StoriesView() {
  const { userId } = usePortal()
  const { data: me } = useProfile(userId)
  const { data: wedding } = useWedding()
  const { groups, isLoading, error, mutate } = useStories()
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
              className="absolute bottom-0 right-0 flex size-6 items-center justify-center rounded-full border-2 border-background bg-primary text-primary-foreground after:absolute after:-inset-2.5 after:content-['']"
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

      {error && (
        <div className="mx-4 mb-4 flex flex-col items-center gap-3 rounded-2xl border border-dashed py-6 text-center md:mx-8" role="alert">
          <p className="font-medium">Stories couldn&apos;t be loaded.</p>
          <p className="text-sm text-muted-foreground">Check your connection and try again.</p>
          <Button
            onClick={() => {
              void mutate().catch((refreshError: unknown) => console.error('Could not reload stories:', refreshError))
            }}
            variant="outline"
          >
            Try again
          </Button>
        </div>
      )}

      <section
        className="mx-4 mb-8 mt-2 flex flex-col gap-4 rounded-3xl bg-primary/10 px-6 py-5 md:mx-8 md:px-8"
        aria-labelledby="wedding-details-heading"
      >
        <h2 id="wedding-details-heading" className="font-serif text-2xl font-semibold">
          {wedding?.title?.trim() || 'Wedding details'}
        </h2>
        <div className="flex flex-col gap-3 text-sm sm:text-base">
          <p className="flex items-center gap-3">
            <CalendarHeart className="size-5 shrink-0" aria-hidden="true" />
            <span>
              {weddingDateLabel(wedding?.wedding_date ?? null, wedding?.timezone ?? 'UTC') ?? 'Date to be announced'}
            </span>
          </p>
          <p className="flex items-center gap-3">
            <MapPin className="size-5 shrink-0" aria-hidden="true" />
            <span>
              {[...new Set([wedding?.venue, wedding?.location].map((value) => value?.trim()).filter(Boolean))]
                .join(', ') || 'Location to be announced'}
            </span>
          </p>
        </div>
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
