export type CellValue = number | 'mine' | null;

export interface CellData {
  value: CellValue;
  isRevealed: boolean;
  isFlagged: boolean;
}

export type Board = CellData[][];
export type Position = [row: number, column: number];
export type Difficulty = 'easy' | 'medium' | 'hard';

export const DIFFICULTY_SETTINGS = {
  easy: { label: 'Easy', rows: 9, cols: 9, mines: 10 },
  medium: { label: 'Medium', rows: 16, cols: 16, mines: 40 },
  hard: { label: 'Hard', rows: 16, cols: 30, mines: 99 },
} as const;

export function difficultyLabel(difficulty: Difficulty): string {
  const { label, rows, cols, mines } = DIFFICULTY_SETTINGS[difficulty];
  return `${label} (${rows}×${cols}, ${mines} mines)`;
}

export function createEmptyBoard(rows: number, cols: number): Board {
  return Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => ({ value: null, isRevealed: false, isFlagged: false })),
  );
}

export function neighbors(board: Board, [row, col]: Position): Position[] {
  const result: Position[] = [];
  for (let r = Math.max(0, row - 1); r <= Math.min(board.length - 1, row + 1); r++) {
    for (let c = Math.max(0, col - 1); c <= Math.min(board[r].length - 1, col + 1); c++) {
      if (r !== row || c !== col) result.push([r, c]);
    }
  }
  return result;
}

export function initializeBoard(board: Board, mines: number, [row, col]: Position): Board {
  const next = board.map(line => line.map(cell => ({ ...cell })));
  const available: Position[] = [];

  next.forEach((line, r) => line.forEach((_, c) => {
    if (Math.abs(r - row) > 1 || Math.abs(c - col) > 1) available.push([r, c]);
  }));

  for (let i = 0; i < mines; i++) {
    const j = i + Math.floor(Math.random() * (available.length - i));
    [available[i], available[j]] = [available[j], available[i]];
    const [r, c] = available[i];
    next[r][c].value = 'mine';
  }

  next.forEach((line, r) => line.forEach((cell, c) => {
    if (cell.value === 'mine') return;
    cell.value = neighbors(next, [r, c]).filter(([nr, nc]) => next[nr][nc].value === 'mine').length;
  }));
  return next;
}

export function revealMines(board: Board): Board {
  return board.map(row => row.some(cell => cell.value === 'mine' && !cell.isRevealed)
    ? row.map(cell => cell.value === 'mine' && !cell.isRevealed ? { ...cell, isRevealed: true } : cell)
    : row);
}

export function revealAt(board: Board, [row, col]: Position): { board: Board; hitMine: boolean } {
  const cell = board[row][col];
  const unchanged = { board, hitMine: false };
  if (cell.isFlagged) return unchanged;

  let targets: Position[] = [[row, col]];
  if (cell.isRevealed) {
    if (!cell.value || cell.value === 'mine') return unchanged;
    const adjacent = neighbors(board, [row, col]);
    const flags = adjacent.filter(([r, c]) => board[r][c].isFlagged).length;
    if (flags !== cell.value) return unchanged;
    targets = adjacent.filter(([r, c]) => !board[r][c].isFlagged && !board[r][c].isRevealed);
  }

  if (targets.length === 0) return unchanged;
  if (targets.some(([r, c]) => board[r][c].value === 'mine')) {
    return { board: revealMines(board), hitMine: true };
  }

  const next = board.slice();
  const stack: Position[] = [];

  function reveal([r, c]: Position) {
    const current = next[r][c];
    if (current.isRevealed || current.isFlagged) return;

    if (next[r] === board[r]) next[r] = board[r].slice();
    next[r][c] = { ...current, isRevealed: true };
    if (current.value === 0) stack.push([r, c]);
  }

  targets.forEach(reveal);
  while (stack.length) {
    neighbors(next, stack.pop()!).forEach(reveal);
  }
  return { board: next, hitMine: false };
}

export function toggleFlag(board: Board, [row, col]: Position): Board {
  const cell = board[row][col];
  if (cell.isRevealed) return board;
  const next = board.slice();
  next[row] = board[row].slice();
  next[row][col] = { ...cell, isFlagged: !cell.isFlagged };
  return next;
}

export function hasWon(board: Board): boolean {
  return board.every(row => row.every(cell => cell.value === 'mine' || cell.isRevealed));
}

export function flagsPlaced(board: Board): number {
  return board.reduce((total, row) => total + row.filter(cell => cell.isFlagged).length, 0);
}
