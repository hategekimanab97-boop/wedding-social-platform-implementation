'use client'

import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { usePortal } from '@/components/portal/portal-context'
import type { Album } from '@/components/gallery/use-gallery'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { createAlbum } from './album-picker'

export function AlbumDialog({
  album,
  onClose,
  onSaved,
}: {
  album: Album | 'new' | null
  onClose: () => void
  onSaved: (id?: string) => void
}) {
  const { weddingId, userId } = usePortal()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)
  const editing = album && album !== 'new' ? album : null

  useEffect(() => {
    setName(editing?.name ?? '')
    setDescription(editing?.description ?? '')
  }, [editing])

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    setBusy(true)
    try {
      if (editing) {
        const { error } = await createClient()
          .from('gallery_albums')
          .update({ name: name.trim(), description: description.trim() || null })
          .eq('id', editing.id)
        if (error) throw error
        onSaved()
      } else {
        onSaved(await createAlbum(weddingId, userId, name, description))
      }
      toast.success(editing ? 'Album updated' : 'Album created')
      onClose()
    } catch {
      toast.error('Could not save the album.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={Boolean(album)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogTitle>{editing ? 'Edit album' : 'New album'}</DialogTitle>
        <form onSubmit={save} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="album-name">Name</Label>
            <Input id="album-name" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="album-desc">Description</Label>
            <Textarea id="album-desc" maxLength={300} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || !name.trim()}>
              {busy && <Loader2 className="animate-spin" aria-hidden="true" />} Save
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
