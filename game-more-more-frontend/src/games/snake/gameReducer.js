import {
  DIRECTIONS,
  OPPOSITE,
  getSpeedForScore,
  createInitialSnake,
  randomFood,
  wrapPosition,
} from './gameConfig.js'

export const initialState = {
  snake: [],
  food: null,
  dir: 'right',
  queue: [],
  score: 0,
  bestScore: 0,
  status: 'idle', // idle | playing | paused | gameover
  speedMs: 0,
}

export function gameReducer(state, action) {
  switch (action.type) {
    case 'LOAD_BEST': {
      return { ...state, bestScore: action.bestScore ?? 0 }
    }

    case 'START': {
      const snake = createInitialSnake()
      const food = randomFood(snake)
      return {
        ...state,
        snake,
        food,
        dir: 'right',
        queue: [],
        score: 0,
        status: 'playing',
        speedMs: getSpeedForScore(0),
      }
    }

    case 'TURN': {
      if (state.status !== 'playing') return state
      const nextDir = action.dir
      if (!DIRECTIONS[nextDir]) return state

      const lastDir = state.queue.length > 0
        ? state.queue[state.queue.length - 1]
        : state.dir

      if (nextDir === lastDir) return state
      if (nextDir === OPPOSITE[lastDir]) return state

      return { ...state, queue: [...state.queue, nextDir] }
    }

    case 'STEP': {
      if (state.status !== 'playing') return state
      if (!state.snake.length || !state.food) return state

      let dir = state.dir
      let queue = state.queue
      if (queue.length > 0) {
        dir = queue[0]
        queue = queue.slice(1)
      }

      const head = state.snake[0]
      const move = DIRECTIONS[dir]
      const newHeadRaw = { x: head.x + move.x, y: head.y + move.y }
      const newHead = wrapPosition(newHeadRaw)

      const willEat = newHead.x === state.food.x && newHead.y === state.food.y

      const body = willEat ? state.snake : state.snake.slice(0, -1)
      const collision = body.some((s) => s.x === newHead.x && s.y === newHead.y)

      if (collision) {
        return {
          ...state,
          dir,
          queue: [],
          status: 'gameover',
          bestScore: Math.max(state.bestScore, state.score),
        }
      }

      const newSnake = [newHead, ...body]
      const newScore = willEat ? state.score + 1 : state.score
      const newFood = willEat ? randomFood(newSnake) : state.food

      if (!newFood) {
        return {
          ...state,
          snake: newSnake,
          food: null,
          dir,
          queue,
          score: newScore,
          status: 'gameover',
          bestScore: Math.max(state.bestScore, newScore),
        }
      }

      return {
        ...state,
        snake: newSnake,
        food: newFood,
        dir,
        queue,
        score: newScore,
        speedMs: willEat ? getSpeedForScore(newScore) : state.speedMs,
      }
    }

    case 'PAUSE': {
      if (state.status !== 'playing') return state
      return { ...state, status: 'paused' }
    }

    case 'RESUME': {
      if (state.status !== 'paused') return state
      return { ...state, status: 'playing' }
    }

    case 'TOGGLE_PAUSE': {
      if (state.status === 'playing') return { ...state, status: 'paused' }
      if (state.status === 'paused') return { ...state, status: 'playing' }
      return state
    }

    case 'RESTART': {
      return {
        ...state,
        snake: createInitialSnake(),
        food: null,
        dir: 'right',
        queue: [],
        score: 0,
        status: 'idle',
        speedMs: 0,
      }
    }

    default:
      return state
  }
}
