import { describe, expect, it } from 'vitest';
import { createSession, startState, updateGame } from './game';
import type { GameAction, GameState } from './game';
import { initializeBoard } from './minesweeper';

function step(state: GameState, action: GameAction, now: number) {
  return updateGame(state, { ...action, now, wallTime: now + 100000 });
}

function playingGame() {
  const session = createSession('easy');
  return {
    ...session,
    gameStatus: 'playing' as const,
    board: initializeBoard(session.board, 10, [0, 0]),
  };
}

describe('game lifecycle', () => {
  it('accumulates fractional play time across pauses without counting modal or background time', () => {
    const game = playingGame();
    let state = startState([game], 0, true);
    state = step(state, { type: 'pause' }, 750);
    expect(state.history[0].elapsedMs).toBe(750);
    state = step(state, { type: 'modal', modal: { kind: 'history' } }, 1000);
    state = step(state, { type: 'modal', modal: null }, 2000);
    expect(state.runningSince).toBeNull();
    expect(state.history[0].paused).toBe(true);
    state = step(state, { type: 'pause' }, 3000);
    state = step(state, { type: 'visibility', visible: false }, 3250);
    expect(state.history[0].elapsedMs).toBe(1000);
    state = step(state, { type: 'visibility', visible: true }, 20000);
    state = step(state, { type: 'tick' }, 21320);
    expect(state.history[0].elapsedMs).toBe(2320);
  });

  it('moves the selected session to the front and preserves each session’s pause and progress', () => {
    const first = playingGame();
    const paused = { ...playingGame(), elapsedMs: 12000, paused: true };
    let state = startState([first, paused], 50, true);
    state = step(state, { type: 'modal', modal: { kind: 'history' } }, 500);
    state = step(state, { type: 'load', id: paused.id }, 1000);
    expect(state.history.map(game => game.id)).toEqual([paused.id, first.id]);
    expect(state.history[1].elapsedMs).toBe(450);
    expect(state.history[0].elapsedMs).toBe(12000);
    expect(state.runningSince).toBeNull();
  });

  it('flags an idle board, ignores reveal attempts on that flag, and keeps it after seeding', () => {
    const game = createSession('easy');
    let state = startState([game], 0, true);
    state = step(state, { type: 'flag', id: game.id, position: [0, 0] }, 1);
    const board = state.history[0].board;
    state = step(state, { type: 'reveal', id: game.id, position: [0, 0], initialBoard: initializeBoard(board, 10, [0, 0]) }, 2);
    expect(state.history[0].gameStatus).toBe('idle');
    state = step(state, { type: 'reveal', id: game.id, position: [0, 1], initialBoard: initializeBoard(board, 10, [0, 1]) }, 3);
    expect(state.history[0].board[0][0]).toMatchObject({ isFlagged: true, isRevealed: false });
    expect(state.history[0].board[0][1]).toMatchObject({ value: 0, isRevealed: true });
  });

  it('keeps history open after deletion and creates one fallback when the last record is removed', () => {
    const first = createSession('hard');
    const second = createSession('medium');
    const fallback = createSession('easy');
    let state = startState([first, second], 0, true);
    state = step(state, { type: 'delete', id: first.id, fallback }, 1);
    expect(state.history).toEqual([second]);
    expect(state.modal?.kind).toBe('history');
    state = step(state, { type: 'delete', id: second.id, fallback }, 2);
    expect(state.history).toEqual([fallback]);
    expect(state.modal?.kind).toBe('history');
  });
});
