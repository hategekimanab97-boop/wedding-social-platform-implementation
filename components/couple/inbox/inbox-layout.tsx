'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useParams } from 'next/navigation'
import { MoreHorizontal, Search, UserMinus } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { timeAgo } from '@/lib/format'
import { cn } from '@/lib/utils'
import { usePortal } from '@/components/portal/portal-context'
import { UserAvatar } from '@/components/user-avatar'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { useInbox, type InboxRow } from './use-inbox'

export function InboxLayout({ children }: { children: React.ReactNode }) {
  const params = useParams<{ guestId?: string; conversationId?: string }>()
  const activeId = params.guestId ?? params.conversationId
  const { data: rows, isLoading, mutate } = useInbox()
  const [query, setQuery] = useState('')
  const filtered = (rows ?? []).filter((r) => r.name.toLowerCase().includes(query.trim().toLowerCase()))

  return (
    <div className="flex h-[calc(100dvh-7.5rem-env(safe-area-inset-bottom))] lg:h-dvh">
      <section
        aria-label="Guest conversations"
        className={cn('flex w-full flex-col border-r lg:w-80 xl:w-96', activeId && 'hidden lg:flex')}
      >
        <div className="flex flex-col gap-3 px-4 pb-3 pt-5">
          <h1 className="font-serif text-3xl font-semibold">Guests</h1>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <label htmlFor="guest-search" className="sr-only">
              Search guests
            </label>
            <input
              id="guest-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search guests"
              className="h-10 w-full rounded-xl bg-muted pl-9 pr-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
        </div>
        <ul className="flex-1 overflow-y-auto pb-4">
          {isLoading &&
            Array.from({ length: 6 }).map((_, i) => (
              <li key={i} className="flex items-center gap-3 px-4 py-3">
                <Skeleton className="size-14 rounded-full" />
                <div className="flex flex-1 flex-col gap-2">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-48" />
                </div>
              </li>
            ))}
          {!isLoading && filtered.length === 0 && (
            <li className="px-4 py-10 text-center text-sm text-muted-foreground">
              {query ? 'No guests match your search.' : 'No guests have joined yet.'}
            </li>
          )}
          {filtered.map((r) => (
            <InboxItem
              key={r.guestId ?? r.conversationId}
              row={r}
              active={r.guestId ? r.guestId === activeId : r.conversationId === activeId}
              onRemoved={() => mutate()}
            />
          ))}
        </ul>
      </section>
      <div className={cn('min-w-0 flex-1', !activeId && 'hidden lg:flex')}>{children}</div>
    </div>
  )
}

function InboxItem({ row, active, onRemoved }: { row: InboxRow; active: boolean; onRemoved: () => void }) {
  const { userId, weddingId } = usePortal()
  const status = !row.conversationId || !row.lastMessageAt ? 'No messages yet' : row.unread ? 'New message' : row.preview

  async function remove() {
    const supabase = createClient()
    const { error } = await supabase
      .from('wedding_guests')
      .update({ hidden_from_inbox: true, hidden_at: new Date().toISOString(), hidden_by: userId })
      .eq('wedding_id', weddingId)
      .eq('guest_id', row.guestId)
    if (error) return toast.error('Could not remove this guest.')
    await supabase.rpc('log_audit', { w: weddingId, act: 'guest_removed_from_inbox', det: { guest_id: row.guestId } })
    toast.success(`${row.name} removed from your inbox. Their account and history are kept.`)
    onRemoved()
  }

  return (
    <li className={cn('group relative flex items-center hover:bg-muted/60', active && 'bg-muted')}>
      <Link
        href={row.guestId ? `/couple/guests/${row.guestId}` : `/couple/guests/conversation/${row.conversationId}`}
        className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3"
      >
        <UserAvatar name={row.name} path={row.avatarPath} className="size-14" />
        <div className="min-w-0 flex-1">
          <p className={cn('truncate', row.unread ? 'font-semibold' : 'font-medium')}>{row.name}</p>
          <p className={cn('flex gap-1 text-sm', row.unread ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
            <span className="truncate">{status}</span>
            {row.lastMessageAt && <span className="shrink-0">· {timeAgo(row.lastMessageAt)}</span>}
          </p>
        </div>
        {row.unread && <span className="size-2.5 shrink-0 rounded-full bg-red-500" aria-label="Unread" />}
      </Link>
      {row.guestId && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button variant="ghost" size="icon" className="mr-2 shrink-0" aria-label={`Options for ${row.name}`}>
                <MoreHorizontal aria-hidden="true" />
              </Button>
            }
          />
          <DropdownMenuContent align="end">
            <DropdownMenuItem variant="destructive" onClick={remove}>
              <UserMinus aria-hidden="true" /> Remove from inbox
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </li>
  )
}
