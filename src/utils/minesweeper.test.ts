import { describe, expect, it } from 'vitest';
import {
  DIFFICULTY_SETTINGS, createEmptyBoard, flagsPlaced, hasWon, initializeBoard, neighbors, revealAt, toggleFlag,
} from './minesweeper';
import type { Board, CellValue, Position } from './minesweeper';

function boardFrom(values: CellValue[][]): Board {
  return values.map(row => row.map(value => ({ value, isRevealed: false, isFlagged: false })));
}

describe('board rules', () => {
  for (const [difficulty, { rows, cols, mines }] of Object.entries(DIFFICULTY_SETTINGS)) {
    it(`places exactly ${mines} mines for ${difficulty} and keeps every first click safe`, () => {
      const clicks: Position[] = [[0, 0], [0, cols - 1], [rows - 1, 0], [rows - 1, cols - 1], [4, 0], [4, 4]];
      for (const first of clicks) {
        const empty = toggleFlag(createEmptyBoard(rows, cols), [1, 1]);
        const board = initializeBoard(empty, mines, first);
        expect(board.flat().filter(cell => cell.value === 'mine')).toHaveLength(mines);
        expect(board[first[0]][first[1]].value).toBe(0);
        expect(flagsPlaced(board)).toBe(1);

        for (const [r, c] of neighbors(board, first)) expect(board[r][c].value).not.toBe('mine');
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            if (board[r][c].value !== 'mine') {
              const nearby = neighbors(board, [r, c]).filter(([nr, nc]) => board[nr][nc].value === 'mine');
              expect(board[r][c].value).toBe(nearby.length);
            }
          }
        }
        expect(empty[0][0].value).toBeNull();
      }
    });
  }

  it('expands zeros to their boundary and skips flags without mutating the original', () => {
    const board = toggleFlag(boardFrom([[0, 0, 1, 'mine'], [0, 0, 1, 1], [0, 0, 0, 0]]), [2, 3]);
    const result = revealAt(board, [0, 0]);
    expect(result.hitMine).toBe(false);
    expect(board.flat().some(cell => cell.isRevealed)).toBe(false);
    expect(result.board.flat().filter(cell => cell.isRevealed)).toHaveLength(10);
    expect(result.board[2][3]).toBe(board[2][3]);
    expect(hasWon(result.board)).toBe(false);
    expect(revealAt(result.board, [2, 3]).board).toBe(result.board);
    expect(hasWon(revealAt(toggleFlag(result.board, [2, 3]), [2, 3]).board)).toBe(true);
  });

  it('copies only changed rows and cells when revealing a number or toggling a flag', () => {
    const board = boardFrom([[1, 'mine'], [1, 1]]);
    const revealed = revealAt(board, [0, 0]).board;
    expect(revealed[1]).toBe(board[1]);
    expect(revealed[0][1]).toBe(board[0][1]);
    const flagged = toggleFlag(revealed, [1, 1]);
    expect(flagged[0]).toBe(revealed[0]);
    expect(flagged[1][0]).toBe(revealed[1][0]);
    expect(toggleFlag(flagged, [0, 0])).toBe(flagged);
  });

  it('chords only with matching flags and wins when all safe cells are open', () => {
    const board = revealAt(boardFrom([['mine', 1], [1, 1]]), [1, 1]).board;
    expect(revealAt(board, [1, 1]).board).toBe(board);
    const result = revealAt(toggleFlag(board, [0, 0]), [1, 1]);
    expect(result.hitMine).toBe(false);
    expect(hasWon(result.board)).toBe(true);
  });

  it('reveals all mines after both direct and chord losses', () => {
    const board = revealAt(boardFrom([['mine', 1, 1, 'mine'], [1, 1, 1, 1]]), [1, 0]).board;
    const direct = revealAt(board, [0, 0]);
    const chord = revealAt(toggleFlag(board, [0, 1]), [1, 0]);
    for (const result of [direct, chord]) {
      expect(result.hitMine).toBe(true);
      expect(result.board.flat().filter(cell => cell.value === 'mine').every(cell => cell.isRevealed)).toBe(true);
    }
  });
});
