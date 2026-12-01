import { useEffect, useRef } from 'react'

/**
 * Fixed-step loop for the snake game.
 * Calls onStep() every stepMs. Pauses when document hidden.
 * onStep should return nothing; state is read via refs by caller.
 */
export function useSnakeLoop(onStep, stepMs, enabled) {
  const onStepRef = useRef(onStep)
  const stepRef = useRef(stepMs)
  const rafRef = useRef(null)
  const lastRef = useRef(null)
  const accRef = useRef(0)

  onStepRef.current = onStep
  stepRef.current = stepMs

  useEffect(() => {
    if (!enabled) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      rafRef.current = null
      lastRef.current = null
      accRef.current = 0
      return
    }

    let cancelled = false

    const loop = (time) => {
      if (cancelled) return

      if (lastRef.current === null) {
        lastRef.current = time
      }

      let delta = time - lastRef.current
      lastRef.current = time

      // cap to avoid burst after tab switch
      if (delta > 500) delta = 500

      accRef.current += delta

      const step = stepRef.current
      let steps = 0
      while (accRef.current >= step && steps < 5) {
        onStepRef.current()
        accRef.current -= step
        steps++
      }
      if (steps === 5) accRef.current = 0

      rafRef.current = requestAnimationFrame(loop)
    }

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        if (rafRef.current) cancelAnimationFrame(rafRef.current)
        rafRef.current = null
        lastRef.current = null
        accRef.current = 0
      } else if (!cancelled && !rafRef.current) {
        lastRef.current = null
        accRef.current = 0
        rafRef.current = requestAnimationFrame(loop)
      }
    }

    rafRef.current = requestAnimationFrame(loop)
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      cancelled = true
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      document.removeEventListener('visibilitychange', onVisibility)
      rafRef.current = null
      lastRef.current = null
      accRef.current = 0
    }
  }, [enabled])
}
