import type { Metadata } from 'next'
import { MessageCircle } from 'lucide-react'

export const metadata: Metadata = { title: 'Guests' }

export default function GuestsPage() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
      <span className="flex size-20 items-center justify-center rounded-full border-2 border-foreground">
        <MessageCircle className="size-9" aria-hidden="true" />
      </span>
      <h2 className="text-xl font-semibold">Your guest messages</h2>
      <p className="max-w-xs text-sm text-muted-foreground">
        Select a guest to read their private messages, photos and voice notes.
      </p>
    </div>
  )
}
