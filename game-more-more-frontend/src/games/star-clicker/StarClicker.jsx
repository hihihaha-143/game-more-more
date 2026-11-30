import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import styles from './StarClicker.module.scss'
import { gameReducer, initialState } from './gameReducer.js'
import {
  getClickPower,
  getPassivePower,
  getMultiplier,
  getCritChance,
  getPrice,
  getComboMult,
  getAutoclickInterval,
  getPreviewDelta,
  getBatchPrice,
  getMaxAffordable,
  rollGoldenSpawnDelay,
  COMBO_CAP,
  BOOST_DURATION_MS,
  BRANCH_BALANCE_THRESHOLD,
  BATCH_SIZE,
  CRIT_MULT,
} from './gameConfig.js'
import { UPGRADES } from './data/upgrades.js'
import { SKINS } from './data/skins.js'
import { loadState, saveState, debounce } from './localStorage.js'
import { useGameLoop } from './useGameLoop.js'
import { useSound } from '../../hooks/use-sound.ts'
import { clickSoftSound } from '../../sounds/click-soft.ts'
import { coinCollectSound as coinSound } from '../../sounds/coin.ts'
import { successChimeSound as successFanfareSound } from '../../sounds/success-fanfare.ts'
import { errorBuzzSound as critSound } from '../../sounds/crit.ts'

let floatId = 0
let particleId = 0
let buyFlashId = 0

const SOUND_KEY = 'star-clicker-sound-enabled'
const THEME_KEY = 'star-clicker-theme'

const HOLD_INTERVAL_MS = 125
const HOLD_START_DELAY_MS = 200

const THEME_MODES = ['system', 'dark', 'light']
const THEME_ICONS = { system: '🌓', dark: '🌙', light: '☀️' }
const THEME_LABELS = { system: 'Системная', dark: 'Тёмная', light: 'Светлая' }

const SECTIONS = [
  { id: 'upgrades', label: 'Магазин', icon: '🛒' },
  { id: 'branches', label: 'Ветки', icon: '🌓' },
  { id: 'boosts', label: 'Бусты', icon: '🚀' },
  { id: 'skins', label: 'Скины', icon: '🎨' },
]

const TABS = [
  { id: 'all', label: 'Все' },
  { id: 'click', label: 'Клик' },
  { id: 'passive', label: 'Пассив' },
  { id: 'special', label: 'Спец' },
]

const SORTS = [
  { id: 'default', label: 'По умолчанию' },
  { id: 'price', label: 'По цене' },
  { id: 'efficiency', label: 'По эффективности' },
]

function formatDuration(ms) {
  if (!ms || ms < 0) return '0с'
  const totalSec = Math.floor(ms / 1000)
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = totalSec % 60
  const parts = []
  if (h) parts.push(`${h}ч`)
  if (m) parts.push(`${m}м`)
  parts.push(`${s}с`)
  return parts.join(' ')
}

function StatsModal({ state, onClose }) {
  const timePlayed = state.startedAt ? Date.now() - state.startedAt : 0

  const rows = [
    { label: 'Всего кликов', value: state.totalClicks.toLocaleString('ru-RU') },
    { label: 'Критов', value: state.totalCrits.toLocaleString('ru-RU') },
    { label: 'Покупок', value: state.totalPurchases.toLocaleString('ru-RU') },
    { label: 'Всего заработано', value: Math.floor(state.totalEarned).toLocaleString('ru-RU') + ' ⭐' },
    { label: 'Клик', value: getClickPower(state).toFixed(2) + ' /клик' },
    { label: 'Пассив', value: getPassivePower(state).toFixed(2) + ' /сек' },
    { label: 'Множитель', value: '×' + getMultiplier(state).toFixed(2) },
    { label: 'Крит', value: (getCritChance(state) * 100).toFixed(1) + '%' },
    { label: 'Время в игре', value: formatDuration(timePlayed) },
    { label: 'Звёзд сейчас', value: Math.floor(state.stars).toLocaleString('ru-RU') + ' ⭐' },
  ]

  return (
    <div className={styles.modalOverlay} onClick={onClose}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div className={styles.modalHeader}>
          <h2 className={styles.modalTitle}>📊 Статистика</h2>
          <button type="button" className={styles.modalClose} onClick={onClose}>×</button>
        </div>
        <div className={styles.modalBody}>
          {rows.map((r) => (
            <div key={r.label} className={styles.modalRow}>
              <span className={styles.modalLabel}>{r.label}</span>
              <span className={styles.modalValue}>{r.value}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function StarfieldBg({ theme }) {
  const stars = useMemo(
    () =>
      Array.from({ length: 60 }, (_, i) => ({
        id: i,
        x: Math.random() * 100,
        y: Math.random() * 100,
        size: 1 + Math.random() * 2,
        delay: Math.random() * 5,
        duration: 2 + Math.random() * 4,
        opacity: 0.2 + Math.random() * 0.6,
      })),
    []
  )

  return (
    <div className={styles.starfield} aria-hidden="true">
      {stars.map((s) => (
        <span
          key={s.id}
          className={styles.starfieldStar}
          style={{
            left: `${s.x}%`,
            top: `${s.y}%`,
            width: s.size,
            height: s.size,
            '--delay': `${s.delay}s`,
            '--duration': `${s.duration}s`,
            '--opacity': theme === 'light' ? s.opacity * 0.5 : s.opacity,
          }}
        />
      ))}
    </div>
  )
}

function AnimatedNumber({ value, format }) {
  const [display, setDisplay] = useState(value)
  const displayRef = useRef(value)
  const targetRef = useRef(value)
  const rafRef = useRef(null)

  targetRef.current = value

  useEffect(() => {
    const animate = () => {
      const current = displayRef.current
      const target = targetRef.current
      const diff = target - current

      if (Math.abs(diff) < 0.5) {
        displayRef.current = target
        setDisplay(target)
        rafRef.current = null
        return
      }

      const step = Math.max(Math.abs(diff) * 0.2, 1) * Math.sign(diff)
      displayRef.current = current + step
      setDisplay(displayRef.current)
      rafRef.current = requestAnimationFrame(animate)
    }

    if (rafRef.current === null) {
      rafRef.current = requestAnimationFrame(animate)
    }

    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
    }
  }, [value])

  return <>{format ? format(display) : Math.floor(display).toLocaleString('ru-RU')}</>
}

function StatRow({ label, value, hint }) {
  return (
    <div className={styles.statRow} title={hint}>
      <span className={styles.statLabel}>{label}</span>
      <span className={styles.statValue}>{value}</span>
    </div>
  )
}

function StatsPanel({ state }) {
  const click = getClickPower(state)
  const passive = getPassivePower(state)
  const mult = getMultiplier(state)
  const crit = getCritChance(state) * 100
  const combo = getComboMult(state)
  const autoclickInterval = state.autoclickLevel
    ? getAutoclickInterval(state) / 1000
    : null

  return (
    <div className={styles.statsPanel}>
      <StatRow label="Сила клика" value={`${click.toFixed(2)} /клик`} hint="Базовый клик с учётом всех множителей" />
      <StatRow label="Пассив" value={`${passive.toFixed(2)} /сек`} hint="Автоматический доход в секунду" />
      <StatRow label="Множитель" value={`×${mult.toFixed(2)}`} hint="Общий множитель (уровни + буст + баланс)" />
      <StatRow label="Крит" value={`${crit.toFixed(1)}% ×${CRIT_MULT}`} hint="Шанс критического клика" />
      {combo > 1 && <StatRow label="Комбо" value={`×${combo.toFixed(1)}`} hint="Активный бонус за серию кликов" />}
      {autoclickInterval !== null && (
        <StatRow label="Автоклик" value={`${autoclickInterval.toFixed(2)} сек`} hint="Интервал между авто-кликами" />
      )}
      <StatRow
        label="Всего заработано"
        value={Math.floor(state.totalEarned).toLocaleString('ru-RU')}
        hint="За всё время, включая потраченное"
      />
    </div>
  )
}

function ParticleBurst({ x, y, isCrit }) {
  const count = isCrit ? 10 : 6
  const particles = useMemo(
    () =>
      Array.from({ length: count }, () => {
        const angle = Math.random() * Math.PI * 2
        const distance = 30 + Math.random() * 50
        return {
          dx: Math.cos(angle) * distance,
          dy: Math.sin(angle) * distance,
          size: 4 + Math.random() * 6,
          delay: Math.random() * 80,
        }
      }),
    [isCrit]
  )

  return (
    <div className={styles.particleLayer} style={{ left: x, top: y }}>
      {particles.map((p, i) => (
        <span
          key={i}
          className={`${styles.particle} ${isCrit ? styles.particleCrit : ''}`}
          style={{
            '--dx': `${p.dx}px`,
            '--dy': `${p.dy}px`,
            width: p.size,
            height: p.size,
            animationDelay: `${p.delay}ms`,
          }}
        />
      ))}
    </div>
  )
}

export default function StarClicker() {
  const [state, dispatch] = useReducer(gameReducer, initialState)
  const [floats, setFloats] = useState([])
  const [bursts, setBursts] = useState([])
  const [buyFlashes, setBuyFlashes] = useState([])
  const [now, setNow] = useState(Date.now())
  const [tab, setTab] = useState('all')
  const [sort, setSort] = useState('default')
  const [section, setSection] = useState('upgrades')
  const [statsOpen, setStatsOpen] = useState(false)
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

  const stateRef = useRef(state)
  const loadedRef = useRef(false)
  const nextGoldenAtRef = useRef(0)
  const holdRef = useRef({ startTimer: null, interval: null, active: false })

  stateRef.current = state

  const [playClick] = useSound(clickSoftSound, { volume: 0.3, soundEnabled })
  const [playCoin] = useSound(coinSound, { volume: 0.5, soundEnabled })
  const [playSuccess] = useSound(successFanfareSound, { volume: 0.4, soundEnabled })
  const [playCrit] = useSound(critSound, { volume: 0.35, soundEnabled })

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
    try {
      localStorage.setItem(THEME_KEY, themeMode)
    } catch {}
  }, [themeMode])

  useEffect(() => {
    try {
      localStorage.setItem(SOUND_KEY, soundEnabled ? '1' : '0')
    } catch {}
  }, [soundEnabled])

  useEffect(() => {
    const saved = loadState()
    if (saved) dispatch({ type: 'LOAD', payload: saved })
    loadedRef.current = true
    nextGoldenAtRef.current = Date.now() + rollGoldenSpawnDelay()
  }, [])

  useEffect(() => {
    if (!loadedRef.current) return
    const save = debounce(() => saveState(stateRef.current), 300)
    save()
    return () => save.flush(stateRef.current)
  }, [state])

  useEffect(() => {
    const flush = () => saveState(stateRef.current)
    const onVis = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    window.addEventListener('beforeunload', flush)
    document.addEventListener('visibilitychange', onVis)
    return () => {
      window.removeEventListener('beforeunload', flush)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [])

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    if (!state.autoclickLevel) return
    let cancelled = false
    let timeoutId = null
    const scheduleNext = () => {
      if (cancelled) return
      const interval = getAutoclickInterval(stateRef.current)
      timeoutId = setTimeout(() => {
        if (cancelled) return
        dispatch({ type: 'AUTOCLICK' })
        scheduleNext()
      }, interval)
    }
    scheduleNext()
    return () => {
      cancelled = true
      if (timeoutId) clearTimeout(timeoutId)
    }
  }, [state.autoclickLevel])

  useGameLoop((deltaMs) => {
    dispatch({ type: 'TICK', deltaMs })
    const s = stateRef.current
    if (!s.golden && Date.now() >= nextGoldenAtRef.current) {
      const x = 10 + Math.random() * 80
      const y = 10 + Math.random() * 70
      dispatch({ type: 'SPAWN_GOLDEN', x, y })
      nextGoldenAtRef.current = Date.now() + rollGoldenSpawnDelay()
    }
  }, true)

  useEffect(() => {
    if (!statsOpen) return
    const onKey = (e) => {
      if (e.key === 'Escape') setStatsOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [statsOpen])

  useEffect(() => {
    return () => {
      if (holdRef.current.startTimer) clearTimeout(holdRef.current.startTimer)
      if (holdRef.current.interval) clearInterval(holdRef.current.interval)
    }
  }, [])

  const doClick = (clientX, clientY) => {
    dispatch({ type: 'CLICK' })
    const last0 = stateRef.current.__lastClick
    if (last0?.isCrit) playCrit()
    else playClick()
    const last = stateRef.current.__lastClick
    if (!last) return

    const id = ++floatId
    const text = last.isCrit ? `КРИТ! +${Math.floor(last.gain)}` : `+${Math.floor(last.gain)}`
    setFloats((prev) => [
      ...prev,
      { id, left: clientX, top: clientY, text, isCrit: last.isCrit },
    ])
    setTimeout(() => {
      setFloats((prev) => prev.filter((f) => f.id !== id))
    }, last.isCrit ? 1300 : 900)

    const bId = ++particleId
    setBursts((prev) => [
      ...prev,
      { id: bId, x: clientX, y: clientY, isCrit: last.isCrit },
    ])
    setTimeout(() => {
      setBursts((prev) => prev.filter((b) => b.id !== bId))
    }, 800)
  }

  const handlePointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return
    const rect = e.currentTarget.getBoundingClientRect()
    const localX = e.clientX - rect.left
    const localY = e.clientY - rect.top

    doClick(localX, localY)

    if (e.pointerType === 'mouse' && e.button !== 0) return

    const hold = holdRef.current
    if (hold.active) return

    hold.startTimer = setTimeout(() => {
      hold.active = true
      hold.interval = setInterval(() => {
        const r = stateRef.current
        if (!r) return
        doClick(localX, localY)
      }, HOLD_INTERVAL_MS)
    }, HOLD_START_DELAY_MS)
  }

  const stopHold = () => {
    const hold = holdRef.current
    if (hold.startTimer) {
      clearTimeout(hold.startTimer)
      hold.startTimer = null
    }
    if (hold.interval) {
      clearInterval(hold.interval)
      hold.interval = null
    }
    hold.active = false
  }

  const handlePointerUp = () => stopHold()
  const handlePointerLeave = () => stopHold()
  const handlePointerCancel = () => stopHold()

  const handleGoldenClick = () => {
    const golden = stateRef.current.golden
    if (!golden) return
    playSuccess()
    const id = ++floatId
    setFloats((prev) => [
      ...prev,
      { id, left: `${golden.x}%`, top: `${golden.y}%`, text: `🌟 +${golden.reward}`, isGolden: true },
    ])
    dispatch({ type: 'COLLECT_GOLDEN' })
    setTimeout(() => {
      setFloats((prev) => prev.filter((f) => f.id !== id))
    }, 1400)
  }

  const flashBuy = (upgradeId) => {
    const id = ++buyFlashId
    setBuyFlashes((prev) => [...prev, { id, upgradeId }])
    setTimeout(() => {
      setBuyFlashes((prev) => prev.filter((f) => f.id !== id))
    }, 900)
  }

  const handleBuy = (upgrade, count = 1) => {
    if (upgrade.type === 'consumable') {
      dispatch({ type: 'BUY_BOOST', price: getPrice(upgrade.basePrice, 0) })
    } else if (count === 1) {
      dispatch({ type: 'BUY', upgradeId: upgrade.id })
    } else {
      dispatch({ type: 'BUY_MULTI', upgradeId: upgrade.id, count })
    }
    flashBuy(upgrade.id)
    playCoin()
  }

  const handleSkinAction = (skin) => {
    if ((state.ownedSkins || ['default']).includes(skin.id)) {
      dispatch({ type: 'SET_SKIN', skin: skin.id })
    } else {
      dispatch({ type: 'BUY_SKIN', skinId: skin.id })
      playCoin()
    }
  }

  const cycleTheme = () => {
    const idx = THEME_MODES.indexOf(themeMode)
    setThemeMode(THEME_MODES[(idx + 1) % THEME_MODES.length])
  }

  const stars = Math.floor(state.stars)
  const perSecond = getPassivePower(state)
  const comboMult = getComboMult(state)
  const comboActive = comboMult > 1
  const comboSteps = comboActive ? Math.min(state.comboCount, COMBO_CAP) : 0

  const boostActive = state.boostUntil > now
  const boostRemainingMs = boostActive ? state.boostUntil - now : 0
  const boostRemainingSec = Math.ceil(boostRemainingMs / 1000)
  const boostProgress = boostActive ? (boostRemainingMs / BOOST_DURATION_MS) * 100 : 0

  const levels = UPGRADES.filter((u) => u.type === 'level' && !u.branch)
  const branches = UPGRADES.filter((u) => u.type === 'level' && u.branch)
  const consumables = UPGRADES.filter((u) => u.type === 'consumable')

  const filteredLevels = useMemo(() => {
    let list = [...levels]
    if (tab !== 'all') {
      list = list.filter((u) => u.category === tab)
    }
    if (sort === 'price') {
      list.sort((a, b) => {
        const pa = getPrice(a.basePrice, state[a.levelKey] ?? 0)
        const pb = getPrice(b.basePrice, state[b.levelKey] ?? 0)
        return pa - pb
      })
    } else if (sort === 'efficiency') {
      list.sort((a, b) => {
        const da = getPreviewDelta(state, a)
        const db = getPreviewDelta(state, b)
        if (!da || !db) return 0
        const ea = (da.after - da.before) / Math.max(1, getPrice(a.basePrice, state[a.levelKey] ?? 0))
        const eb = (db.after - db.before) / Math.max(1, getPrice(b.basePrice, state[b.levelKey] ?? 0))
        return eb - ea
      })
    }
    return list
  }, [levels, tab, sort, state])

  const balanceUnlocked =
    state.sunLevel >= BRANCH_BALANCE_THRESHOLD &&
    state.moonLevel >= BRANCH_BALANCE_THRESHOLD

  const renderUpgrade = (upgrade) => {
    const level = state[upgrade.levelKey] ?? 0
    const price = getPrice(upgrade.basePrice, level)
    const canBuy = state.stars >= price
    const batchPrice = getBatchPrice(upgrade.basePrice, level, BATCH_SIZE)
    const canBuyBatch = state.stars >= batchPrice
    const affordable = getMaxAffordable(upgrade.basePrice, level, state.stars)
    const preview = getPreviewDelta(state, upgrade)
    const isFlashing = buyFlashes.some((f) => f.upgradeId === upgrade.id)

    const previewText = preview
      ? `${preview.label}: ${preview.before.toFixed(2)}${preview.unit} → ${preview.after.toFixed(2)}${preview.unit}`
      : null

    const tooltip = [
      upgrade.description,
      previewText,
      `Уровень: ${level}`,
      `Цена следующего: ${price.toLocaleString('ru-RU')} ⭐`,
      batchPrice && affordable >= 2
        ? `Пачка ×${Math.min(affordable, BATCH_SIZE)}: ${batchPrice.toLocaleString('ru-RU')} ⭐`
        : null,
    ]
      .filter(Boolean)
      .join('\n')

    return (
      <div
        key={upgrade.id}
        className={`${styles.upgradeCard} ${isFlashing ? styles.upgradeCardFlash : ''}`}
      >
        <button
          type="button"
          className={`${styles.upgrade} ${upgrade.branch ? styles['upgrade_' + upgrade.branch] : ''}`}
          onClick={() => handleBuy(upgrade, 1)}
          disabled={!canBuy}
          title={tooltip}
        >
          <span className={styles.upgradeIcon}>{upgrade.icon}</span>
          <span className={styles.upgradeBody}>
            <span className={styles.upgradeTitle}>
              {upgrade.title}
              <span className={styles.upgradeLevel}>ур. {level}</span>
            </span>
            <span className={styles.upgradeDescription}>{upgrade.description}</span>
            {previewText && <span className={styles.upgradePreview}>{previewText}</span>}
          </span>
          <span className={styles.upgradePrice}>{price.toLocaleString('ru-RU')} ⭐</span>
        </button>
        {isFlashing && <span className={styles.levelUpBadge}>+1 ур.</span>}
        {affordable >= 2 && (
          <button
            type="button"
            className={styles.batchButton}
            onClick={() => handleBuy(upgrade, Math.min(affordable, BATCH_SIZE))}
            disabled={!canBuyBatch && affordable < 2}
            title={`Купить ${Math.min(affordable, BATCH_SIZE)} за ${batchPrice.toLocaleString('ru-RU')}`}
          >
            ×{Math.min(affordable, BATCH_SIZE)}
          </button>
        )}
      </div>
    )
  }

  const activeSkin = SKINS.find((s) => s.id === state.skin) || SKINS[0]

  const renderSection = () => {
    switch (section) {
      case 'upgrades':
        return (
          <>
            <div className={styles.shopControls}>
              <div className={styles.tabs}>
                {TABS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`${styles.tab} ${tab === t.id ? styles.tabActive : ''}`}
                    onClick={() => setTab(t.id)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <select
                className={styles.sortSelect}
                value={sort}
                onChange={(e) => setSort(e.target.value)}
              >
                {SORTS.map((s) => (
                  <option key={s.id} value={s.id}>{s.label}</option>
                ))}
              </select>
            </div>
            {filteredLevels.map(renderUpgrade)}
          </>
        )

      case 'branches':
        return (
          <>
            <div className={styles.sectionHeader}>
              <span>Ветки</span>
              {balanceUnlocked && <span className={styles.balanceBadge}>⚖ Баланс +50%</span>}
            </div>
            <div className={styles.branchRow}>
              {branches.map(renderUpgrade)}
            </div>
            <div className={styles.branchHint}>
              Прокачай обе ветки до {BRANCH_BALANCE_THRESHOLD} ур. — получишь +50% ко всему доходу.
            </div>
          </>
        )

      case 'boosts':
        return (
          <>
            <div className={styles.sectionHeader}>
              <span>Бусты</span>
            </div>
            {consumables.map((upgrade) => {
              const price = getPrice(upgrade.basePrice, 0)
              const canBuy = state.stars >= price && !boostActive
              return (
                <button
                  key={upgrade.id}
                  type="button"
                  className={`${styles.upgrade} ${styles.upgradeConsumable}`}
                  onClick={() => handleBuy(upgrade)}
                  disabled={!canBuy}
                  title={upgrade.description}
                >
                  <span className={styles.upgradeIcon}>{upgrade.icon}</span>
                  <span className={styles.upgradeBody}>
                    <span className={styles.upgradeTitle}>{upgrade.title}</span>
                    <span className={styles.upgradeDescription}>{upgrade.description}</span>
                  </span>
                  <span className={styles.upgradePrice}>{price.toLocaleString('ru-RU')} ⭐</span>
                </button>
              )
            })}
          </>
        )

      case 'skins':
        return (
          <>
            <div className={styles.sectionHeader}>
              <span>Скины</span>
            </div>
            <div className={styles.skinGrid}>
              {SKINS.map((skin) => {
                const owned = (state.ownedSkins || ['default']).includes(skin.id)
                const active = state.skin === skin.id
                const canBuy = owned || state.stars >= skin.price
                return (
                  <button
                    key={skin.id}
                    type="button"
                    className={`${styles.skinCard} ${active ? styles.skinCardActive : ''}`}
                    onClick={() => handleSkinAction(skin)}
                    disabled={!canBuy}
                  >
                    <span className={styles.skinIcon}>{skin.icon}</span>
                    <span className={styles.skinTitle}>{skin.title}</span>
                    <span className={styles.skinStatus}>
                      {active ? 'Активен' : owned ? 'Выбрать' : `${skin.price.toLocaleString('ru-RU')} ⭐`}
                    </span>
                  </button>
                )
              })}
            </div>
          </>
        )

      default:
        return null
    }
  }

  return (
    <div className={styles.wrapper} data-theme={resolvedTheme}>
      <StarfieldBg theme={resolvedTheme} />

      {state.golden && (
        <button
          type="button"
          className={styles.goldenStar}
          style={{ left: `${state.golden.x}%`, top: `${state.golden.y}%` }}
          onClick={handleGoldenClick}
          aria-label="Поймать золотую звезду"
        >
          🌟
        </button>
      )}

      <div className={styles.topControls}>
        <button
          type="button"
          className={styles.iconButton}
          onClick={() => setStatsOpen(true)}
          title="Статистика"
        >
          📊
        </button>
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

      <div className={styles.counter}>
        <div className={styles.stars}>
          <AnimatedNumber value={state.stars} />
        </div>
        <div className={styles.perSecond}>+{perSecond.toFixed(1)} / сек</div>
      </div>

      {boostActive && (
        <div className={styles.boostBar}>
          <span className={styles.boostLabel}>🚀 БУСТ ×3</span>
          <span className={styles.boostTimer}>{boostRemainingSec}с</span>
          <div className={styles.boostTrack}>
            <div className={styles.boostFill} style={{ width: `${boostProgress}%` }} />
          </div>
        </div>
      )}

      <div
        className={`${styles.comboBar} ${comboActive ? styles.comboBarActive : ''}`}
        aria-hidden={!comboActive}
      >
        <span className={styles.comboLabel}>КОМБО</span>
        <span className={styles.comboValue}>×{comboMult.toFixed(1)}</span>
        <div className={styles.comboTrack}>
          <div className={styles.comboFill} style={{ width: `${(comboSteps / COMBO_CAP) * 100}%` }} />
        </div>
      </div>

      <button
        type="button"
        className={`${styles.starButton} ${styles.starPulse} ${styles.starHold} ${styles['skin_' + activeSkin.id]} ${comboActive ? styles.starButtonCombo : ''}`}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerLeave}
        onPointerCancel={handlePointerCancel}
        onContextMenu={(e) => e.preventDefault()}
        aria-label="Клик по звезде (зажми для автоклика)"
      >
        {activeSkin.icon}
        <div className={styles.floatLayer}>
          {floats.map((f) => (
            <span
              key={f.id}
              className={`${styles.floatItem} ${f.isCrit ? styles.floatCrit : ''} ${f.isGolden ? styles.floatGolden : ''}`}
              style={{ left: f.left, top: f.top }}
            >
              {f.text}
            </span>
          ))}
          {bursts.map((b) => (
            <ParticleBurst key={b.id} x={b.x} y={b.y} isCrit={b.isCrit} />
          ))}
        </div>
      </button>

      <StatsPanel state={state} />

      <div className={styles.sectionTabs}>
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            type="button"
            className={`${styles.sectionTab} ${section === s.id ? styles.sectionTabActive : ''}`}
            onClick={() => setSection(s.id)}
          >
            <span className={styles.sectionIcon}>{s.icon}</span>
            <span>{s.label}</span>
          </button>
        ))}
      </div>

      <div className={styles.upgrades}>
        {renderSection()}
      </div>

      {statsOpen && <StatsModal state={state} onClose={() => setStatsOpen(false)} />}
    </div>
  )
}
