'use client'

import { createClient } from '@/lib/supabase/client'
import { newPath, uploadWithProgress } from '@/lib/media'

async function readSignupAvatarResponse(response: Response) {
  let result: unknown
  try {
    result = await response.json()
  } catch {
    throw new Error('The profile image upload service returned an invalid response.')
  }

  if (!response.ok) {
    const message =
      typeof result === 'object' &&
      result !== null &&
      'error' in result &&
      typeof result.error === 'string'
        ? result.error
        : 'Could not save the profile image.'
    throw new Error(message)
  }
  return result
}

export async function uploadSignupAvatar(userId: string, file: File, signupToken: string) {
  const prepareResponse = await fetch('/api/auth/signup-avatar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId, token: signupToken, mimeType: file.type }),
  })
  const prepared = await readSignupAvatarResponse(prepareResponse)
  if (
    typeof prepared !== 'object' ||
    prepared === null ||
    !('path' in prepared) ||
    typeof prepared.path !== 'string' ||
    !('uploadToken' in prepared) ||
    typeof prepared.uploadToken !== 'string'
  ) {
    throw new Error('The profile image upload could not be prepared.')
  }

  const { error } = await createClient()
    .storage.from('profile-images')
    .uploadToSignedUrl(prepared.path, prepared.uploadToken, file, {
      contentType: file.type,
      upsert: true,
    })
  if (error) throw error

  const completeResponse = await fetch('/api/auth/signup-avatar', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId,
      token: signupToken,
      path: prepared.path,
      mimeType: file.type,
      sizeBytes: file.size,
    }),
  })
  const completed = await readSignupAvatarResponse(completeResponse)
  if (typeof completed !== 'object' || completed === null || !('attached' in completed) || completed.attached !== true) {
    throw new Error('The uploaded image could not be attached to your profile.')
  }
}

export async function uploadAvatar(userId: string, file: File, previousPath: string | null) {
  const supabase = createClient()
  const path = newPath(userId, file.type)
  await uploadWithProgress('profile-images', path, file)
  const { error } = await supabase.from('profiles').update({ avatar_path: path }).eq('id', userId)
  if (error) throw error
  if (previousPath) await supabase.storage.from('profile-images').remove([previousPath])
  return path
}

export async function removeAvatar(userId: string, previousPath: string | null) {
  const supabase = createClient()
  const { error } = await supabase.from('profiles').update({ avatar_path: null }).eq('id', userId)
  if (error) throw error
  if (previousPath) await supabase.storage.from('profile-images').remove([previousPath])
}
