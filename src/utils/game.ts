import {
  DIFFICULTY_SETTINGS,
  createEmptyBoard,
  hasWon,
  revealAt,
  toggleFlag,
} from './minesweeper';
import type { Board, Difficulty, Position } from './minesweeper';

export type GameStatus = 'idle' | 'playing' | 'won' | 'lost';

export interface GameSession {
  id: string;
  board: Board;
  difficulty: Difficulty;
  elapsedMs: number;
  lastPlayed: number;
  createdAt: number;
  gameStatus: GameStatus;
  paused: boolean;
}

export type GameModal =
  | { kind: 'difficulty' }
  | { kind: 'history' }
  | { kind: 'delete'; id: string }
  | { kind: 'delete-others' };

export interface GameState {
  history: GameSession[];
  modal: GameModal | null;
  runningSince: number | null;
  visible: boolean;
}

export type GameAction =
  | { type: 'reveal'; id: string; position: Position; initialBoard?: Board }
  | { type: 'flag'; id: string; position: Position }
  | { type: 'pause' }
  | { type: 'modal'; modal: GameModal | null }
  | { type: 'new'; session: GameSession }
  | { type: 'load'; id: string }
  | { type: 'delete'; id: string; fallback: GameSession }
  | { type: 'delete-others' }
  | { type: 'visibility'; visible: boolean }
  | { type: 'tick' };

export type TimedAction = GameAction & { now: number; wallTime: number };

export function createSession(difficulty: Difficulty): GameSession {
  const { rows, cols } = DIFFICULTY_SETTINGS[difficulty];
  const date = Date.now();
  return {
    id: Array.from(crypto.getRandomValues(new Uint32Array(4)), value => value.toString(16).padStart(8, '0')).join(''),
    board: createEmptyBoard(rows, cols),
    difficulty,
    elapsedMs: 0,
    createdAt: date,
    lastPlayed: date,
    gameStatus: 'idle',
    paused: false,
  };
}

function canRun(game: GameSession, modal: GameModal | null): boolean {
  return game.gameStatus === 'playing' && !game.paused && modal === null;
}

export function startState(history: GameSession[], now: number, visible: boolean): GameState {
  return { history, modal: null, visible, runningSince: visible && canRun(history[0], null) ? now : null };
}

export function advanceClock(state: GameState, now: number): GameState {
  const start = state.runningSince;
  if (start === null || now <= start) return state;
  const [active, ...previous] = state.history;
  return {
    ...state,
    history: [{ ...active, elapsedMs: active.elapsedMs + now - start }, ...previous],
    runningSince: now,
  };
}

export function updateGame(state: GameState, action: TimedAction): GameState {
  if (action.type === 'tick') {
    const start = state.runningSince;
    const elapsed = state.history[0].elapsedMs;
    if (start === null || Math.floor((elapsed + action.now - start) / 1000) === Math.floor(elapsed / 1000)) {
      return state;
    }
    return advanceClock(state, action.now);
  }

  const advanced = advanceClock(state, action.now);
  let history = advanced.history;
  let modal = advanced.modal;
  let visible = advanced.visible;
  const [active, ...previous] = history;

  function replaceActive(session: GameSession) {
    history = [{ ...session, lastPlayed: action.wallTime }, ...previous];
  }

  switch (action.type) {
    case 'reveal':
    case 'flag': {
      if (action.id !== active.id || modal || active.paused ||
        active.gameStatus === 'lost' || active.gameStatus === 'won') break;
      const [row, col] = action.position;
      const cell = active.board[row]?.[col];
      if (!cell) break;
      if (action.type === 'flag') {
        const board = toggleFlag(active.board, action.position);
        if (board !== active.board) replaceActive({ ...active, board });
        break;
      }
      if (cell.isFlagged) break;

      const source = active.gameStatus === 'idle' ? action.initialBoard : active.board;
      if (!source) break;
      const result = revealAt(source, action.position);
      if (result.board === active.board) break;
      const gameStatus = result.hitMine ? 'lost' : hasWon(result.board) ? 'won' : 'playing';
      replaceActive({ ...active, board: result.board, gameStatus });
      break;
    }
    case 'pause':
      if (active.gameStatus === 'playing' && !modal) replaceActive({ ...active, paused: !active.paused });
      break;
    case 'modal':
      modal = action.modal;
      break;
    case 'new':
      history = [action.session, ...history];
      modal = null;
      break;
    case 'load': {
      const selected = history.find(session => session.id === action.id);
      if (selected) {
        if (selected !== active) {
          history = [
            { ...selected, lastPlayed: action.wallTime },
            ...history.filter(session => session.id !== action.id),
          ];
        }
        modal = null;
      }
      break;
    }
    case 'delete':
      history = history.filter(session => session.id !== action.id);
      if (history.length === 0) history = [action.fallback];
      modal = { kind: 'history' };
      break;
    case 'visibility':
      visible = action.visible;
      break;
    case 'delete-others':
      history = [active];
      modal = { kind: 'history' };
      break;
  }

  return {
    history,
    modal,
    visible,
    runningSince: visible && canRun(history[0], modal) ? Math.max(action.now, state.runningSince ?? 0) : null,
  };
}

export function formatTime(milliseconds: number): string {
  const seconds = Math.floor(milliseconds / 1000);
  return `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
}
