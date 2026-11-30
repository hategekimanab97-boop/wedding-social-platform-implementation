'use client'

import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Loader2, X } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { MAX_GALLERY_BYTES, newPath, uploadWithProgress, validateImage } from '@/lib/media'
import { usePortal } from '@/components/portal/portal-context'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { AlbumPicker } from './album-picker'

interface Item {
  file: File
  url: string
}

export function UploadDialog({
  open,
  onClose,
  defaultAlbum,
  onUploaded,
}: {
  open: boolean
  onClose: () => void
  defaultAlbum: string | null
  onUploaded: () => void
}) {
  const { weddingId, userId } = usePortal()
  const inputRef = useRef<HTMLInputElement>(null)
  const [items, setItems] = useState<Item[]>([])
  const [album, setAlbum] = useState('none')
  const [caption, setCaption] = useState('')
  const [progress, setProgress] = useState<number | null>(null)

  useEffect(() => {
    if (open) setAlbum(defaultAlbum ?? 'none')
  }, [open, defaultAlbum])

  function reset() {
    items.forEach((i) => URL.revokeObjectURL(i.url))
    setItems([])
    setCaption('')
    setProgress(null)
  }

  async function addFiles(files: FileList | null) {
    if (!files) return
    const next: Item[] = []
    for (const f of Array.from(files)) {
      const err = await validateImage(f, MAX_GALLERY_BYTES)
      if (err) toast.error(`${f.name}: ${err}`)
      else next.push({ file: f, url: URL.createObjectURL(f) })
    }
    setItems((list) => [...list, ...next])
  }

  async function publish() {
    const supabase = createClient()
    let done = 0
    setProgress(0)
    for (const item of items) {
      const path = newPath(weddingId, item.file.type)
      try {
        await uploadWithProgress('wedding-gallery', path, item.file, (pct) =>
          setProgress(Math.round(((done + pct / 100) / items.length) * 100)),
        )
        const { error } = await supabase.from('gallery_photos').insert({
          wedding_id: weddingId,
          album_id: album === 'none' ? null : album,
          image_path: path,
          caption: caption.trim() || null,
          published_by: userId,
        })
        if (error) throw error
      } catch {
        toast.error(`Could not publish ${item.file.name}`)
      }
      done += 1
    }
    toast.success(`Published ${done} photo${done === 1 ? '' : 's'}`)
    onUploaded()
    reset()
    onClose()
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o && progress === null) {
          reset()
          onClose()
        }
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogTitle>Upload photos</DialogTitle>
        <DialogDescription>Published photos appear in the guest gallery immediately.</DialogDescription>
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-4 gap-2">
            {items.map((item, i) => (
              <div key={item.url} className="relative aspect-square">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.url} alt={`Selected photo ${i + 1}`} className="size-full rounded-lg object-cover" />
                {progress === null && (
                  <button
                    type="button"
                    onClick={() => {
                      URL.revokeObjectURL(item.url)
                      setItems((l) => l.filter((x) => x !== item))
                    }}
                    className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-foreground text-background"
                    aria-label={`Remove photo ${i + 1}`}
                  >
                    <X className="size-3" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={progress !== null}
              className="flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed text-xs text-muted-foreground hover:border-primary hover:text-primary"
            >
              <ImagePlus className="size-6" aria-hidden="true" /> Add
            </button>
          </div>
          <AlbumPicker value={album} onChange={setAlbum} />
          <div className="flex flex-col gap-2">
            <Label htmlFor="upload-caption">Caption</Label>
            <Input id="upload-caption" maxLength={300} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Optional" />
          </div>
          {progress !== null && <Progress value={progress} aria-label="Upload progress" />}
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              disabled={progress !== null}
              onClick={() => {
                reset()
                onClose()
              }}
            >
              Cancel
            </Button>
            <Button onClick={publish} disabled={!items.length || progress !== null}>
              {progress !== null && <Loader2 className="animate-spin" aria-hidden="true" />}
              Publish {items.length || ''}
            </Button>
          </div>
        </div>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            addFiles(e.target.files)
            e.target.value = ''
          }}
        />
      </DialogContent>
    </Dialog>
  )
}
