import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import {
  blockBlastReducer,
  canPlace,
  hasAnyMove,
  initialBlockBlastState,
} from './gameReducer.js'
import { BLOCK_BLAST_CONFIG as CFG } from './gameConfig.js'
import styles from './BlockBlast.module.scss'

const BOARD_SIZE = CFG.boardSize
const PREVIEW_CELL = 14

function isValidShape(shape) {
  if (
    !shape ||
    typeof shape.id !== 'string' ||
    !Number.isInteger(shape.width) ||
    !Number.isInteger(shape.height) ||
    shape.width < 1 ||
    shape.height < 1 ||
    shape.width > BOARD_SIZE ||
    shape.height > BOARD_SIZE ||
    !Array.isArray(shape.cells) ||
    shape.cells.length === 0
  ) {
    return false
  }

  const cellsAreValid = shape.cells.every(
    (cell) =>
      Array.isArray(cell) &&
      cell.length === 2 &&
      Number.isInteger(cell[0]) &&
      Number.isInteger(cell[1]) &&
      cell[0] >= 0 &&
      cell[1] >= 0 &&
      cell[0] < shape.height &&
      cell[1] < shape.width,
  )

  if (!cellsAreValid) return false

  // bounding box должен быть заполнен ровно: иначе превью, призрак
  // и якорь захвата разъедутся с реальными клетками.
  const maxRow = Math.max(...shape.cells.map(([row]) => row))
  const maxCol = Math.max(...shape.cells.map(([, col]) => col))
  return maxRow === shape.height - 1 && maxCol === shape.width - 1
}

function isValidBoard(board) {
  return (
    Array.isArray(board) &&
    board.length === BOARD_SIZE &&
    board.every(
      (row) =>
        Array.isArray(row) &&
        row.length === BOARD_SIZE &&
        row.every((cell) => cell === null || typeof cell === 'string'),
    )
  )
}

function normalizeSave(parsed) {
  if (!parsed || !isValidBoard(parsed.board)) return null
  if (!Array.isArray(parsed.slots) || parsed.slots.length !== CFG.slotsCount) {
    return null
  }

  const slots = parsed.slots.map((slot, index) => {
    if (slot === null) return null
    if (!slot || !isValidShape(slot.shape)) return null
    return {
      uid:
        typeof slot.uid === 'string' && slot.uid.length > 0
          ? slot.uid
          : `restored-${index}`,
      shape: slot.shape,
    }
  })

  if (!slots.some((slot) => slot?.shape)) return null

  const board = parsed.board.map((row) =>
    row.map((cell) => (typeof cell === 'string' ? cell : null)),
  )
  const score = Number.isFinite(parsed.score)
    ? Math.max(0, Math.round(parsed.score))
    : 0
  const combo = Number.isInteger(parsed.combo) ? Math.max(0, parsed.combo) : 0
  const bestCombo = Number.isInteger(parsed.bestCombo)
    ? Math.max(combo, parsed.bestCombo)
    : combo

  return {
    board,
    slots,
    score,
    combo,
    bestCombo,
    status:
      parsed.status === 'gameover' || !hasAnyMove(board, slots)
        ? 'gameover'
        : 'playing',
  }
}

function loadSave() {
  try {
    const raw = localStorage.getItem(CFG.storageKey)
    if (!raw) return null
    return normalizeSave(JSON.parse(raw))
  } catch {
    return null
  }
}

function persist(state) {
  try {
    localStorage.setItem(CFG.storageKey, JSON.stringify(state))
  } catch {
    // Приватный режим или переполненное хранилище: игра остаётся играбельной.
    return
  }
}

const colorFor = (id) => {
  const family = String(id ?? '').split('-')[0]
  return CFG.colors?.[family] ?? CFG.colors?.fallback ?? '#7c3aed'
}

export default function BlockBlast() {
  const [state, dispatch] = useReducer(
    blockBlastReducer,
    undefined,
    () => loadSave() ?? initialBlockBlastState(),
  )
  const [drag, setDrag] = useState(null)
  const [hover, setHover] = useState(null)
  const boardRef = useRef(null)

  useEffect(() => {
    persist(state)
  }, [state])

  const getBoardGeometry = useCallback(() => {
    const board = boardRef.current
    if (!board) return null

    const rect = board.getBoundingClientRect()
    const computed = window.getComputedStyle(board)
    const padding = Number.parseFloat(computed.paddingLeft) || 0
    const gap = Number.parseFloat(computed.columnGap) || 0
    const cell =
      (rect.width - padding * 2 - gap * (BOARD_SIZE - 1)) / BOARD_SIZE

    if (!Number.isFinite(cell) || cell <= 0) return null
    return {
      originX: rect.left + padding,
      originY: rect.top + padding,
      cell,
      gap,
      pitch: cell + gap,
    }
  }, [])

  const getPlacement = useCallback(
    (shape, clientX, clientY) => {
      const geometry = getBoardGeometry()
      if (!geometry || !shape) return null

      // Привязываем к центру bounding box, а не к середине массива cells:
      // у несимметричных фигур это разные клетки.
      const anchorC = Math.floor(shape.width / 2)
      const anchorR = Math.floor(shape.height / 2)
      const col =
        Math.floor((clientX - geometry.originX) / geometry.pitch) - anchorC
      const row =
        Math.floor((clientY - geometry.originY) / geometry.pitch) - anchorR

      const ok =
        row >= 0 &&
        col >= 0 &&
        row + shape.height <= BOARD_SIZE &&
        col + shape.width <= BOARD_SIZE &&
        canPlace(state.board, shape, row, col)

      return { ...geometry, row, col, ok }
    },
    [getBoardGeometry, state.board],
  )

  const updateHover = useCallback(
    (shape, clientX, clientY) => {
      if (!shape) {
        setHover(null)
        return
      }
      setHover(getPlacement(shape, clientX, clientY))
    },
    [getPlacement],
  )

  const onSlotPointerDown = (event, slotIndex) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return

    const slot = state.slots[slotIndex]
    if (!slot?.shape || state.status !== 'playing') return

    // Не даём браузеру начать выделение текста/нативный drag.
    event.preventDefault()
    setDrag({
      slotIndex,
      shape: slot.shape,
      pointerId: event.pointerId,
    })
    setHover(getPlacement(slot.shape, event.clientX, event.clientY))
  }

  useEffect(() => {
    if (!drag) return undefined

    const { pointerId, shape } = drag

    const handleMove = (event) => {
      if (event.pointerId !== pointerId) return
      updateHover(shape, event.clientX, event.clientY)
      event.preventDefault()
    }

    const handleUp = (event) => {
      if (event.pointerId !== pointerId) return

      const placement = getPlacement(shape, event.clientX, event.clientY)
      if (placement?.ok && state.status === 'playing') {
        dispatch({
          type: 'PLACE_SHAPE',
          slotIndex: drag.slotIndex,
          row: placement.row,
          col: placement.col,
        })
      }
      setDrag(null)
      setHover(null)
    }

    const cancelDrag = () => {
      setDrag(null)
      setHover(null)
    }

    const handleCancel = (event) => {
      if (event.pointerId !== pointerId) return
      cancelDrag()
    }

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') cancelDrag()
    }

    window.addEventListener('pointermove', handleMove, { passive: false })
    window.addEventListener('pointerup', handleUp)
    window.addEventListener('pointercancel', handleCancel)
    window.addEventListener('blur', cancelDrag)
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerup', handleUp)
      window.removeEventListener('pointercancel', handleCancel)
      window.removeEventListener('blur', cancelDrag)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [drag, getPlacement, state.status, updateHover])

  const ghostVisible = Boolean(
    drag &&
      hover &&
      hover.row >= 0 &&
      hover.col >= 0 &&
      hover.row + drag.shape.height <= BOARD_SIZE &&
      hover.col + drag.shape.width <= BOARD_SIZE,
  )

  const ghostStyle = ghostVisible
    ? {
        left: hover.originX + hover.col * hover.pitch,
        top: hover.originY + hover.row * hover.pitch,
        gridTemplateColumns: `repeat(${drag.shape.width}, ${hover.cell}px)`,
        gridTemplateRows: `repeat(${drag.shape.height}, ${hover.cell}px)`,
        gap: `${hover.gap}px`,
      }
    : null

  return (
    <div className={styles.wrap}>
      <div className={styles.header}>
        <div className={styles.score}>
          <span>Счёт</span>
          <strong>{state.score}</strong>
        </div>
        <div className={styles.combo}>Комбо: {state.combo}</div>
      </div>

      <p className={styles.hintText}>Перетащи фигуру на поле</p>

      <div className={styles.board} ref={boardRef}>
        {state.board.map((rowArr, r) =>
          rowArr.map((cell, c) => {
            const isHover =
              hover &&
              hover.row >= 0 &&
              hover.col >= 0 &&
              drag &&
              drag.shape.cells.some(
                ([dr, dc]) => r === hover.row + dr && c === hover.col + dc,
              )

            const cls = [
              styles.cell,
              cell ? styles.filled : '',
              isHover
                ? hover.ok
                  ? styles.hoverOk
                  : styles.hoverBad
                : '',
            ]
              .filter(Boolean)
              .join(' ')

            return (
              <div
                key={`${r}-${c}`}
                className={cls}
                style={cell ? { '--cell-color': colorFor(cell) } : undefined}
              />
            )
          }),
        )}
      </div>

      <div className={styles.slots}>
        {state.slots.map((slot, index) => (
          <div
            key={slot?.uid ?? `empty-${index}`}
            className={[
              styles.slot,
              !slot ? styles.empty : '',
              drag?.slotIndex === index ? styles.dragging : '',
            ]
              .filter(Boolean)
              .join(' ')}
            onPointerDown={(event) => onSlotPointerDown(event, index)}
          >
            {slot && (
              <div
                className={styles.preview}
                style={{
                  gridTemplateColumns: `repeat(${slot.shape.width}, ${PREVIEW_CELL}px)`,
                  gridTemplateRows: `repeat(${slot.shape.height}, ${PREVIEW_CELL}px)`,
                }}
              >
                {Array.from({
                  length: slot.shape.width * slot.shape.height,
                }).map((_, index) => {
                  const r = Math.floor(index / slot.shape.width)
                  const c = index % slot.shape.width
                  const on = slot.shape.cells.some(
                    ([dr, dc]) => dr === r && dc === c,
                  )
                  return (
                    <div
                      key={index}
                      className={[
                        styles.previewCell,
                        on ? styles.on : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      style={
                        on
                          ? { '--cell-color': colorFor(slot.shape.id) }
                          : undefined
                      }
                    />
                  )
                })}
              </div>
            )}
          </div>
        ))}
      </div>

      {ghostStyle && (
        <div
          className={[styles.ghost, hover.ok ? '' : styles.ghostBad]
            .filter(Boolean)
            .join(' ')}
          style={ghostStyle}
          aria-hidden="true"
        >
          {Array.from({
            length: drag.shape.width * drag.shape.height,
          }).map((_, index) => {
            const r = Math.floor(index / drag.shape.width)
            const c = index % drag.shape.width
            const on = drag.shape.cells.some(
              ([dr, dc]) => dr === r && dc === c,
            )
            return (
              <div
                key={index}
                className={styles.ghostCell}
                style={{
                  visibility: on ? 'visible' : 'hidden',
                  gridColumn: c + 1,
                  gridRow: r + 1,
                  '--cell-color': colorFor(drag.shape.id),
                }}
              />
            )
          })}
        </div>
      )}

      {state.status === 'gameover' && (
        <div className={styles.overlay}>
          <div className={styles.modal} role="dialog" aria-modal="true">
            <h2>Игра окончена</h2>
            <p>Счёт: {state.score}</p>
            <p>Лучшее комбо: {state.bestCombo}</p>
            <button
              className={styles.restart}
              type="button"
              onClick={() => dispatch({ type: 'RESTART' })}
            >
              Играть снова
            </button>
          </div>
        </div>
      )}
    </div>
  )
}