export const STORAGE_KEY = 'snake-best'
export const STATE_VERSION = 1

export const GRID_SIZE = 20

export const START_SPEED_MS = 150
export const MIN_SPEED_MS = 60
export const SPEED_STEP_MS = 2

export const DIRECTIONS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
}

export const OPPOSITE = {
  up: 'down',
  down: 'up',
  left: 'right',
  right: 'left',
}

export const getSpeedForScore = (score) =>
  Math.max(MIN_SPEED_MS, START_SPEED_MS - score * SPEED_STEP_MS)

export const createInitialSnake = () => {
  const cx = Math.floor(GRID_SIZE / 2)
  const cy = Math.floor(GRID_SIZE / 2)
  return [
    { x: cx, y: cy },
    { x: cx - 1, y: cy },
    { x: cx - 2, y: cy },
  ]
}

export const randomFood = (snake) => {
  const occupied = new Set(snake.map((s) => `${s.x},${s.y}`))
  const free = []
  for (let x = 0; x < GRID_SIZE; x++) {
    for (let y = 0; y < GRID_SIZE; y++) {
      if (!occupied.has(`${x},${y}`)) free.push({ x, y })
    }
  }
  if (free.length === 0) return null
  return free[Math.floor(Math.random() * free.length)]
}

export const wrapPosition = ({ x, y }) => ({
  x: (x + GRID_SIZE) % GRID_SIZE,
  y: (y + GRID_SIZE) % GRID_SIZE,
})

export const gameConfig = {
  slug: 'snake',
  route: '/games/snake',
  title: 'Змейка',
  description: 'Классическая змейка: собирай яблоки, расти и не врезайся в себя.',
  icon: '🐍',
}
