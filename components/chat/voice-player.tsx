'use client'

import { useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { durationLabel } from '@/lib/format'
import { cn } from '@/lib/utils'

export function VoicePlayer({ src, duration, inverted }: { src: string | undefined; duration: number; inverted?: boolean }) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [current, setCurrent] = useState(0)
  const [playbackError, setPlaybackError] = useState(false)

  useEffect(() => {
    const a = audioRef.current
    if (!a) return
    const onTime = () => setCurrent(a.currentTime)
    const onPause = () => setPlaying(false)
    const onPlay = () => setPlaying(true)
    const onEnd = () => {
      setPlaying(false)
      setCurrent(0)
    }
    const onError = () => {
      setPlaying(false)
      setPlaybackError(true)
    }
    a.addEventListener('timeupdate', onTime)
    a.addEventListener('ended', onEnd)
    a.addEventListener('pause', onPause)
    a.addEventListener('play', onPlay)
    a.addEventListener('error', onError)
    return () => {
      a.removeEventListener('timeupdate', onTime)
      a.removeEventListener('ended', onEnd)
      a.removeEventListener('pause', onPause)
      a.removeEventListener('play', onPlay)
      a.removeEventListener('error', onError)
    }
  }, [src])

  useEffect(() => {
    setPlaybackError(false)
    setCurrent(0)
    setPlaying(false)
  }, [src])

  async function togglePlayback() {
    const audio = audioRef.current
    if (!audio) return
    if (playing) {
      audio.pause()
      return
    }

    setPlaybackError(false)
    try {
      await audio.play()
    } catch {
      setPlaying(false)
      setPlaybackError(true)
    }
  }

  const pct = duration ? Math.min(100, (current / duration) * 100) : 0

  return (
    <div className="flex min-w-48 flex-col gap-1">
      <div className="flex items-center gap-3">
        <button
          type="button"
          disabled={!src}
          onClick={togglePlayback}
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-full',
            inverted ? 'bg-primary-foreground text-primary' : 'bg-primary text-primary-foreground',
          )}
          aria-label={playing ? 'Pause voice note' : 'Play voice note'}
        >
          {playing ? <Pause className="size-4" aria-hidden="true" /> : <Play className="ml-0.5 size-4" aria-hidden="true" />}
        </button>
        <div className="flex flex-1 flex-col gap-1">
          <div className={cn('h-1 overflow-hidden rounded-full', inverted ? 'bg-primary-foreground/30' : 'bg-foreground/15')}>
            <div
              className={cn('h-full transition-[width]', inverted ? 'bg-primary-foreground' : 'bg-primary')}
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="text-xs tabular-nums opacity-80">
            {playing || current > 0 ? durationLabel(current) : durationLabel(duration)}
          </span>
        </div>
      </div>
      {src && <audio ref={audioRef} src={src} preload="metadata" />}
      {playbackError && <span className="text-xs text-destructive" role="status">This voice note could not be played.</span>}
    </div>
  )
}
