'use client'

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { useSignedUrl } from '@/lib/media'
import { cn } from '@/lib/utils'

export function initials(name: string | null | undefined) {
  return (
    (name ?? '?')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join('') || '?'
  )
}

export function UserAvatar({
  name,
  path,
  className,
}: {
  name: string | null | undefined
  path: string | null | undefined
  className?: string
}) {
  const url = useSignedUrl('profile-images', path)
  return (
    <Avatar className={cn('size-10', className)}>
      {url && <AvatarImage src={url} alt={name ?? 'Profile picture'} className="object-cover" />}
      <AvatarFallback className="bg-accent font-medium text-accent-foreground">{initials(name)}</AvatarFallback>
    </Avatar>
  )
}
