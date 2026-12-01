'use client'

import { useState } from 'react'
import { ChevronLeft, ChevronRight, Heart, Images } from 'lucide-react'
import { toast } from 'sonner'
import { useSignedUrl } from '@/lib/media'
import { cn } from '@/lib/utils'
import { Lightbox } from '@/components/chat/lightbox'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import type { Album, Photo, SortKey } from './use-gallery'

export function GalleryToolbar({
  albums,
  albumId,
  onAlbum,
  sort,
  onSort,
}: {
  albums: Album[] | undefined
  albumId: string | null
  onAlbum: (id: string | null) => void
  sort: SortKey
  onSort: (s: SortKey) => void
}) {
  const sorts: { value: SortKey; label: string }[] = [
    { value: 'newest', label: 'Newest' },
    { value: 'oldest', label: 'Oldest' },
    { value: 'liked', label: 'Most liked' },
  ]
  const chip = (active: boolean) =>
    cn(
      'min-h-11 shrink-0 rounded-full border px-3 py-1.5 text-sm transition-colors',
      active ? 'border-foreground bg-foreground text-background' : 'hover:bg-muted',
    )
  return (
    <div className="flex flex-col gap-3 px-4 md:px-8">
      <div className="no-scrollbar flex gap-2 overflow-x-auto" role="tablist" aria-label="Albums">
        <button type="button" role="tab" aria-selected={!albumId} className={chip(!albumId)} onClick={() => onAlbum(null)}>
          All photos
        </button>
        {albums?.map((a) => (
          <button
            key={a.id}
            type="button"
            role="tab"
            aria-selected={albumId === a.id}
            className={chip(albumId === a.id)}
            onClick={() => onAlbum(a.id)}
          >
            {a.name}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-1 text-sm" role="radiogroup" aria-label="Sort photos">
        <span className="mr-1 text-muted-foreground">Sort</span>
        {sorts.map((s) => (
          <button
            key={s.value}
            type="button"
            role="radio"
            aria-checked={sort === s.value}
            onClick={() => onSort(s.value)}
            className={cn('min-h-11 rounded-md px-2 py-1', sort === s.value ? 'font-semibold text-foreground' : 'text-muted-foreground hover:text-foreground')}
          >
            {s.label}
          </button>
        ))}
      </div>
    </div>
  )
}

export function GalleryGrid({
  photos,
  isLoading,
  onToggleLike,
  renderActions,
  emptyText,
}: {
  photos: Photo[]
  isLoading: boolean
  onToggleLike?: (p: Photo) => Promise<void>
  renderActions?: (p: Photo, close: () => void) => React.ReactNode
  emptyText: string
}) {
  const [index, setIndex] = useState<number | null>(null)
  const current = index !== null ? photos[index] : null

  if (isLoading) {
    return (
      <div className="grid grid-cols-3 gap-1 px-1 md:gap-3 md:px-8">
        {Array.from({ length: 9 }).map((_, i) => (
          <Skeleton key={i} className="aspect-square rounded-none md:rounded-xl" />
        ))}
      </div>
    )
  }

  if (!photos.length) {
    return (
      <div className="mx-4 flex flex-col items-center gap-3 rounded-2xl border border-dashed py-16 text-center md:mx-8">
        <Images className="size-10 text-muted-foreground" aria-hidden="true" />
        <p className="text-sm text-muted-foreground">{emptyText}</p>
      </div>
    )
  }

  return (
    <>
      <ul className="grid grid-cols-3 gap-1 px-1 md:gap-3 md:px-8">
        {photos.map((p, i) => (
          <li key={p.id}>
            <PhotoTile photo={p} onOpen={() => setIndex(i)} />
          </li>
        ))}
      </ul>
      {current && (
        <PhotoLightbox
          photo={current}
          onClose={() => setIndex(null)}
          onPrev={index! > 0 ? () => setIndex(index! - 1) : undefined}
          onNext={index! < photos.length - 1 ? () => setIndex(index! + 1) : undefined}
          onToggleLike={onToggleLike}
          actions={renderActions?.(current, () => setIndex(null))}
        />
      )}
    </>
  )
}

function PhotoTile({ photo, onOpen }: { photo: Photo; onOpen: () => void }) {
  const url = useSignedUrl('wedding-gallery', photo.image_path)
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group relative block aspect-square w-full overflow-hidden bg-muted md:rounded-xl"
      aria-label={`Open photo${photo.caption ? `: ${photo.caption}` : ''}, ${photo.likes} likes`}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={photo.caption ?? 'Wedding photo'} loading="lazy" className="size-full object-cover transition-transform group-hover:scale-105" />
      ) : (
        <Skeleton className="size-full rounded-none" />
      )}
      <span className="absolute inset-0 flex items-center justify-center gap-1.5 bg-black/35 text-sm font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100">
        <Heart className="size-5 fill-current" aria-hidden="true" /> {photo.likes}
      </span>
    </button>
  )
}

function PhotoLightbox({
  photo,
  onClose,
  onPrev,
  onNext,
  onToggleLike,
  actions,
}: {
  photo: Photo
  onClose: () => void
  onPrev?: () => void
  onNext?: () => void
  onToggleLike?: (p: Photo) => Promise<void>
  actions?: React.ReactNode
}) {
  const url = useSignedUrl('wedding-gallery', photo.image_path)
  const navBtn = 'text-white hover:bg-white/10 hover:text-white'
  return (
    <Lightbox src={url} alt={photo.caption ?? 'Wedding photo'} onClose={onClose}>
      <Button variant="ghost" size="icon-lg" className={navBtn} onClick={onPrev} disabled={!onPrev} aria-label="Previous photo">
        <ChevronLeft aria-hidden="true" />
      </Button>
      <Button variant="ghost" size="icon-lg" className={navBtn} onClick={onNext} disabled={!onNext} aria-label="Next photo">
        <ChevronRight aria-hidden="true" />
      </Button>
      {onToggleLike ? (
        <Button
          variant="ghost"
          className={navBtn}
          aria-pressed={photo.likedByMe}
          aria-label={photo.likedByMe ? 'Unlike photo' : 'Like photo'}
          onClick={() => onToggleLike(photo).catch(() => toast.error('Could not update your like.'))}
        >
          <Heart className={cn('size-5', photo.likedByMe && 'fill-red-500 text-red-500')} aria-hidden="true" />
          {photo.likes}
        </Button>
      ) : (
        <span className="flex items-center gap-1.5 px-2 text-sm">
          <Heart className="size-4 fill-current" aria-hidden="true" /> {photo.likes} like{photo.likes === 1 ? '' : 's'}
        </span>
      )}
      {photo.caption && <p className="hidden truncate text-sm text-white/80 sm:block">{photo.caption}</p>}
      {actions}
    </Lightbox>
  )
}
