import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import styles from './Snake.module.scss'
import { gameReducer, initialState } from './gameReducer.js'
import { GRID_SIZE } from './gameConfig.js'
import { loadBest, saveBest } from './localStorage.js'
import { useSnakeLoop } from './useSnakeLoop.js'
import { useSound } from '../../hooks/use-sound.ts'
import { clickSoftSound } from '../../sounds/click-soft.ts'
import { coinCollectSound as coinSound } from '../../sounds/coin.ts'
import { errorBuzzSound as errorSound } from '../../sounds/crit.ts'
import { successChimeSound as successSound } from '../../sounds/success-fanfare.ts'

const KEY_MAP = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  W: 'up',
  s: 'down',
  S: 'down',
  a: 'left',
  A: 'left',
  d: 'right',
  D: 'right',
}

const SWIPE_THRESHOLD = 24
const SOUND_KEY = 'snake-sound-enabled'
const THEME_KEY = 'snake-theme'

const THEME_MODES = ['system', 'dark', 'light']
const THEME_ICONS = { system: '🌓', dark: '🌙', light: '☀️' }
const THEME_LABELS = { system: 'Системная', dark: 'Тёмная', light: 'Светлая' }

export default function Snake() {
  const [state, dispatch] = useReducer(gameReducer, initialState)
  const [best, setBest] = useState(0)
  const [soundEnabled, setSoundEnabled] = useState(() => {
    try {
      const raw = localStorage.getItem(SOUND_KEY)
      return raw === null ? true : raw === '1'
    } catch {
      return true
    }
  })
  const [themeMode, setThemeMode] = useState(() => {
    try {
      const raw = localStorage.getItem(THEME_KEY)
      return THEME_MODES.includes(raw) ? raw : 'system'
    } catch {
      return 'system'
    }
  })
  const [systemPrefersDark, setSystemPrefersDark] = useState(() => {
    if (typeof window === 'undefined') return true
    return window.matchMedia('(prefers-color-scheme: dark)').matches
  })

  const touchRef = useRef(null)
  const boardRef = useRef(null)
  const prevScoreRef = useRef(0)
  const prevStatusRef = useRef('idle')

  const [playClick] = useSound(clickSoftSound, { volume: 0.25, soundEnabled })
  const [playEat] = useSound(coinSound, { volume: 0.45, soundEnabled })
  const [playError] = useSound(errorSound, { volume: 0.4, soundEnabled })
  const [playStart] = useSound(successSound, { volume: 0.35, soundEnabled })

  const resolvedTheme = themeMode === 'system'
    ? (systemPrefersDark ? 'dark' : 'light')
    : themeMode

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (e) => setSystemPrefersDark(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    try { localStorage.setItem(THEME_KEY, themeMode) } catch {}
  }, [themeMode])

  useEffect(() => {
    try { localStorage.setItem(SOUND_KEY, soundEnabled ? '1' : '0') } catch {}
  }, [soundEnabled])

  useEffect(() => {
    const b = loadBest()
    setBest(b)
    dispatch({ type: 'LOAD_BEST', bestScore: b })
  }, [])

  useEffect(() => {
    if (state.bestScore > best) {
      setBest(state.bestScore)
      saveBest(state.bestScore)
    }
  }, [state.bestScore, best])

  // sounds on score / status change
  useEffect(() => {
    if (state.score > prevScoreRef.current) {
      playEat()
    }
    prevScoreRef.current = state.score
  }, [state.score, playEat])

  useEffect(() => {
    const prev = prevStatusRef.current
    const now = state.status
    if (prev !== now) {
      if (now === 'gameover') playError()
      if (now === 'playing' && prev !== 'paused') playStart()
    }
    prevStatusRef.current = now
  }, [state.status, playError, playStart])

  // keyboard
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault()
        if (state.status === 'idle' || state.status === 'gameover') {
          dispatch({ type: 'START' })
        } else {
          dispatch({ type: 'TOGGLE_PAUSE' })
        }
        return
      }
      if (e.key === 'Enter') {
        if (state.status === 'gameover' || state.status === 'idle') {
          dispatch({ type: 'START' })
        }
        return
      }
      const dir = KEY_MAP[e.key]
      if (dir) {
        e.preventDefault()
        dispatch({ type: 'TURN', dir })
        playClick()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [state.status, playClick])

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'hidden' && state.status === 'playing') {
        dispatch({ type: 'PAUSE' })
      }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [state.status])

  useSnakeLoop(
    useCallback(() => dispatch({ type: 'STEP' }), []),
    state.speedMs || 150,
    state.status === 'playing'
  )

  const onTouchStart = (e) => {
    const t = e.touches[0]
    touchRef.current = { x: t.clientX, y: t.clientY }
  }
  const onTouchEnd = (e) => {
    const start = touchRef.current
    if (!start) return
    const t = e.changedTouches[0]
    const dx = t.clientX - start.x
    const dy = t.clientY - start.y
    touchRef.current = null
    if (Math.abs(dx) < SWIPE_THRESHOLD && Math.abs(dy) < SWIPE_THRESHOLD) return
    let dir
    if (Math.abs(dx) > Math.abs(dy)) {
      dir = dx > 0 ? 'right' : 'left'
    } else {
      dir = dy > 0 ? 'down' : 'up'
    }
    dispatch({ type: 'TURN', dir })
    playClick()
  }

  const start = () => dispatch({ type: 'START' })
  const restart = () => dispatch({ type: 'RESTART' })

  const cycleTheme = () => {
    const idx = THEME_MODES.indexOf(themeMode)
    setThemeMode(THEME_MODES[(idx + 1) % THEME_MODES.length])
  }

  const snakeSet = new Set(state.snake.map((s) => `${s.x},${s.y}`))
  const headKey = state.snake[0] ? `${state.snake[0].x},${state.snake[0].y}` : null

  const cells = []
  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      const key = `${x},${y}`
      let cls = styles.cell
      if (state.food && state.food.x === x && state.food.y === y) {
        cls += ' ' + styles.food
      } else if (snakeSet.has(key)) {
        cls += ' ' + styles.snake
        if (key === headKey) cls += ' ' + styles.head
      }
      cells.push(<div key={key} className={cls} />)
    }
  }

  return (
    <div className={styles.wrapper} data-theme={resolvedTheme}>
      <div className={styles.topControls}>
        <button
          type="button"
          className={styles.iconButton}
          onClick={cycleTheme}
          title={`Тема: ${THEME_LABELS[themeMode]}`}
        >
          {THEME_ICONS[themeMode]}
        </button>
        <button
          type="button"
          className={styles.iconButton}
          onClick={() => setSoundEnabled((v) => !v)}
          title={soundEnabled ? 'Выключить звук' : 'Включить звук'}
        >
          {soundEnabled ? '🔊' : '🔇'}
        </button>
      </div>

      <div className={styles.header}>
        <div className={styles.scoreBox}>
          <span className={styles.scoreLabel}>Счёт</span>
          <span className={styles.scoreValue}>{state.score}</span>
        </div>
        <div className={styles.scoreBox}>
          <span className={styles.scoreLabel}>Рекорд</span>
          <span className={styles.scoreValue}>{Math.max(best, state.bestScore)}</span>
        </div>
      </div>

      <div
        ref={boardRef}
        className={styles.board}
        style={{ '--grid': GRID_SIZE }}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        {cells}

        {state.status === 'idle' && (
          <div className={styles.overlay}>
            <h2 className={styles.overlayTitle}>🐍 Змейка</h2>
            <p className={styles.overlayText}>Стрелки / WASD / свайпы</p>
            <button type="button" className={styles.overlayBtn} onClick={start}>
              Начать
            </button>
          </div>
        )}

        {state.status === 'paused' && (
          <div className={styles.overlay}>
            <h2 className={styles.overlayTitle}>Пауза</h2>
            <p className={styles.overlayText}>Пробел — продолжить</p>
            <button
              type="button"
              className={styles.overlayBtn}
              onClick={() => dispatch({ type: 'RESUME' })}
            >
              Продолжить
            </button>
          </div>
        )}

        {state.status === 'gameover' && (
          <div className={styles.overlay}>
            <h2 className={styles.overlayTitle}>Игра окончена</h2>
            <p className={styles.overlayText}>Счёт: {state.score}</p>
            <p className={styles.overlayText}>Рекорд: {Math.max(best, state.bestScore)}</p>
            <button type="button" className={styles.overlayBtn} onClick={restart}>
              Заново
            </button>
          </div>
        )}
      </div>

      <div className={styles.footer}>
        <button type="button" className={styles.ctrlBtn} onClick={() => { dispatch({ type: 'TURN', dir: 'up' }); playClick() }}>↑</button>
        <div className={styles.ctrlRow}>
          <button type="button" className={styles.ctrlBtn} onClick={() => { dispatch({ type: 'TURN', dir: 'left' }); playClick() }}>←</button>
          <button type="button" className={styles.ctrlBtn} onClick={() => dispatch({ type: 'TOGGLE_PAUSE' })}>
            {state.status === 'paused' ? '▶' : '⏸'}
          </button>
          <button type="button" className={styles.ctrlBtn} onClick={() => { dispatch({ type: 'TURN', dir: 'right' }); playClick() }}>→</button>
        </div>
        <button type="button" className={styles.ctrlBtn} onClick={() => { dispatch({ type: 'TURN', dir: 'down' }); playClick() }}>↓</button>
      </div>
    </div>
  )
}
