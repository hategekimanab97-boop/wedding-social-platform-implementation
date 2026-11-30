'use client'

import { useEffect, useRef, useState } from 'react'
import useSWR from 'swr'
import { AlertCircle, Loader2, Lock, RotateCw } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { newPath, uploadWithProgress } from '@/lib/media'
import { clockTime, dayLabel } from '@/lib/format'
import { CLOSED_MESSAGE, isSubmissionOpen, type Message, type Recipient } from '@/lib/types'
import { cn } from '@/lib/utils'
import { usePortal, useWedding } from '@/components/portal/portal-context'
import { useCouple, useMessages } from '@/components/chat/use-conversation'
import { MessageBubble } from '@/components/chat/message-bubble'
import { UserAvatar } from '@/components/user-avatar'
import { Composer, type Outgoing } from './composer'

interface Pending {
  clientId: string
  outgoing: Outgoing
  recipient: Recipient
  status: 'sending' | 'failed'
  progress: number | null
  uploadedPath?: string
  localUrl?: string
  createdAt: string
}

export function GuestMessagesView() {
  const { userId, weddingId } = usePortal()
  const { data: wedding } = useWedding()
  const { data: couple } = useCouple()
  const [recipient, setRecipient] = useState<Recipient>('BOTH')
  const [pending, setPending] = useState<Pending[]>([])
  const bottomRef = useRef<HTMLDivElement>(null)

  const { data: conversationId } = useSWR(['my-conversation', userId], async () => {
    const { data, error } = await createClient().rpc('get_or_create_conversation')
    if (error) throw error
    return data as string
  })
  const { data: messages, isLoading, mutate } = useMessages(conversationId)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' })
  }, [messages?.length, pending.length])

  const update = (clientId: string, patch: Partial<Pending>) =>
    setPending((list) => list.map((p) => (p.clientId === clientId ? { ...p, ...patch } : p)))

  async function deliver(p: Pending) {
    if (!conversationId) return
    const supabase = createClient()
    update(p.clientId, { status: 'sending', progress: null })
    try {
      let mediaPath = p.uploadedPath
      const o = p.outgoing
      if (o.kind !== 'text' && !mediaPath) {
        const blob = o.kind === 'image' ? o.file : o.blob
        const bucket = o.kind === 'image' ? 'private-message-media' : 'voice-notes'
        mediaPath = newPath(`${weddingId}/${userId}`, blob.type)
        update(p.clientId, { progress: 0 })
        await uploadWithProgress(bucket, mediaPath, blob, (pct) => update(p.clientId, { progress: pct }))
        update(p.clientId, { uploadedPath: mediaPath, progress: null })
      }
      const { error } = await supabase.from('messages').insert({
        conversation_id: conversationId,
        wedding_id: weddingId,
        sender_id: userId,
        recipient: p.recipient,
        kind: o.kind,
        body: o.kind === 'voice' ? null : o.body,
        media_path: mediaPath ?? null,
        duration_seconds: o.kind === 'voice' ? o.duration : null,
        client_id: p.clientId,
      })
      if (error && error.code !== '23505') throw error
      await mutate()
      setPending((list) => list.filter((x) => x.clientId !== p.clientId))
    } catch (e) {
      const msg = e instanceof Error ? e.message.toLowerCase() : ''
      if (msg.includes('row-level security') && !isSubmissionOpen(wedding)) toast.error(CLOSED_MESSAGE)
      else toast.error('Message not sent. Tap retry to try again.')
      update(p.clientId, { status: 'failed', progress: null })
    }
  }

  function send(o: Outgoing) {
    const p: Pending = {
      clientId: crypto.randomUUID(),
      outgoing: o,
      recipient,
      status: 'sending',
      progress: null,
      createdAt: new Date().toISOString(),
      localUrl: o.kind === 'image' ? URL.createObjectURL(o.file) : o.kind === 'voice' ? URL.createObjectURL(o.blob) : undefined,
    }
    setPending((list) => [...list, p])
    deliver(p)
  }

  const recipientName = (r: Recipient) =>
    r === 'BOTH' ? 'Both' : r === 'BRIDE' ? (couple?.bride?.full_name ?? 'Deborah') : (couple?.groom?.full_name ?? 'Captain Justin')

  function receipt(m: Message) {
    const reads = m.message_reads ?? []
    if (!reads.length) return 'Sent'
    const names = reads.map((r) => couple?.byId.get(r.user_id)?.full_name.split(' ').slice(-1)[0]).filter(Boolean)
    if (m.recipient === 'BOTH') return reads.length >= 2 ? 'Seen by both' : `Seen by ${names.join(', ')}`
    return 'Seen'
  }

  const options: { value: Recipient; label: string }[] = [
    { value: 'BRIDE', label: couple?.bride?.full_name ?? 'Deborah' },
    { value: 'GROOM', label: couple?.groom?.full_name ?? 'Captain Justin' },
    { value: 'BOTH', label: 'Both' },
  ]

  let lastDay = ''

  return (
    <div className="mx-auto flex h-[calc(100dvh-7.5rem)] w-full max-w-3xl flex-col md:h-dvh">
      <header className="flex items-center gap-3 border-b px-4 py-3">
        <div className="flex -space-x-3">
          <UserAvatar name={couple?.bride?.full_name} path={couple?.bride?.avatar_path} className="size-10 border-2 border-background" />
          <UserAvatar name={couple?.groom?.full_name} path={couple?.groom?.avatar_path} className="size-10 border-2 border-background" />
        </div>
        <div className="min-w-0">
          <h1 className="truncate font-semibold">Deborah &amp; Captain Justin</h1>
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            <Lock className="size-3" aria-hidden="true" /> Private — only the couple can see your messages
          </p>
        </div>
      </header>

      <div className="flex flex-1 flex-col gap-2 overflow-y-auto px-4 py-4" aria-live="polite">
        {isLoading && <Loader2 className="mx-auto mt-10 animate-spin text-muted-foreground" aria-label="Loading messages" />}
        {!isLoading && !messages?.length && !pending.length && (
          <div className="m-auto flex max-w-xs flex-col items-center gap-2 text-center">
            <p className="font-serif text-2xl font-semibold">Send your wishes</p>
            <p className="text-sm text-muted-foreground">
              Share a message, photo or voice note with Deborah, Justin or both.
            </p>
          </div>
        )}
        {messages?.map((m) => {
          const day = dayLabel(m.created_at)
          const showDay = day !== lastDay
          lastDay = day
          return (
            <div key={m.id} className="flex flex-col gap-2">
              {showDay && <p className="my-2 text-center text-xs font-medium text-muted-foreground">{day}</p>}
              <MessageBubble
                message={m}
                mine={m.sender_id === userId}
                footer={
                  <span className="px-2 text-[11px] text-muted-foreground">
                    To {recipientName(m.recipient)} · {clockTime(m.created_at)} · {receipt(m)}
                  </span>
                }
              />
            </div>
          )
        })}
        {pending.map((p) => (
          <MessageBubble
            key={p.clientId}
            mine
            message={{
              kind: p.outgoing.kind,
              body: p.outgoing.kind === 'voice' ? null : p.outgoing.body,
              media_path: null,
              duration_seconds: p.outgoing.kind === 'voice' ? p.outgoing.duration : null,
              localUrl: p.localUrl,
            }}
            footer={
              p.status === 'failed' ? (
                <button
                  type="button"
                  onClick={() => deliver(p)}
                  className="flex items-center gap-1 px-2 text-[11px] font-medium text-destructive"
                >
                  <AlertCircle className="size-3" aria-hidden="true" /> Not sent · <RotateCw className="size-3" aria-hidden="true" /> Retry
                </button>
              ) : (
                <span className="px-2 text-[11px] text-muted-foreground">
                  {p.progress !== null ? `Uploading ${p.progress}%` : 'Sending…'}
                </span>
              )
            }
          />
        ))}
        <div ref={bottomRef} />
      </div>

      <div className="flex flex-col gap-2 border-t bg-background px-3 py-3">
        <div role="radiogroup" aria-label="Send to" className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">To</span>
          {options.map((o) => (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={recipient === o.value}
              onClick={() => setRecipient(o.value)}
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                recipient === o.value ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted',
              )}
            >
              {o.label}
            </button>
          ))}
        </div>
        <Composer onSend={send} disabled={!conversationId} />
      </div>
    </div>
  )
}
