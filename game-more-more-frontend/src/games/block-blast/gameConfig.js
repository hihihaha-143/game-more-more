// Конфиг игры Block Blast.
// ВАЖНО: экспортируется под именем gameConfig — как у memory и troll-clicker,
// чтобы registry.js подхватывал игру единообразно.

export const gameConfig = {
  slug: 'block-blast',
  title: 'Блокбаст',
  description: 'Расставляй фигуры на поле 8×8 и очищай линии.',
  route: '/games/block-blast',
  icon: '🧱', // если не нужен — поставь null
};

// Отдельный технический конфиг: всё, что нужно самому компоненту.
export const BLOCK_BLAST_CONFIG = {
  boardSize: 8,
  slotsCount: 3,

  score: {
    perCell: 1,
    lineClear: 10,
    squareClear: 30,
    comboStep: 0.5,
  },

  storageKey: 'gbm:block-blast:save',

  colors: {
    line: '#f75d31',
    square: '#f4c430',
    L: '#4ade80',
    J: '#38bdf8',
    T: '#a78bfa',
    S: '#fb7185',
    Z: '#60a5fa',
    fallback: '#7c3aed',
  },
};
