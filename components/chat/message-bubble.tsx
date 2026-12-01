'use client'

import { useState } from 'react'
import { Images } from 'lucide-react'
import { useSignedUrl } from '@/lib/media'
import type { Message } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Lightbox } from '@/components/chat/lightbox'
import { VoicePlayer } from '@/components/chat/voice-player'
import { Button } from '@/components/ui/button'

export function MessageBubble({
  message,
  mine,
  footer,
  onAddToGallery,
}: {
  message: Pick<Message, 'kind' | 'body' | 'media_path' | 'duration_seconds' | 'deleted_at'> & { localUrl?: string }
  mine: boolean
  footer?: React.ReactNode
  onAddToGallery?: () => void
}) {
  const bucket = message.kind === 'voice' ? 'voice-notes' : 'private-message-media'
  const signed = useSignedUrl(bucket, message.deleted_at || message.localUrl ? null : message.media_path)
  const src = message.localUrl ?? signed
  const [open, setOpen] = useState(false)

  return (
    <div className={cn('flex max-w-[80%] flex-col gap-1 sm:max-w-[65%]', mine ? 'items-end self-end' : 'items-start self-start')}>
      <div
        className={cn(
          'overflow-hidden rounded-3xl',
          mine ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground',
          message.kind === 'image' ? 'p-1' : 'px-4 py-2.5',
        )}
      >
        {message.deleted_at ? (
          <p className="px-1 text-sm italic text-muted-foreground">Message unsent</p>
        ) : message.kind === 'image' ? (
          <button type="button" onClick={() => setOpen(true)} className="block" aria-label="View image full screen">
            {src ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={src} alt="Shared photo" className="max-h-80 w-full rounded-[1.25rem] object-cover" />
            ) : (
              <div className="h-48 w-56 animate-pulse rounded-[1.25rem] bg-foreground/10" />
            )}
          </button>
        ) : message.kind === 'voice' ? (
          <VoicePlayer src={src} duration={Number(message.duration_seconds ?? 0)} inverted={mine} />
        ) : null}
        {message.body && (
          <p className={cn('whitespace-pre-wrap break-words text-[15px] leading-relaxed', message.kind === 'image' && 'px-3 pb-2 pt-1.5')}>
            {message.body}
          </p>
        )}
      </div>
      {footer}
      {!message.deleted_at && message.kind === 'image' && (
        <Lightbox src={open ? src : null} alt="Shared photo" onClose={() => setOpen(false)}>
          {onAddToGallery && (
            <Button
              variant="secondary"
              onClick={() => {
                setOpen(false)
                onAddToGallery()
              }}
            >
              <Images aria-hidden="true" /> Add to Gallery
            </Button>
          )}
        </Lightbox>
      )}
    </div>
  )
}
