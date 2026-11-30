'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { AnimatePresence, motion } from 'motion/react'
import { LogoMark } from '@/components/logo'

const SKIP_PATHS = ['/auth/callback', '/auth/reset-password', '/auth/couple-invitation']
const CREDIT = 'CREATED BY BERTIN'

/** Plays once per fresh page load; persists across client navigations because the root layout never remounts. */
export function IntroOverlay() {
  const pathname = usePathname()
  const skip = SKIP_PATHS.some((p) => pathname.startsWith(p))
  const [visible, setVisible] = useState(!skip)
  const [typed, setTyped] = useState('')

  useEffect(() => {
    if (!visible) return
    let i = 0
    const startTyping = setTimeout(() => {
      const interval = setInterval(() => {
        i += 1
        setTyped(CREDIT.slice(0, i))
        if (i >= CREDIT.length) clearInterval(interval)
      }, 55)
    }, 1900)
    const done = setTimeout(() => setVisible(false), 4000)
    return () => {
      clearTimeout(startTyping)
      clearTimeout(done)
    }
  }, [visible])

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="intro"
          role="dialog"
          aria-label="Welcome to Deborah and Justin's wedding"
          className="fixed inset-0 z-[100] flex cursor-pointer flex-col items-center justify-center gap-6 bg-background px-6 text-center"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.6 } }}
          onClick={() => setVisible(false)}
        >
          <motion.div
            initial={{ y: 60, opacity: 0, scale: 0.85 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          >
            <LogoMark className="size-28 text-5xl md:size-32 md:text-6xl" />
          </motion.div>
          <div className="flex flex-col items-center gap-2">
            <motion.h1
              className="font-serif text-4xl font-semibold italic md:text-5xl"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.8, duration: 0.6 }}
            >
              Deborah <span className="text-gold">&amp;</span> Justin
            </motion.h1>
            <motion.p
              className="text-sm uppercase tracking-[0.3em] text-muted-foreground"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 1.3, duration: 0.6 }}
            >
              Wedding Memories &amp; Celebration
            </motion.p>
          </div>
          <p className="h-5 font-mono text-xs tracking-[0.25em] text-primary" aria-label={CREDIT}>
            {typed}
            <span className="ml-0.5 inline-block w-2 animate-pulse">{typed.length < CREDIT.length ? '|' : ''}</span>
          </p>
          <span className="sr-only">Tap anywhere to continue</span>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
