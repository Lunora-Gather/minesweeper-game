import { DIFFICULTY_SETTINGS, hasWon, neighbors, revealMines } from './minesweeper';
import type { Board, CellData, Difficulty } from './minesweeper';
import type { GameSession, GameStatus } from './game';

export const HISTORY_KEY = 'minesweeper_history';
export const THEME_KEY = 'minesweeper_darkmode';

type StorageAccess = () => Pick<Storage, 'getItem' | 'setItem'>;
const browserStorage: StorageAccess = () => window.localStorage;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isDifficulty(value: unknown): value is Difficulty {
  return value === 'easy' || value === 'medium' || value === 'hard';
}

function isStatus(value: unknown): value is GameStatus {
  return value === 'idle' || value === 'playing' || value === 'won' || value === 'lost';
}

function isNonnegativeNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER;
}

function isCell(value: unknown): value is CellData {
  return isRecord(value) && typeof value.isRevealed === 'boolean' && typeof value.isFlagged === 'boolean' &&
    (value.value === null || value.value === 'mine' ||
      (isNonnegativeNumber(value.value) && Number.isInteger(value.value) && value.value <= 8));
}

function validateBoard(value: unknown, difficulty: Difficulty, status: GameStatus): Board | null {
  const { rows, cols, mines } = DIFFICULTY_SETTINGS[difficulty];
  if (!Array.isArray(value) || value.length !== rows ||
      !value.every(row => Array.isArray(row) && row.length === cols && row.every(isCell))) return null;

  const board = value as Board;
  const cells = board.flat();
  if (status === 'idle') {
    return cells.every(cell => cell.value === null && !cell.isRevealed) ? board : null;
  }

  let mineCount = 0;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const cell = board[row][col];
      if (cell.value === 'mine') {
        mineCount++;
        if (cell.isRevealed && status !== 'lost') return null;
      } else {
        const adjacentMines = neighbors(board, [row, col]).filter(([r, c]) => board[r][c].value === 'mine').length;
        if (cell.value !== adjacentMines || (cell.isRevealed && cell.isFlagged)) return null;
      }
    }
  }
  if (mineCount !== mines || (status === 'won' && !hasWon(board))) return null;
  return status === 'lost' ? revealMines(board) : board;
}

function parseSession(value: unknown): GameSession | null {
  if (!isRecord(value) || typeof value.id !== 'string' || !value.id ||
      !isDifficulty(value.difficulty) || !isStatus(value.gameStatus) ||
      !isNonnegativeNumber(value.createdAt) || !isNonnegativeNumber(value.lastPlayed) ||
      value.createdAt > 8.64e15 || value.lastPlayed > 8.64e15) return null;

  const board = validateBoard(value.board, value.difficulty, value.gameStatus);
  const elapsedMs = value.elapsedMs ?? (isNonnegativeNumber(value.timer) ? value.timer * 1000 : null);
  if (!board || !isNonnegativeNumber(elapsedMs)) return null;
  const gameStatus = value.gameStatus === 'playing' && hasWon(board) ? 'won' : value.gameStatus;

  return {
    id: value.id,
    board,
    difficulty: value.difficulty,
    elapsedMs,
    createdAt: value.createdAt,
    lastPlayed: value.lastPlayed,
    gameStatus,
    paused: gameStatus === 'playing' && value.paused === true,
  };
}

export function readHistory(getStorage: StorageAccess = browserStorage) {
  let raw: string | null = null;
  try {
    raw = getStorage().getItem(HISTORY_KEY);
  } catch {
    return { raw, history: [], notice: 'Local storage is unavailable. New progress may only be kept in this tab.' };
  }

  if (raw === null) return { raw, history: [], notice: '' };

  try {
    const records: unknown = JSON.parse(raw);
    if (!Array.isArray(records)) throw new Error('Expected a list of games');

    const history: GameSession[] = [];
    const ids = new Set<string>();
    for (const record of records) {
      const session = parseSession(record);
      if (session && !ids.has(session.id)) {
        ids.add(session.id);
        history.push(session);
      }
    }

    // Legacy records were stored in creation order. New records keep the active game first.
    if (isRecord(records[0]) && !('elapsedMs' in records[0])) {
      history.sort((a, b) => b.lastPlayed - a.lastPlayed);
    }
    return {
      raw,
      history,
      notice: history.length < records.length ? 'Some saved games could not be restored.' : '',
    };
  } catch {
    return { raw, history: [], notice: 'Saved games could not be read. A new game is ready.' };
  }
}

export function saveHistory(history: GameSession[], expected: string | null, getStorage: StorageAccess = browserStorage) {
  try {
    const storage = getStorage();
    const current = storage.getItem(HISTORY_KEY);
    if (current !== expected) {
      return { raw: expected, notice: 'Saved games changed in another tab. Reload to use that tab’s saved games.' };
    }
    const raw = JSON.stringify(history);
    if (raw !== current) storage.setItem(HISTORY_KEY, raw);
    return { raw, notice: '' };
  } catch {
    return { raw: expected, notice: 'Progress could not be saved. You can keep playing in this tab.' };
  }
}

export function readTheme(): boolean {
  try {
    return browserStorage().getItem(THEME_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveTheme(dark: boolean) {
  try {
    browserStorage().setItem(THEME_KEY, String(dark));
  } catch {
    // The theme still applies in the current tab.
  }
}
