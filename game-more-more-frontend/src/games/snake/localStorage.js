import { STORAGE_KEY } from './gameConfig.js'

export function loadBest() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return 0
    const n = parseInt(raw, 10)
    return Number.isFinite(n) && n >= 0 ? n : 0
  } catch {
    return 0
  }
}

export function saveBest(score) {
  try {
    const n = parseInt(score, 10)
    if (!Number.isFinite(n) || n < 0) return
    window.localStorage.setItem(STORAGE_KEY, String(n))
  } catch {
    // ignore quota / privacy mode
  }
}
