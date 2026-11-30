'use client'

import { useState } from 'react'
import { FolderPlus, Pencil, Trash2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { usePortal } from '@/components/portal/portal-context'
import { PageHeader } from '@/components/portal/app-shell'
import { GalleryGrid, GalleryToolbar } from '@/components/gallery/gallery-grid'
import { useAlbums, useGallery, type Album, type Photo, type SortKey } from '@/components/gallery/use-gallery'
import { Button } from '@/components/ui/button'
import { AlbumDialog } from './album-dialog'
import { UploadDialog } from './upload-dialog'

export function GalleryManager() {
  const { weddingId } = usePortal()
  const { data: albums, mutate: mutateAlbums } = useAlbums()
  const [sort, setSort] = useState<SortKey>('newest')
  const [albumId, setAlbumId] = useState<string | null>(null)
  const { photos, isLoading, data: all, mutate } = useGallery(sort, albumId)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [albumDialog, setAlbumDialog] = useState<Album | 'new' | null>(null)
  const album = albums?.find((a) => a.id === albumId)
  const totalLikes = (all ?? []).reduce((n, p) => n + p.likes, 0)

  async function deletePhoto(p: Photo, close: () => void) {
    if (!window.confirm('Delete this photo from the gallery? Guests will no longer see it.')) return
    const supabase = createClient()
    const { error } = await supabase.from('gallery_photos').delete().eq('id', p.id)
    if (error) return toast.error('Could not delete the photo.')
    await supabase.storage.from('wedding-gallery').remove([p.image_path])
    await supabase.rpc('log_audit', { w: weddingId, act: 'gallery_photo_deleted', det: { photo_id: p.id } })
    toast.success('Photo deleted')
    close()
    mutate()
  }

  async function movePhoto(p: Photo, target: string) {
    const { error } = await createClient()
      .from('gallery_photos')
      .update({ album_id: target === 'none' ? null : target })
      .eq('id', p.id)
    if (error) return toast.error('Could not move the photo.')
    toast.success('Photo moved')
    mutate()
  }

  async function deleteAlbum(a: Album) {
    if (!window.confirm(`Delete the album "${a.name}"? Its photos stay in the gallery without an album.`)) return
    const { error } = await createClient().from('gallery_albums').delete().eq('id', a.id)
    if (error) return toast.error('Could not delete the album.')
    setAlbumId(null)
    mutateAlbums()
    mutate()
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 pb-10">
      <PageHeader title="Gallery">
        <Button variant="outline" onClick={() => setAlbumDialog('new')}>
          <FolderPlus aria-hidden="true" /> <span className="hidden sm:inline">New album</span>
        </Button>
        <Button onClick={() => setUploadOpen(true)}>
          <Upload aria-hidden="true" /> <span className="hidden sm:inline">Upload</span>
        </Button>
      </PageHeader>
      <p className="px-4 text-sm text-muted-foreground md:px-8">
        {all?.length ?? 0} published photo{all?.length === 1 ? '' : 's'} · {totalLikes} like{totalLikes === 1 ? '' : 's'} ·{' '}
        {albums?.length ?? 0} album{albums?.length === 1 ? '' : 's'}
      </p>
      <GalleryToolbar albums={albums} albumId={albumId} onAlbum={setAlbumId} sort={sort} onSort={setSort} />
      {album && (
        <div className="mx-4 flex items-center justify-between gap-3 rounded-xl border p-3 md:mx-8">
          <div className="min-w-0">
            <p className="font-medium">{album.name}</p>
            {album.description && <p className="truncate text-sm text-muted-foreground">{album.description}</p>}
          </div>
          <div className="flex shrink-0 gap-1">
            <Button variant="ghost" size="icon" aria-label="Edit album" onClick={() => setAlbumDialog(album)}>
              <Pencil aria-hidden="true" />
            </Button>
            <Button variant="ghost" size="icon" className="text-destructive" aria-label="Delete album" onClick={() => deleteAlbum(album)}>
              <Trash2 aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}
      <GalleryGrid
        photos={photos}
        isLoading={isLoading}
        emptyText="No photos yet. Upload photos or publish images from guest messages."
        renderActions={(p, close) => (
          <>
            <label htmlFor={`move-${p.id}`} className="sr-only">
              Move to album
            </label>
            <select
              id={`move-${p.id}`}
              value={p.album_id ?? 'none'}
              onChange={(e) => movePhoto(p, e.target.value)}
              className="h-9 max-w-36 rounded-lg border border-white/20 bg-black/40 px-2 text-sm text-white"
            >
              <option value="none">No album</option>
              {albums?.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <Button variant="destructive" onClick={() => deletePhoto(p, close)}>
              <Trash2 aria-hidden="true" /> <span className="hidden sm:inline">Delete</span>
            </Button>
          </>
        )}
      />
      <UploadDialog open={uploadOpen} onClose={() => setUploadOpen(false)} defaultAlbum={albumId} onUploaded={() => mutate()} />
      <AlbumDialog
        album={albumDialog}
        onClose={() => setAlbumDialog(null)}
        onSaved={(id) => {
          mutateAlbums()
          if (id) setAlbumId(id)
        }}
      />
    </div>
  )
}
