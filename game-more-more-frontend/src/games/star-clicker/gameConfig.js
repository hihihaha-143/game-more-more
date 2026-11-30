export const STORAGE_KEY = 'star-clicker-state'
export const STATE_VERSION = 2

export const INITIAL_STATE = {
  // v1
  stars: 0,
  totalEarned: 0,
  clickLevel: 0,
  passiveLevel: 0,
  multiplierLevel: 0,
  // v2
  critLevel: 0,
  comboCount: 0,
  comboExpiresAt: 0,
  boostUntil: 0,
  boostMult: 1,
  autoclickLevel: 0,
  sunLevel: 0,
  moonLevel: 0,
  skin: 'default',
  ownedSkins: ['default'],
  // stats
  totalClicks: 0,
  totalCrits: 0,
  totalPurchases: 0,
  startedAt: 0,
}

// === prices / rates ===

export const CLICK_BASE_PRICE = 10
export const PASSIVE_BASE_PRICE = 25
export const MULTIPLIER_BASE_PRICE = 100

export const PRICE_GROWTH = 1.15

export const PASSIVE_BASE_RATE = 0.5
export const MULTIPLIER_STEP = 0.5

// === crit (v2) ===
export const CRIT_BASE_PRICE = 250
export const CRIT_CHANCE_BASE = 0.05
export const CRIT_CHANCE_STEP = 0.05
export const CRIT_CHANCE_MAX = 0.75
export const CRIT_MULT = 5

// === combo (v2) ===
export const COMBO_WINDOW_MS = 1200
export const COMBO_STEP = 0.1
export const COMBO_CAP = 10

// === boost (v2) ===
export const BOOST_DURATION_MS = 30_000
export const BOOST_MULT = 3
export const BOOST_BASE_PRICE = 500

// === autoclick (v2) ===
export const AUTOCLICK_BASE_PRICE = 400
export const AUTOCLICK_BASE_INTERVAL_MS = 3000
export const AUTOCLICK_INTERVAL_STEP_MS = 150
export const AUTOCLICK_MIN_INTERVAL_MS = 300

// === branches (v2) ===
export const SUN_BASE_PRICE = 300
export const MOON_BASE_PRICE = 300
export const BRANCH_STEP = 0.25
export const BRANCH_BALANCE_THRESHOLD = 3
export const BRANCH_BALANCE_BONUS = 0.5

// === helpers ===

export const getPrice = (basePrice, level) =>
  Math.ceil(basePrice * Math.pow(PRICE_GROWTH, level))

export const getCritChance = (state) =>
  Math.min(CRIT_CHANCE_BASE + state.critLevel * CRIT_CHANCE_STEP, CRIT_CHANCE_MAX)

export const getComboMult = (state) => {
  if (!state.comboCount || state.comboExpiresAt <= Date.now()) return 1
  const steps = Math.min(state.comboCount, COMBO_CAP)
  return 1 + steps * COMBO_STEP
}

export const getBoostMult = (state) =>
  state.boostUntil > Date.now() ? state.boostMult || BOOST_MULT : 1

export const getSunMult = (state) => 1 + state.sunLevel * BRANCH_STEP
export const getMoonMult = (state) => 1 + state.moonLevel * BRANCH_STEP

export const getBranchBalanceBonus = (state) => {
  if (state.sunLevel >= BRANCH_BALANCE_THRESHOLD && state.moonLevel >= BRANCH_BALANCE_THRESHOLD) {
    return BRANCH_BALANCE_BONUS
  }
  return 0
}

export const getMultiplier = (state) =>
  (1 + state.multiplierLevel * MULTIPLIER_STEP) *
  getBoostMult(state) *
  (1 + getBranchBalanceBonus(state))

export const getClickPower = (state) => {
  const base = 1 + state.clickLevel
  const sun = getSunMult(state)
  const combo = getComboMult(state)
  return base * getMultiplier(state) * sun * combo
}

export const getPassivePower = (state) => {
  const base = state.passiveLevel * PASSIVE_BASE_RATE
  const moon = getMoonMult(state)
  return base * getMultiplier(state) * moon
}

export const getTickGain = (state, deltaMs) =>
  getPassivePower(state) * (deltaMs / 1000)

export const getAutoclickInterval = (state) =>
  Math.max(
    AUTOCLICK_MIN_INTERVAL_MS,
    AUTOCLICK_BASE_INTERVAL_MS - state.autoclickLevel * AUTOCLICK_INTERVAL_STEP_MS
  )

// === migration ===

export const migrateState = (raw) => {
  if (!raw || typeof raw !== 'object') return null
  const version = raw.__v || 1
  const merged = { ...INITIAL_STATE, ...raw }
  if (version < 2) {
    merged.startedAt = merged.startedAt || Date.now()
  }
  merged.__v = STATE_VERSION
  return merged
}

export const gameConfig = {
  slug: 'star-clicker',
  route: '/games/star-clicker',
  title: 'Кликер звёздочек',
  description: 'Кликай по звезде, копи на апгрейды и наблюдай, как растёт пассивный доход.',
  icon: '⭐',
}

// === golden star (v2) ===
export const GOLDEN_MIN_SPAWN_MS = 30_000
export const GOLDEN_MAX_SPAWN_MS = 90_000
export const GOLDEN_TTL_MS = 6_000
export const GOLDEN_REWARD_MULT = 50

export const getGoldenReward = (state) =>
  Math.max(10, Math.floor(getClickPower(state) * GOLDEN_REWARD_MULT))

export const rollGoldenSpawnDelay = () =>
  GOLDEN_MIN_SPAWN_MS + Math.random() * (GOLDEN_MAX_SPAWN_MS - GOLDEN_MIN_SPAWN_MS)

// === batch / preview (v2) ===
export const BATCH_SIZE = 10

/** Суммарная стоимость покупки count уровней начиная с level */
export const getBatchPrice = (basePrice, level, count) => {
  let total = 0
  for (let i = 0; i < count; i++) {
    total += getPrice(basePrice, level + i)
  }
  return total
}

/** Максимум, сколько уровней можно купить на текущие звёзды */
export const getMaxAffordable = (basePrice, level, stars) => {
  let total = 0
  let count = 0
  while (true) {
    const next = getPrice(basePrice, level + count)
    if (total + next > stars) break
    total += next
    count++
    if (count > 1000) break
  }
  return count
}

/** Превью: как изменится эффект при покупке +1 уровня */
export const getPreviewDelta = (state, upgrade) => {
  const levelKey = upgrade.levelKey
  if (!levelKey) return null

  const before = { ...state }
  const after = { ...state, [levelKey]: (state[levelKey] ?? 0) + 1 }

  switch (upgrade.id) {
    case 'click':
      return {
        label: 'Сила клика',
        before: getClickPower(before),
        after: getClickPower(after),
        unit: '/клик',
      }
    case 'crit':
      return {
        label: 'Шанс крита',
        before: getCritChance(before) * 100,
        after: getCritChance(after) * 100,
        unit: '%',
      }
    case 'passive':
      return {
        label: 'Пассив',
        before: getPassivePower(before),
        after: getPassivePower(after),
        unit: '/сек',
      }
    case 'multiplier':
      return {
        label: 'Множитель',
        before: getMultiplier(before),
        after: getMultiplier(after),
        unit: '×',
      }
    case 'autoclick': {
      const b = getAutoclickInterval(before)
      const a = getAutoclickInterval(after)
      if (b === a) return null
      return {
        label: 'Интервал',
        before: b / 1000,
        after: a / 1000,
        unit: 'сек',
        invert: true,
      }
    }
    case 'sun':
      return {
        label: 'Клик (солнце)',
        before: getClickPower(before),
        after: getClickPower(after),
        unit: '/клик',
      }
    case 'moon':
      return {
        label: 'Пассив (луна)',
        before: getPassivePower(before),
        after: getPassivePower(after),
        unit: '/сек',
      }
    default:
      return null
  }
}
