'use client'

import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { createClient } from '@/lib/supabase/client'

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024
export const MAX_GALLERY_BYTES = 15 * 1024 * 1024
export const MAX_AVATAR_BYTES = 5 * 1024 * 1024
export const MAX_VOICE_SECONDS = 300
const MAX_DIMENSION = 10000

export type Bucket = 'profile-images' | 'guest-stories' | 'private-message-media' | 'voice-notes' | 'wedding-gallery'

export async function validateImage(file: File, maxBytes = MAX_IMAGE_BYTES): Promise<string | null> {
  if (!IMAGE_TYPES.includes(file.type)) return 'Please choose a JPG, PNG, WebP or GIF image.'
  if (file.size > maxBytes) return `Images must be under ${Math.round(maxBytes / 1024 / 1024)} MB.`
  try {
    const bitmap = await createImageBitmap(file)
    const ok = bitmap.width > 0 && bitmap.height > 0 && bitmap.width <= MAX_DIMENSION && bitmap.height <= MAX_DIMENSION
    bitmap.close()
    if (!ok) return 'This image dimensions are not supported.'
  } catch {
    return 'This file could not be read as an image.'
  }
  return null
}

export function extensionFor(mime: string) {
  const base = mime.split(';')[0]
  const map: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'audio/webm': 'webm',
    'audio/ogg': 'ogg',
    'audio/mp4': 'm4a',
    'audio/mpeg': 'mp3',
    'audio/wav': 'wav',
    'audio/aac': 'aac',
  }
  return map[base] ?? 'bin'
}

export function newPath(prefix: string, mime: string) {
  return `${prefix}/${crypto.randomUUID()}.${extensionFor(mime)}`
}

/** Uploads through the Storage REST API so we can report progress. RLS applies via the user token. */
export async function uploadWithProgress(
  bucket: Bucket,
  path: string,
  file: Blob,
  onProgress?: (pct: number) => void,
): Promise<void> {
  const supabase = createClient()
  const {
    data: { session },
  } = await supabase.auth.getSession()
  if (!session) throw new Error('Your session has expired. Please sign in again.')

  const contentType = file.type.split(';')[0] || 'application/octet-stream'
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/${bucket}/${path}`)
    xhr.setRequestHeader('Authorization', `Bearer ${session.access_token}`)
    xhr.setRequestHeader('apikey', process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)
    xhr.setRequestHeader('Content-Type', contentType)
    xhr.setRequestHeader('x-upsert', 'false')
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100))
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve()
      else {
        let message = 'Upload failed.'
        try {
          message = JSON.parse(xhr.responseText).message ?? message
        } catch {}
        reject(new UploadError(message, xhr.status))
      }
    }
    xhr.onerror = () => reject(new UploadError('Network error during upload.', 0))
    xhr.send(file)
  })

  await supabase
    .from('media_uploads')
    .insert({ owner_id: session.user.id, bucket, path, mime_type: contentType, size_bytes: file.size })
}

export class UploadError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message)
  }
}

export function useSignedUrl(bucket: Bucket, path: string | null | undefined, expiresAt?: string) {
  const [expired, setExpired] = useState(false)
  const expiresAtMs = expiresAt ? Date.parse(expiresAt) : null

  useEffect(() => {
    if (!expiresAt) {
      setExpired(false)
      return
    }

    const remaining = Date.parse(expiresAt) - Date.now()
    if (!Number.isFinite(remaining) || remaining <= 0) {
      setExpired(true)
      return
    }

    setExpired(false)
    const timer = setTimeout(() => setExpired(true), remaining)
    return () => clearTimeout(timer)
  }, [expiresAt])

  const canSign =
    Boolean(path) &&
    !expired &&
    (expiresAtMs === null || (Number.isFinite(expiresAtMs) && expiresAtMs > Date.now()))

  const { data } = useSWR(
    canSign && path ? ['signed', bucket, path, expiresAt] : null,
    async () => {
      const expiresIn = expiresAtMs === null
        ? 60 * 60
        : Math.min(60 * 60, Math.floor((expiresAtMs - Date.now()) / 1000))
      if (expiresIn < 1) return null
      const { data, error } = await createClient().storage.from(bucket).createSignedUrl(path!, expiresIn)
      if (error) throw error
      return data.signedUrl
    },
    {
      revalidateOnFocus: Boolean(expiresAt),
      refreshInterval: expiresAt ? 50 * 60 * 1000 : 0,
      dedupingInterval: expiresAt ? 60 * 1000 : 50 * 60 * 1000,
    },
  )
  return canSign ? data ?? undefined : undefined
}
