'use client'

import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { extensionFor } from '@/lib/media'
import type { Message } from '@/lib/types'
import { usePortal } from '@/components/portal/portal-context'
import { AlbumPicker, createAlbum } from '@/components/couple/gallery/album-picker'
import { useAlbums } from '@/components/gallery/use-gallery'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function AddToGalleryDialog({ message, onClose }: { message: Message | null; onClose: () => void }) {
  const { weddingId, userId } = usePortal()
  const { mutate: mutateAlbums } = useAlbums()
  const [albumChoice, setAlbumChoice] = useState<string>('none')
  const [newAlbum, setNewAlbum] = useState('')
  const [caption, setCaption] = useState('')
  const [busy, setBusy] = useState(false)

  async function publish() {
    if (!message?.media_path) return
    setBusy(true)
    const supabase = createClient()
    try {
      let albumId: string | null = albumChoice === 'none' || albumChoice === 'new' ? null : albumChoice
      if (albumChoice === 'new') {
        albumId = await createAlbum(weddingId, userId, newAlbum)
        mutateAlbums()
      }
      const ext = message.media_path.split('.').pop() ?? extensionFor('image/jpeg')
      const dest = `${weddingId}/${crypto.randomUUID()}.${ext}`
      const { error: copyError } = await supabase.storage
        .from('private-message-media')
        .copy(message.media_path, dest, { destinationBucket: 'wedding-gallery' })
      if (copyError) throw copyError
      const { data: photo, error } = await supabase
        .from('gallery_photos')
        .insert({
          wedding_id: weddingId,
          album_id: albumId,
          image_path: dest,
          caption: caption.trim() || message.body || null,
          source_message_id: message.id,
          published_by: userId,
        })
        .select('id')
        .single()
      if (error) {
        await supabase.storage.from('wedding-gallery').remove([dest])
        throw error
      }
      await supabase.rpc('log_audit', {
        w: weddingId,
        act: 'gallery_published_from_message',
        det: { photo_id: photo.id, message_id: message.id },
      })
      toast.success('Published to the gallery')
      setCaption('')
      setNewAlbum('')
      setAlbumChoice('none')
      onClose()
    } catch {
      toast.error('Could not publish this photo.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={Boolean(message)} onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogTitle>Add to Gallery</DialogTitle>
        <DialogDescription>A copy is published to the official album. The private message is not changed.</DialogDescription>
        <div className="flex flex-col gap-4">
          <AlbumPicker value={albumChoice} onChange={setAlbumChoice} newName={newAlbum} onNewName={setNewAlbum} allowNew />
          <div className="flex flex-col gap-2">
            <Label htmlFor="caption">Caption</Label>
            <Input id="caption" maxLength={300} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Optional" />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={publish} disabled={busy || (albumChoice === 'new' && !newAlbum.trim())}>
              {busy && <Loader2 className="animate-spin" aria-hidden="true" />} Publish
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
