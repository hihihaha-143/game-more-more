import {
  INITIAL_STATE,
  CRIT_MULT,
  COMBO_WINDOW_MS,
  BOOST_DURATION_MS,
  BOOST_MULT,
  GOLDEN_TTL_MS,
  getClickPower,
  getTickGain,
  getPrice,
  getBatchPrice,
  getCritChance,
  getGoldenReward,
} from './gameConfig.js'
import { UPGRADES } from './data/upgrades.js'
import { SKINS } from './data/skins.js'

const upgradeById = Object.fromEntries(UPGRADES.map((u) => [u.id, u]))
const skinById = Object.fromEntries(SKINS.map((s) => [s.id, s]))

export const initialState = { ...INITIAL_STATE, golden: null }

export function gameReducer(state, action) {
  switch (action.type) {
    case 'LOAD': {
      if (!action.payload) return state
      return {
        ...initialState,
        ...action.payload,
        ownedSkins: action.payload.ownedSkins?.length ? action.payload.ownedSkins : ['default'],
        golden: null,
      }
    }

    case 'CLICK': {
      const now = Date.now()
      const comboActive = state.comboExpiresAt > now
      const newComboCount = comboActive ? state.comboCount + 1 : 1
      const comboExpiresAt = now + COMBO_WINDOW_MS
      const isCrit = Math.random() < getCritChance(state)
      const baseGain = getClickPower({ ...state, comboCount: newComboCount, comboExpiresAt })
      const gain = isCrit ? baseGain * CRIT_MULT : baseGain

      return {
        ...state,
        stars: state.stars + gain,
        totalEarned: state.totalEarned + gain,
        totalClicks: state.totalClicks + 1,
        totalCrits: state.totalCrits + (isCrit ? 1 : 0),
        comboCount: newComboCount,
        comboExpiresAt,
        __lastClick: { isCrit, gain, at: now },
      }
    }

    case 'AUTOCLICK': {
      const gain = getClickPower(state)
      if (gain <= 0) return state
      return {
        ...state,
        stars: state.stars + gain,
        totalEarned: state.totalEarned + gain,
        __lastAutoclick: { gain, at: Date.now() },
      }
    }

    case 'TICK': {
      const now = Date.now()
      const gain = getTickGain(state, action.deltaMs)
      const comboExpired = state.comboExpiresAt > 0 && state.comboExpiresAt <= now
      const boostExpired = state.boostUntil > 0 && state.boostUntil <= now
      const goldenExpired = state.golden && state.golden.expiresAt <= now

      if (gain <= 0 && !comboExpired && !boostExpired && !goldenExpired) return state

      return {
        ...state,
        stars: state.stars + gain,
        totalEarned: state.totalEarned + gain,
        comboCount: comboExpired ? 0 : state.comboCount,
        comboExpiresAt: comboExpired ? 0 : state.comboExpiresAt,
        boostUntil: boostExpired ? 0 : state.boostUntil,
        boostMult: boostExpired ? 1 : state.boostMult,
        golden: goldenExpired ? null : state.golden,
      }
    }

    case 'BUY': {
      const upgrade = upgradeById[action.upgradeId]
      if (!upgrade) return state
      const level = state[upgrade.levelKey] ?? 0
      const price = getPrice(upgrade.basePrice, level)
      if (state.stars < price) return state
      return {
        ...state,
        stars: state.stars - price,
        [upgrade.levelKey]: level + 1,
        totalPurchases: state.totalPurchases + 1,
      }
    }

    case 'BUY_MULTI': {
      const upgrade = upgradeById[action.upgradeId]
      if (!upgrade) return state
      const level = state[upgrade.levelKey] ?? 0
      const count = Math.max(1, Math.min(action.count, 100))
      const total = getBatchPrice(upgrade.basePrice, level, count)
      if (state.stars < total) return state
      return {
        ...state,
        stars: state.stars - total,
        [upgrade.levelKey]: level + count,
        totalPurchases: state.totalPurchases + count,
      }
    }

    case 'BUY_BOOST': {
      if (state.stars < action.price) return state
      return {
        ...state,
        stars: state.stars - action.price,
        boostUntil: Date.now() + BOOST_DURATION_MS,
        boostMult: BOOST_MULT,
        totalPurchases: state.totalPurchases + 1,
      }
    }

    case 'SPAWN_GOLDEN': {
      if (state.golden) return state
      const reward = getGoldenReward(state)
      return {
        ...state,
        golden: {
          id: Date.now(),
          x: action.x,
          y: action.y,
          reward,
          expiresAt: Date.now() + GOLDEN_TTL_MS,
        },
      }
    }

    case 'COLLECT_GOLDEN': {
      if (!state.golden) return state
      const { reward } = state.golden
      return {
        ...state,
        stars: state.stars + reward,
        totalEarned: state.totalEarned + reward,
        golden: null,
        __lastGolden: { reward, at: Date.now() },
      }
    }

    case 'BUY_SKIN': {
      const skin = skinById[action.skinId]
      if (!skin) return state
      if (state.ownedSkins.includes(skin.id)) return state
      if (state.stars < skin.price) return state
      return {
        ...state,
        stars: state.stars - skin.price,
        ownedSkins: [...state.ownedSkins, skin.id],
        skin: skin.id,
        totalPurchases: state.totalPurchases + 1,
      }
    }

    case 'SET_SKIN': {
      if (!state.ownedSkins.includes(action.skin)) return state
      return { ...state, skin: action.skin }
    }

    default:
      return state
  }
}
