'use client'

import { createClient } from '@/lib/supabase/client'
import { newPath, uploadWithProgress } from '@/lib/media'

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
