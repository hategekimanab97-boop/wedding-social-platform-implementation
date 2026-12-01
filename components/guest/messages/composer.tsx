'use client'

import { useEffect, useRef, useState } from 'react'
import { ImageIcon, Loader2, Mic, Pause, Play, Send, Square, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { validateImage } from '@/lib/media'
import { durationLabel } from '@/lib/format'
import { useSubmissionGuard } from '@/components/portal/portal-context'
import { useVoiceRecorder } from '@/components/chat/use-voice-recorder'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'

export type Outgoing =
  | { kind: 'text'; body: string }
  | { kind: 'image'; body: string | null; file: File }
  | { kind: 'voice'; blob: Blob; duration: number }

export function Composer({ onSend, disabled }: { onSend: (o: Outgoing) => void; disabled?: boolean }) {
  const guard = useSubmissionGuard()
  const [text, setText] = useState('')
  const [image, setImage] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const rec = useVoiceRecorder()
  const audioRef = useRef<HTMLAudioElement>(null)
  const [replaying, setReplaying] = useState(false)
  const [previewError, setPreviewError] = useState(false)
  const [noiseReduction, setNoiseReduction] = useState(false)
  const [noiseReductionSupported, setNoiseReductionSupported] = useState(false)

  useEffect(() => {
    if (!image) return setPreview(null)
    const url = URL.createObjectURL(image)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [image])

  useEffect(() => {
    if (rec.error) toast.error(rec.error)
  }, [rec.error])

  useEffect(() => {
    setReplaying(false)
    setPreviewError(false)
  }, [rec.url])

  useEffect(() => {
    setNoiseReductionSupported(
      navigator.mediaDevices?.getSupportedConstraints().noiseSuppression === true,
    )
  }, [])

  async function submit() {
    if (!(await guard())) return
    const body = text.trim()
    if (image) onSend({ kind: 'image', body: body || null, file: image })
    else if (body) onSend({ kind: 'text', body })
    else return
    setText('')
    setImage(null)
  }

  async function sendVoice() {
    if (!rec.blob) return
    if (!(await guard())) return rec.reset()
    onSend({ kind: 'voice', blob: rec.blob, duration: Math.round(rec.seconds * 10) / 10 })
    rec.reset()
  }

  async function togglePreview() {
    const audio = audioRef.current
    if (!audio) return
    if (replaying) {
      audio.pause()
      return
    }

    setPreviewError(false)
    try {
      await audio.play()
    } catch {
      setReplaying(false)
      setPreviewError(true)
    }
  }

  if (rec.state !== 'idle') {
    return (
      <div className="flex items-center gap-2 rounded-full border bg-card px-2 py-1.5">
        <Button variant="ghost" size="icon-lg" onClick={rec.reset} aria-label="Cancel recording" className="text-destructive">
          <Trash2 aria-hidden="true" />
        </Button>
        <div className="flex flex-1 items-center gap-2 text-sm" aria-live="polite">
          {rec.state === 'recording' ? (
            <>
              <span className="size-2.5 animate-pulse rounded-full bg-red-500" aria-hidden="true" />
              <span className="tabular-nums">Recording {durationLabel(rec.seconds)}</span>
            </>
          ) : rec.state === 'processing' ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              <span>Preparing voice note…</span>
            </>
          ) : (
            <>
              <Button
                variant="ghost"
                size="icon"
                aria-label={replaying ? 'Pause replay' : 'Replay recording'}
                onClick={togglePreview}
              >
                {replaying ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
              </Button>
              <span className="tabular-nums text-muted-foreground">Voice note · {durationLabel(rec.seconds)}</span>
              {rec.url && (
                <audio
                  ref={audioRef}
                  src={rec.url}
                  onPlay={() => setReplaying(true)}
                  onPause={() => setReplaying(false)}
                  onEnded={() => setReplaying(false)}
                  onError={() => {
                    setReplaying(false)
                    setPreviewError(true)
                  }}
                />
              )}
              {previewError && <span className="text-xs text-destructive" role="status">This recording could not be played.</span>}
            </>
          )}
        </div>
        {rec.state === 'recording' ? (
          <Button size="icon-lg" variant="secondary" onClick={rec.stop} aria-label="Stop recording">
            <Square className="fill-current" aria-hidden="true" />
          </Button>
        ) : rec.state === 'recorded' ? (
          <Button size="icon-lg" className="rounded-full" onClick={sendVoice} aria-label="Send voice note" disabled={disabled}>
            <Send aria-hidden="true" />
          </Button>
        ) : null}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-2">
      {preview && (
        <div className="relative w-fit">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="Selected attachment preview" className="h-28 rounded-xl border object-cover" />
          <button
            type="button"
            onClick={() => setImage(null)}
            className="absolute -right-2 -top-2 flex size-6 items-center justify-center rounded-full bg-foreground text-background"
            aria-label="Remove image"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
      <form
        className="flex items-center gap-1 rounded-full border bg-card py-1 pl-2 pr-1"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <Button
          type="button"
          variant="ghost"
          size="icon-lg"
          className="rounded-full"
          aria-label="Attach image"
          onClick={async () => (await guard()) && fileRef.current?.click()}
        >
          <ImageIcon aria-hidden="true" />
        </Button>
        <label htmlFor="message-input" className="sr-only">
          Message
        </label>
        <input
          id="message-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.nativeEvent.isComposing || e.keyCode === 229)) e.preventDefault()
          }}
          maxLength={2000}
          placeholder={image ? 'Add a caption…' : 'Message…'}
          className="min-w-0 flex-1 bg-transparent px-2 py-2 text-[15px] outline-none placeholder:text-muted-foreground"
          autoComplete="off"
        />
        {text.trim() || image ? (
          <Button type="submit" size="icon-lg" className="rounded-full" aria-label="Send message" disabled={disabled}>
            <Send aria-hidden="true" />
          </Button>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="icon-lg"
            className="rounded-full"
            aria-label="Record voice note"
            onClick={async () => (await guard()) && rec.start(noiseReduction)}
          >
            <Mic aria-hidden="true" />
          </Button>
        )}
      </form>
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          const err = await validateImage(f)
          if (err) return toast.error(err)
          setImage(f)
        }}
      />
      <label className="flex items-center justify-between gap-3 px-2 text-xs text-muted-foreground">
        <span>
          Reduce background noise
          {!noiseReductionSupported && <span className="ml-1">(not supported by this browser)</span>}
        </span>
        <Switch
          checked={noiseReduction}
          disabled={!noiseReductionSupported}
          onCheckedChange={setNoiseReduction}
          aria-label="Reduce background noise in voice notes"
        />
      </label>
    </div>
  )
}
