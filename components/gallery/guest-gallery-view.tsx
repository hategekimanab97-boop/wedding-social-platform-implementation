'use client'

import { useState } from 'react'
import { CalendarHeart, MapPin } from 'lucide-react'
import { weddingDateLabel } from '@/lib/format'
import { useWedding } from '@/components/portal/portal-context'
import { PageHeader } from '@/components/portal/app-shell'
import { GalleryGrid, GalleryToolbar } from './gallery-grid'
import { useAlbums, useGallery, type SortKey } from './use-gallery'

export function GuestGalleryView() {
  const { data: wedding } = useWedding()
  const { data: albums } = useAlbums()
  const [sort, setSort] = useState<SortKey>('newest')
  const [albumId, setAlbumId] = useState<string | null>(null)
  const { photos, isLoading, toggleLike } = useGallery(sort, albumId)
  const album = albums?.find((a) => a.id === albumId)

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 pb-10">
      <PageHeader title="Wedding Gallery" />
      {wedding && (
        <div className="mx-4 flex flex-col gap-2 rounded-2xl bg-accent p-4 text-accent-foreground md:mx-8 md:flex-row md:items-center md:gap-6">
          <p className="font-serif text-xl font-semibold italic">{wedding.title}</p>
          <p className="flex items-center gap-2 text-sm">
            <CalendarHeart className="size-4 shrink-0" aria-hidden="true" />
            {weddingDateLabel(wedding.wedding_date, wedding.timezone) ?? 'Date to be announced'}
          </p>
          <p className="flex items-center gap-2 text-sm">
            <MapPin className="size-4 shrink-0" aria-hidden="true" />
            {[wedding.venue, wedding.location].filter(Boolean).join(', ') || 'Location to be announced'}
          </p>
        </div>
      )}
      <GalleryToolbar albums={albums} albumId={albumId} onAlbum={setAlbumId} sort={sort} onSort={setSort} />
      {album?.description && <p className="px-4 text-sm text-muted-foreground md:px-8">{album.description}</p>}
      <GalleryGrid
        photos={photos}
        isLoading={isLoading}
        onToggleLike={toggleLike}
        emptyText="The couple hasn't published photos here yet."
      />
    </div>
  )
}
