'use client'

import { X } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'

export function Lightbox({
  src,
  alt,
  onClose,
  children,
}: {
  src: string | null | undefined
  alt: string
  onClose: () => void
  children?: React.ReactNode
}) {
  return (
    <Dialog open={Boolean(src)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        className="flex h-dvh max-h-dvh w-full max-w-full flex-col gap-0 rounded-none border-0 bg-black/95 p-0 text-white sm:max-w-full"
      >
        <DialogTitle className="sr-only">{alt}</DialogTitle>
        <div className="flex items-center justify-between gap-2 p-3">
          <div className="flex min-w-0 flex-1 items-center gap-2">{children}</div>
          <Button
            variant="ghost"
            size="icon-lg"
            onClick={onClose}
            className="text-white hover:bg-white/10 hover:text-white"
            aria-label="Close"
          >
            <X aria-hidden="true" />
          </Button>
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-center p-2 pb-6">
          {src && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={src} alt={alt} className="max-h-full max-w-full rounded-lg object-contain" />
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
