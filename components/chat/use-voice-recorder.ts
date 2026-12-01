'use client'

import { useEffect, useRef, useState } from 'react'
import { encodeWav } from '@/lib/audio/encode-wav'
import { MAX_VOICE_SECONDS } from '@/lib/media'

export type RecorderState = 'idle' | 'recording' | 'processing' | 'recorded'

const OUTPUT_SAMPLE_RATE = 16000

export function useVoiceRecorder() {
  const [state, setState] = useState<RecorderState>('idle')
  const [seconds, setSeconds] = useState(0)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const stateRef = useRef<RecorderState>('idle')
  const startingRef = useRef(false)
  const generationRef = useRef(0)
  const chunksRef = useRef<Float32Array[]>([])
  const streamRef = useRef<MediaStream | null>(null)
  const contextRef = useRef<AudioContext | null>(null)
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null)
  const workletRef = useRef<AudioWorkletNode | null>(null)
  const processorRef = useRef<ScriptProcessorNode | null>(null)
  const gainRef = useRef<GainNode | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const sampleRateRef = useRef(OUTPUT_SAMPLE_RATE)
  const startTimeRef = useRef(0)
  const finishRef = useRef<() => void>(() => {})

  function setRecorderState(next: RecorderState) {
    stateRef.current = next
    setState(next)
  }

  function cleanupCapture() {
    if (timerRef.current) clearInterval(timerRef.current)
    timerRef.current = null
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    sourceRef.current?.disconnect()
    sourceRef.current = null
    workletRef.current?.port.close()
    workletRef.current?.disconnect()
    workletRef.current = null
    if (processorRef.current) {
      processorRef.current.onaudioprocess = null
      processorRef.current.disconnect()
      processorRef.current = null
    }
    gainRef.current?.disconnect()
    gainRef.current = null
    const context = contextRef.current
    contextRef.current = null
    if (context && context.state !== 'closed') {
      void context.close().catch((closeError: unknown) => {
        console.error('Could not close the voice recording audio context:', closeError)
      })
    }
  }

  function finishRecording(generation: number) {
    if (generation !== generationRef.current || stateRef.current !== 'processing') return
    const duration = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 100) / 10)
    try {
      const normalized = encodeWav(chunksRef.current, sampleRateRef.current, MAX_VOICE_SECONDS)
      const nextUrl = URL.createObjectURL(normalized)
      if (url) URL.revokeObjectURL(url)
      setBlob(normalized)
      setUrl(nextUrl)
      setSeconds(Math.min(duration, MAX_VOICE_SECONDS))
      setRecorderState('recorded')
      setError(null)
    } catch (recordingError) {
      setBlob(null)
      setUrl(null)
      setRecorderState('idle')
      setError(recordingError instanceof Error ? recordingError.message : 'Could not prepare the voice note. Please record it again.')
    } finally {
      chunksRef.current = []
      cleanupCapture()
    }
  }

  async function start(noiseReduction = false) {
    if (startingRef.current || stateRef.current !== 'idle') return false
    setError(null)
    if (!navigator.mediaDevices?.getUserMedia || typeof AudioContext === 'undefined') {
      setError('Voice recording is not supported on this browser.')
      return false
    }

    startingRef.current = true
    const generation = generationRef.current + 1
    generationRef.current = generation
    chunksRef.current = []
    try {
      const supportedConstraints = navigator.mediaDevices.getSupportedConstraints()
      const audioConstraints: MediaTrackConstraints = {}
      if (noiseReduction && supportedConstraints.noiseSuppression) {
        audioConstraints.noiseSuppression = { ideal: true }
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: Object.keys(audioConstraints).length > 0 ? audioConstraints : true,
      })
      if (generation !== generationRef.current) {
        stream.getTracks().forEach((track) => track.stop())
        return false
      }

      const context = new AudioContext()
      contextRef.current = context
      streamRef.current = stream
      sourceRef.current = context.createMediaStreamSource(stream)
      const silentGain = context.createGain()
      silentGain.gain.value = 0
      gainRef.current = silentGain

      if (context.audioWorklet) {
        await context.audioWorklet.addModule('/pcm-recorder-worklet.js')
        if (generation !== generationRef.current) {
          cleanupCapture()
          return false
        }
        const node = new AudioWorkletNode(context, 'pcm-recorder', {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          outputChannelCount: [1],
          processorOptions: { targetSampleRate: OUTPUT_SAMPLE_RATE },
        })
        workletRef.current = node
        node.port.onmessage = (event) => {
          if (generation !== generationRef.current) return
          const data = event.data as { type: string; value?: number | ArrayBuffer }
          if (data.type === 'sample-rate' && typeof data.value === 'number') {
            sampleRateRef.current = data.value
          } else if (data.type === 'samples' && data.value instanceof ArrayBuffer) {
            chunksRef.current.push(new Float32Array(data.value))
          } else if (data.type === 'stopped') {
            finishRef.current()
          }
        }
        sourceRef.current.connect(node)
        node.connect(silentGain)
      } else if (context.createScriptProcessor) {
        sampleRateRef.current = context.sampleRate
        const processor = context.createScriptProcessor(4096, 1, 1)
        processor.onaudioprocess = (event) => {
          chunksRef.current.push(new Float32Array(event.inputBuffer.getChannelData(0)))
          event.outputBuffer.getChannelData(0).fill(0)
        }
        processorRef.current = processor
        sourceRef.current.connect(processor)
        processor.connect(silentGain)
      } else {
        throw new Error('Voice recording is not supported on this browser.')
      }

      silentGain.connect(context.destination)
      await context.resume()
      if (generation !== generationRef.current) {
        cleanupCapture()
        return false
      }
      startTimeRef.current = Date.now()
      setSeconds(0)
      setRecorderState('recording')
      finishRef.current = () => finishRecording(generation)
      timerRef.current = setInterval(() => {
        const elapsed = (Date.now() - startTimeRef.current) / 1000
        setSeconds(Math.min(elapsed, MAX_VOICE_SECONDS))
        if (elapsed >= MAX_VOICE_SECONDS) stop()
      }, 200)
      return true
    } catch (captureError) {
      cleanupCapture()
      setRecorderState('idle')
      if (captureError instanceof DOMException && captureError.name === 'NotAllowedError') {
        setError('Microphone access was denied. Allow microphone access to record.')
      } else {
        setError(captureError instanceof Error ? captureError.message : 'Could not start voice recording.')
      }
      return false
    } finally {
      startingRef.current = false
    }
  }

  function stop() {
    if (stateRef.current !== 'recording') return
    setRecorderState('processing')
    if (timerRef.current) clearInterval(timerRef.current)
    timerRef.current = null
    if (workletRef.current) {
      workletRef.current.port.postMessage({ type: 'stop' })
    } else {
      finishRef.current()
    }
  }

  function reset() {
    generationRef.current += 1
    cleanupCapture()
    chunksRef.current = []
    if (url) URL.revokeObjectURL(url)
    setBlob(null)
    setUrl(null)
    setSeconds(0)
    setError(null)
    setRecorderState('idle')
  }

  useEffect(
    () => () => {
      generationRef.current += 1
      cleanupCapture()
    },
    [],
  )

  return { state, seconds, blob, url, error, start, stop, reset }
}
