'use client'

import { useEffect, useRef, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { toast } from 'sonner'
import { MAX_AVATAR_BYTES, validateImage } from '@/lib/media'

export function AvatarPicker({ file, onChange }: { file: File | null; onChange: (f: File | null) => void }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<string | null>(null)

  useEffect(() => {
    if (!file) return setPreview(null)
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  return (
    <div className="flex items-center gap-4">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-dashed bg-muted text-muted-foreground hover:border-primary hover:text-primary"
        aria-label={file ? 'Change profile image' : 'Add profile image'}
      >
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="Selected profile preview" className="size-full object-cover" />
        ) : (
          <ImagePlus className="size-6" aria-hidden="true" />
        )}
      </button>
      <div className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Profile image</span>
        <span className="text-muted-foreground">Optional · JPG, PNG or WebP up to 5 MB</span>
        {file && (
          <button
            type="button"
            className="inline-flex w-fit items-center gap-1 text-xs text-destructive"
            onClick={() => onChange(null)}
          >
            <X className="size-3" aria-hidden="true" /> Remove
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="sr-only"
        tabIndex={-1}
        onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          const err = await validateImage(f, MAX_AVATAR_BYTES)
          if (err) return toast.error(err)
          onChange(f)
        }}
      />
    </div>
  )
}
