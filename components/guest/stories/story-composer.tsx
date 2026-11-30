'use client'

import { useEffect, useState } from 'react'
import { Loader2, Send } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { newPath, uploadWithProgress } from '@/lib/media'
import { CLOSED_MESSAGE } from '@/lib/types'
import { usePortal, useSubmissionGuard } from '@/components/portal/portal-context'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Progress } from '@/components/ui/progress'

export function StoryComposer({
  file,
  onClose,
  onPublished,
}: {
  file: File | null
  onClose: () => void
  onPublished: () => void
}) {
  const { weddingId, userId } = usePortal()
  const guard = useSubmissionGuard()
  const [preview, setPreview] = useState<string | null>(null)
  const [progress, setProgress] = useState<number | null>(null)

  useEffect(() => {
    if (!file) return setPreview(null)
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  async function publish() {
    if (!file) return
    if (!(await guard())) return onClose()
    setProgress(0)
    try {
      const path = newPath(`${weddingId}/${userId}`, file.type)
      await uploadWithProgress('guest-stories', path, file, setProgress)
      const { error } = await createClient()
        .from('stories')
        .insert({ wedding_id: weddingId, author_id: userId, image_path: path })
      if (error) {
        await createClient().storage.from('guest-stories').remove([path])
        throw error
      }
      toast.success('Story published')
      onPublished()
    } catch (e) {
      const msg = e instanceof Error ? e.message : ''
      toast.error(msg.toLowerCase().includes('row-level security') ? CLOSED_MESSAGE : 'Could not publish your story. Please try again.')
    } finally {
      setProgress(null)
    }
  }

  return (
    <Dialog open={Boolean(file)} onOpenChange={(open) => !open && progress === null && onClose()}>
      <DialogContent className="max-w-sm gap-4 p-4">
        <DialogTitle>New story</DialogTitle>
        <DialogDescription>Preview your photo. It will be visible to guests for 24 hours.</DialogDescription>
        {preview && (
          <div className="overflow-hidden rounded-xl bg-black">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt="Selected story preview" className="mx-auto max-h-[60dvh] w-full object-contain" />
          </div>
        )}
        {progress !== null && <Progress value={progress} aria-label="Upload progress" />}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={progress !== null}>
            Cancel
          </Button>
          <Button onClick={publish} disabled={progress !== null}>
            {progress !== null ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Send aria-hidden="true" />}
            Publish story
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
