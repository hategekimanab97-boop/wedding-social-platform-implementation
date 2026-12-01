'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { LogoMark } from '@/components/logo'

const SKIP_PATHS = ['/auth/callback', '/auth/reset-password', '/auth/couple-invitation']
const CREDIT = 'CREATED BY BERTIN'
const INTRO_DURATION = 1500
const EXIT_DURATION = 0.25

/** Plays once per fresh page load; persists across client navigations because the root layout never remounts. */
export function IntroOverlay() {
  const pathname = usePathname()
  const motionPreference = useReducedMotion()
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false)
  const skip = SKIP_PATHS.some((p) => pathname.startsWith(p))
  const [visible, setVisible] = useState(!skip)

  useEffect(() => {
    if (motionPreference !== null) setPrefersReducedMotion(motionPreference)
  }, [motionPreference])

  useEffect(() => {
    if (!visible) return
    const done = setTimeout(() => setVisible(false), INTRO_DURATION)
    return () => clearTimeout(done)
  }, [visible])

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="intro"
          role="dialog"
          aria-label="Welcome to Deborah and Justin's wedding"
          className="fixed inset-0 z-[100] flex cursor-pointer flex-col items-center justify-center gap-6 bg-background px-6 text-center"
          initial={false}
          exit={{ opacity: 0, transition: { duration: prefersReducedMotion ? 0 : EXIT_DURATION } }}
          onClick={() => setVisible(false)}
        >
          <div>
            <LogoMark className="size-28 text-5xl md:size-32 md:text-6xl" />
          </div>
          <div className="flex flex-col items-center gap-2">
            <h1 className="font-serif text-4xl font-semibold italic md:text-5xl">
              Deborah <span className="text-gold">&amp;</span> Justin
            </h1>
            <p className="text-sm uppercase tracking-[0.3em] text-muted-foreground">
              Wedding Memories &amp; Celebration
            </p>
          </div>
          <p className="h-5 font-mono text-xs tracking-[0.25em] text-primary">{CREDIT}</p>
          <span className="sr-only">Tap anywhere to continue</span>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
