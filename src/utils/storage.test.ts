import { describe, expect, it } from 'vitest';
import { createSession } from './game';
import { createEmptyBoard, initializeBoard, toggleFlag } from './minesweeper';
import { HISTORY_KEY, readHistory, saveHistory } from './storage';

function memoryStorage(initial: string | null) {
  let raw = initial;
  return {
    getItem: (key: string) => key === HISTORY_KEY ? raw : null,
    setItem: (_: string, value: string) => { raw = value; },
  };
}

describe('save handling', () => {
  it('recovers valid legacy games in last-played order while filtering broken and duplicate records', () => {
    const fresh = createSession('easy');
    const older = { ...fresh, timer: 0, elapsedMs: undefined, id: 'older', lastPlayed: 1000 };
    const current = {
      ...older,
      id: 'current',
      timer: 12,
      lastPlayed: 2000,
      gameStatus: 'playing',
      minesLeft: 77,
      board: initializeBoard(toggleFlag(createEmptyBoard(9, 9), [0, 0]), 10, [4, 4]),
    };
    const invalid = { ...older, id: 'bad-board', board: [[]] };
    const wrongStatus = { ...current, id: 'bad-status', gameStatus: 'won' };
    const raw = JSON.stringify([older, null, invalid, wrongStatus, current, older]);
    const result = readHistory(() => memoryStorage(raw));
    expect(result.notice).toMatch(/Some saved games/);
    expect(result.history.map(game => game.id)).toEqual(['current', 'older']);
    expect(result.history[0].elapsedMs).toBe(12000);
    expect(result.history[0].board[0][0].isFlagged).toBe(true);
    expect(result.raw).toBe(raw);
  });

  it('keeps unreadable data available and falls back when storage access is blocked', () => {
    const raw = '{broken';
    expect(readHistory(() => memoryStorage(raw))).toMatchObject({ history: [], raw, notice: expect.any(String) });
    expect(readHistory(() => { throw new Error('blocked'); })).toMatchObject({ history: [], raw: null });
  });

  it('round-trips a paused current game and preserves active order', () => {
    const storage = memoryStorage(null);
    const current = { ...createSession('medium'), elapsedMs: 11250, gameStatus: 'playing' as const, paused: true };
    current.board = initializeBoard(current.board, 40, [4, 4]);
    const history = [current, { ...createSession('easy'), lastPlayed: current.lastPlayed + 50 }];
    expect(saveHistory(history, null, () => storage).notice).toBe('');
    expect(readHistory(() => storage).history).toEqual(history);
  });

  it('leaves the previous save intact when writes fail or another tab has changed the value', () => {
    const storage = memoryStorage('original');
    const history = [createSession('easy')];
    expect(saveHistory(history, 'stale', () => storage).notice).toMatch(/another tab/);
    expect(storage.getItem(HISTORY_KEY)).toBe('original');
    const rejected = { ...storage, setItem() { throw new Error('quota'); } };
    expect(saveHistory(history, 'original', () => rejected).notice).toMatch(/could not be saved/);
    expect(storage.getItem(HISTORY_KEY)).toBe('original');
    expect(saveHistory(history, 'original', () => storage).notice).toBe('');
  });
});
