import { SHAPES } from './data/shapes.js'
import { BLOCK_BLAST_CONFIG as CFG } from './gameConfig.js'

export const createEmptyBoard = (size = CFG.boardSize) =>
  Array.from({ length: size }, () => Array(size).fill(null))

const randomShape = () => SHAPES[Math.floor(Math.random() * SHAPES.length)]

export const drawSlots = (count = CFG.slotsCount) =>
  Array.from({ length: count }, () => ({
    uid: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    shape: randomShape(),
  }))

export const canPlace = (board, shape, row, col) => {
  if (!shape) return false
  for (const [dr, dc] of shape.cells) {
    const r = row + dr
    const c = col + dc
    if (r < 0 || c < 0 || r >= board.length || c >= board.length) return false
    if (board[r][c]) return false
  }
  return true
}

export const hasAnyMove = (board, slots) =>
  slots.some((slot) => {
    if (!slot?.shape) return false
    return board.some((_, r) =>
      board[r].some((__, c) => canPlace(board, slot.shape, r, c)),
    )
  })

const findFullRows = (board) =>
  board.reduce((rows, row, r) => (row.every(Boolean) ? [...rows, r] : rows), [])

const findFullCols = (board) => {
  const size = board.length
  const cols = []
  for (let c = 0; c < size; c += 1) {
    if (board.every((row) => row[c])) cols.push(c)
  }
  return cols
}

// Раньше проверялись только квадраты, выровненные по 0/3/6.
// Из-за этого 3×3, собранный, например, в строках 2–4, не очищался.
const findFullSquares = (board, squareSize = 3) => {
  const size = board.length
  const squares = []
  for (let br = 0; br <= size - squareSize; br += 1) {
    for (let bc = 0; bc <= size - squareSize; bc += 1) {
      let full = true
      for (let r = br; r < br + squareSize && full; r += 1) {
        for (let c = bc; c < bc + squareSize; c += 1) {
          if (!board[r][c]) {
            full = false
            break
          }
        }
      }
      if (full) squares.push([br, bc])
    }
  }
  return squares
}

const clearCells = (board, rows, cols, squares) => {
  const next = board.map((row) => [...row])
  rows.forEach((r) => next[r].fill(null))
  cols.forEach((c) => next.forEach((row) => (row[c] = null)))
  squares.forEach(([br, bc]) => {
    for (let r = br; r < br + 3; r += 1) {
      for (let c = bc; c < bc + 3; c += 1) next[r][c] = null
    }
  })
  return next
}

export const initialBlockBlastState = () => ({
  board: createEmptyBoard(),
  slots: drawSlots(),
  score: 0,
  combo: 0,
  bestCombo: 0,
  status: 'playing',
})

export function blockBlastReducer(state, action) {
  switch (action.type) {
    case 'PLACE_SHAPE': {
      const { slotIndex, row, col } = action
      const slot = state.slots[slotIndex]
      if (state.status !== 'playing' || !slot?.shape) return state
      if (!canPlace(state.board, slot.shape, row, col)) return state

      let board = state.board.map((r) => [...r])
      for (const [dr, dc] of slot.shape.cells) {
        board[row + dr][col + dc] = slot.shape.id
      }

      const rows = findFullRows(board)
      const cols = findFullCols(board)
      const squares = findFullSquares(board)
      const clearedCount = rows.length + cols.length + squares.length
      if (clearedCount > 0) board = clearCells(board, rows, cols, squares)

      const placedCells = slot.shape.cells.length
      const combo = clearedCount > 0 ? state.combo + 1 : 0
      const multiplier = 1 + CFG.score.comboStep * Math.max(0, combo - 1)

      // Линии и квадраты считаются отдельно. Раньше квадрат, попавший
      // в комбинацию с линией, ошибочно получал ещё и lineClear.
      let gained = placedCells * CFG.score.perCell
      gained += (rows.length + cols.length) * CFG.score.lineClear
      gained += squares.length * CFG.score.squareClear
      gained = Math.round(gained * multiplier)

      let slots = state.slots.map((s, i) => (i === slotIndex ? null : s))
      if (slots.every((s) => s === null)) slots = drawSlots()

      const status = hasAnyMove(board, slots) ? 'playing' : 'gameover'

      return {
        ...state,
        board,
        slots,
        score: state.score + gained,
        combo,
        bestCombo: Math.max(state.bestCombo, combo),
        status,
      }
    }

    case 'RESTART':
      return initialBlockBlastState()

    case 'HYDRATE':
      return action.state ?? state

    default:
      return state
  }
}