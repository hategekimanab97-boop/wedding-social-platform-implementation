'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { MAX_VOICE_SECONDS } from '@/lib/media'

export type RecorderState = 'idle' | 'recording' | 'recorded'

function pickMime() {
  const options = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg']
  return options.find((t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)) ?? ''
}

export function useVoiceRecorder() {
  const [state, setState] = useState<RecorderState>('idle')
  const [seconds, setSeconds] = useState(0)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const startRef = useRef(0)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const cleanupStream = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    if (timerRef.current) clearInterval(timerRef.current)
  }

  const stop = useCallback(() => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop()
  }, [])

  const start = useCallback(async () => {
    setError(null)
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Voice recording is not supported on this browser.')
      return false
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      const mimeType = pickMime()
      const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
      const chunks: BlobPart[] = []
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
      rec.onstop = () => {
        const b = new Blob(chunks, { type: (rec.mimeType || mimeType || 'audio/webm').split(';')[0] })
        setSeconds(Math.max(1, Math.round((Date.now() - startRef.current) / 100) / 10))
        setBlob(b)
        setUrl(URL.createObjectURL(b))
        setState('recorded')
        cleanupStream()
      }
      recorderRef.current = rec
      startRef.current = Date.now()
      setSeconds(0)
      rec.start()
      setState('recording')
      timerRef.current = setInterval(() => {
        const s = (Date.now() - startRef.current) / 1000
        setSeconds(s)
        if (s >= MAX_VOICE_SECONDS) rec.stop()
      }, 200)
      return true
    } catch {
      setError('Microphone permission was denied. Allow microphone access to record.')
      cleanupStream()
      return false
    }
  }, [])

  const reset = useCallback(() => {
    if (recorderRef.current?.state === 'recording') {
      recorderRef.current.onstop = null
      recorderRef.current.stop()
    }
    cleanupStream()
    if (url) URL.revokeObjectURL(url)
    setBlob(null)
    setUrl(null)
    setSeconds(0)
    setState('idle')
  }, [url])

  useEffect(() => () => cleanupStream(), [])

  return { state, seconds, blob, url, error, start, stop, reset }
}
