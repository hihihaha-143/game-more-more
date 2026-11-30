import { useEffect, useRef } from 'react'

/**
 * requestAnimationFrame loop with delta-time.
 * Calls onTick(deltaMs) every frame.
 * Pauses when document hidden, resumes with capped delta.
 */
export function useGameLoop(onTick, enabled = true) {
  const onTickRef = useRef(onTick)
  const rafRef = useRef(null)
  const lastTimeRef = useRef(null)

  onTickRef.current = onTick

  useEffect(() => {
    if (!enabled) return

    let cancelled = false

    const loop = (time) => {
      if (cancelled) return

      if (lastTimeRef.current === null) {
        lastTimeRef.current = time
      }

      let delta = time - lastTimeRef.current
      lastTimeRef.current = time

      // Cap delta to avoid huge jumps after tab switch (max 250ms)
      if (delta > 250) delta = 250

      if (delta > 0) {
        onTickRef.current(delta)
      }

      rafRef.current = requestAnimationFrame(loop)
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        if (rafRef.current) cancelAnimationFrame(rafRef.current)
        rafRef.current = null
        lastTimeRef.current = null
      } else if (!cancelled && !rafRef.current) {
        lastTimeRef.current = null
        rafRef.current = requestAnimationFrame(loop)
      }
    }

    rafRef.current = requestAnimationFrame(loop)
    document.addEventListener('visibilitychange', handleVisibility)

    return () => {
      cancelled = true
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      document.removeEventListener('visibilitychange', handleVisibility)
      lastTimeRef.current = null
    }
  }, [enabled])
}
