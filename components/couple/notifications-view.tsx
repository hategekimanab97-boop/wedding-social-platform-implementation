'use client'

import Link from 'next/link'
import { Bell } from 'lucide-react'
import { timeAgo } from '@/lib/format'
import { cn } from '@/lib/utils'
import { PageHeader } from '@/components/portal/app-shell'
import { UserAvatar } from '@/components/user-avatar'
import { Skeleton } from '@/components/ui/skeleton'
import { useNotifications } from './use-notifications'

export function NotificationsView() {
  const { data, isLoading } = useNotifications()
  const unread = data?.filter((n) => !n.is_read) ?? []
  const read = data?.filter((n) => n.is_read) ?? []

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col pb-10">
      <PageHeader title="Notifications" />
      <p className="px-4 text-sm text-muted-foreground md:px-8" aria-live="polite">
        {unread.length === 0
          ? 'You are all caught up.'
          : `${unread.length} unread conversation${unread.length === 1 ? '' : 's'}`}
      </p>
      {isLoading && (
        <div className="flex flex-col gap-3 p-4 md:px-8">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      )}
      {!isLoading && !data?.length && (
        <div className="m-8 flex flex-col items-center gap-3 rounded-2xl border border-dashed py-14 text-center">
          <Bell className="size-10 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm text-muted-foreground">New guest messages will appear here.</p>
        </div>
      )}
      {[
        { title: 'New', list: unread },
        { title: 'Earlier', list: read },
      ].map(
        (group) =>
          group.list.length > 0 && (
            <section key={group.title} className="mt-4" aria-label={group.title}>
              <h2 className="px-4 pb-1 text-sm font-semibold md:px-8">{group.title}</h2>
              <ul>
                {group.list.map((n) => (
                  <li key={n.id}>
                    <Link
                      href={
                        n.conversation?.guest_id
                          ? `/couple/guests/${n.conversation.guest_id}`
                          : `/couple/guests/conversation/${n.conversation_id}`
                      }
                      className={cn('flex items-center gap-3 px-4 py-3 hover:bg-muted/60 md:px-8', !n.is_read && 'bg-accent/40')}
                    >
                      <UserAvatar
                        name={n.conversation?.guest_id ? n.conversation?.guest?.full_name : 'Deleted account'}
                        path={n.conversation?.guest?.avatar_path}
                        className="size-12"
                      />
                      <div className="min-w-0 flex-1 text-sm">
                        <p>
                          <span className="font-semibold">
                            {n.conversation?.guest_id ? n.conversation?.guest?.full_name ?? 'A guest' : 'Deleted account'}
                          </span>{' '}
                          {n.is_read ? 'messaged you' : 'sent you new messages'}
                        </p>
                        <p className="truncate text-muted-foreground">{n.conversation?.last_message_preview}</p>
                      </div>
                      <span className="shrink-0 text-xs text-muted-foreground">{timeAgo(n.updated_at)}</span>
                      {!n.is_read && <span className="size-2.5 shrink-0 rounded-full bg-red-500" aria-label="Unread" />}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ),
      )}
    </div>
  )
}
