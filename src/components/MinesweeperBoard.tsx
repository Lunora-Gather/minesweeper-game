import { memo, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, MouseEvent } from 'react';
import type { Board, Position } from '../utils/minesweeper';
import Cell from './Cell';

interface MinesweeperBoardProps {
  board: Board;
  covered: boolean;
  canPlay: boolean;
  onActivate: (position: Position) => void;
  onFlag: (position: Position) => void;
}

function getCell(target: EventTarget): HTMLButtonElement | null {
  return target instanceof Element ? target.closest('button[data-row][data-col]') : null;
}

function getPosition(cell: HTMLButtonElement): Position {
  return [Number(cell.dataset.row), Number(cell.dataset.col)];
}

function updateScrollIndicators(scroller: HTMLDivElement) {
  const maxScroll = scroller.scrollWidth - scroller.clientWidth;
  scroller.parentElement?.toggleAttribute('data-scroll-left', scroller.scrollLeft > 1);
  scroller.parentElement?.toggleAttribute('data-scroll-right', maxScroll - scroller.scrollLeft > 1);
}

function MinesweeperBoard({ board, covered, canPlay, onActivate, onFlag }: MinesweeperBoardProps) {
  const [[focusedRow, focusedCol], setFocus] = useState<Position>([0, 0]);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const rows = board.length;
  const cols = board[0].length;

  useEffect(() => {
    const scroller = scrollerRef.current;
    const grid = boardRef.current;
    if (!scroller || !grid) return;

    const observer = new ResizeObserver(() => updateScrollIndicators(scroller));
    observer.observe(scroller);
    observer.observe(grid);
    updateScrollIndicators(scroller);
    return () => observer.disconnect();
  }, []);

  function handleClick(event: MouseEvent<HTMLDivElement>) {
    const cell = getCell(event.target);
    if (cell && canPlay) {
      cell.focus({ preventScroll: true });
      onActivate(getPosition(cell));
    }
  }

  function handleContextMenu(event: MouseEvent<HTMLDivElement>) {
    event.preventDefault();
    const cell = getCell(event.target);
    if (cell && canPlay) onFlag(getPosition(cell));
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (covered) return;
    const cell = getCell(event.target);
    if (!cell) return;
    const [row, col] = getPosition(cell);
    let nextRow = row;
    let nextCol = col;

    switch (event.key) {
      case 'ArrowUp': nextRow--; break;
      case 'ArrowDown': nextRow++; break;
      case 'ArrowLeft': nextCol--; break;
      case 'ArrowRight': nextCol++; break;
      case 'Home': nextCol = 0; break;
      case 'End': nextCol = cols - 1; break;
      case 'f':
      case 'F':
        if (!canPlay || event.ctrlKey || event.metaKey || event.altKey) return;
        event.preventDefault();
        if (!event.repeat) onFlag([row, col]);
        return;
      case 'Enter':
      case ' ':
        if (event.repeat) event.preventDefault();
        return;
      default: return;
    }

    event.preventDefault();
    nextRow = Math.max(0, Math.min(rows - 1, nextRow));
    nextCol = Math.max(0, Math.min(cols - 1, nextCol));
    event.currentTarget.querySelector<HTMLButtonElement>(
      `button[data-row="${nextRow}"][data-col="${nextCol}"]`,
    )?.focus();
  }

  return (
    <div className="board-frame">
      <span className="visually-hidden" id="controls-help">
        Right-click to flag, or turn on Flag mode. Use arrow keys to move, Enter to reveal, and F to flag.
      </span>
      <div
        className="board-wrapper"
        ref={scrollerRef}
        onContextMenu={handleContextMenu}
        onScroll={event => updateScrollIndicators(event.currentTarget)}
      >
        <div
          ref={boardRef}
          className="board"
          data-playable={canPlay || undefined}
          style={{ gridTemplateColumns: `repeat(${cols}, var(--cell-size))` }}
          role="group"
          aria-label="Minesweeper board"
          aria-describedby="controls-help"
          onClick={handleClick}
          onKeyDown={handleKeyDown}
          onFocus={event => {
            const cell = getCell(event.target);
            if (cell) setFocus(getPosition(cell));
          }}
        >
          {board.map((row, r) => row.map((cell, c) => (
            <Cell
              key={`${r}-${c}`}
              cell={cell}
              row={r}
              col={c}
              focused={r === focusedRow && c === focusedCol}
              covered={covered}
            />
          )))}
        </div>
      </div>
    </div>
  );
}

export default memo(MinesweeperBoard);
