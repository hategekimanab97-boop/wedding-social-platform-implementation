'use client'

import { createClient } from '@/lib/supabase/client'
import { useAlbums } from '@/components/gallery/use-gallery'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export async function createAlbum(weddingId: string, userId: string, name: string, description?: string) {
  const { data, error } = await createClient()
    .from('gallery_albums')
    .insert({ wedding_id: weddingId, name: name.trim(), description: description?.trim() || null, created_by: userId })
    .select('id')
    .single()
  if (error) throw error
  return data.id as string
}

export function AlbumPicker({
  value,
  onChange,
  newName,
  onNewName,
  allowNew,
}: {
  value: string
  onChange: (v: string) => void
  newName?: string
  onNewName?: (v: string) => void
  allowNew?: boolean
}) {
  const { data: albums } = useAlbums()
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor="album">Album</Label>
      <select
        id="album"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring dark:bg-input/30"
      >
        <option value="none">No album</option>
        {albums?.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
        {allowNew && <option value="new">+ Create new album</option>}
      </select>
      {value === 'new' && onNewName && (
        <Input
          aria-label="New album name"
          placeholder="New album name"
          maxLength={60}
          value={newName}
          onChange={(e) => onNewName(e.target.value)}
          autoFocus
        />
      )}
    </div>
  )
}
