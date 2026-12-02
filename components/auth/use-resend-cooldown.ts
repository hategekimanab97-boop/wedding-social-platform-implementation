'use client'

import { useEffect, useRef, useState } from 'react'

const RESEND_COOLDOWN_MS = 60_000

export function useResendCooldown(storageKey: string) {
  const cooldownEndsAt = useRef<number | null>(null)
  const [secondsRemaining, setSecondsRemaining] = useState(0)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    cooldownEndsAt.current = null
    setSecondsRemaining(0)
    setReady(false)
    try {
      const savedDeadline = Number(window.localStorage.getItem(storageKey))
      if (Number.isFinite(savedDeadline) && savedDeadline > Date.now()) {
        cooldownEndsAt.current = savedDeadline
        setSecondsRemaining(Math.ceil((savedDeadline - Date.now()) / 1000))
      } else {
        window.localStorage.removeItem(storageKey)
      }
    } catch (error) {
      console.warn('Could not restore the email resend cooldown from browser storage.', error)
    }
    setReady(true)

    function syncCooldown(event: StorageEvent) {
      if (event.key !== storageKey) return
      const savedDeadline = Number(event.newValue)
      if (Number.isFinite(savedDeadline) && savedDeadline > Date.now()) {
        cooldownEndsAt.current = savedDeadline
        setSecondsRemaining(Math.ceil((savedDeadline - Date.now()) / 1000))
      } else {
        cooldownEndsAt.current = null
        setSecondsRemaining(0)
      }
    }

    window.addEventListener('storage', syncCooldown)
    const timer = window.setInterval(() => {
      if (cooldownEndsAt.current === null) return

      const remaining = Math.max(0, Math.ceil((cooldownEndsAt.current - Date.now()) / 1000))
      setSecondsRemaining(remaining)
      if (remaining === 0) {
        cooldownEndsAt.current = null
        try {
          window.localStorage.removeItem(storageKey)
        } catch (error) {
          console.warn('Could not clear the email resend cooldown from browser storage.', error)
        }
      }
    }, 1000)

    return () => {
      window.removeEventListener('storage', syncCooldown)
      window.clearInterval(timer)
    }
  }, [storageKey])

  function startCooldown() {
    const deadline = Date.now() + RESEND_COOLDOWN_MS
    cooldownEndsAt.current = deadline
    setSecondsRemaining(RESEND_COOLDOWN_MS / 1000)
    try {
      window.localStorage.setItem(storageKey, String(deadline))
    } catch (error) {
      console.warn('Could not save the email resend cooldown to browser storage.', error)
    }
  }

  return { secondsRemaining, startCooldown, ready }
}

export function formatCooldown(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}
