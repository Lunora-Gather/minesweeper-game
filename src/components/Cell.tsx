import { memo } from 'react';
import type { CellData } from '../utils/minesweeper';

interface CellProps {
  cell: CellData;
  row: number;
  col: number;
  focused: boolean;
  covered: boolean;
}

function Cell({ cell, row, col, focused, covered }: CellProps) {
  let content = '';
  let label = 'Hidden';
  const classes = ['cell'];

  if (covered) {
    label = 'Paused';
  } else if (cell.isRevealed) {
    classes.push('revealed');
    if (cell.value === 'mine') {
      label = 'Mine';
      content = '💣';
      classes.push('mine');
    } else if (cell.value) {
      label = `${cell.value} adjacent mines`;
      content = String(cell.value);
      classes.push(`cell-${cell.value}`);
    } else {
      label = 'Empty';
    }
  } else if (cell.isFlagged) {
    label = 'Flagged';
    classes.push('flagged');
    content = '🚩';
  }

  return (
    <button
      type="button"
      className={classes.join(' ')}
      data-row={row}
      data-col={col}
      tabIndex={focused && !covered ? 0 : -1}
      disabled={covered}
      aria-label={`Row ${row + 1}, column ${col + 1}: ${label}`}
    >
      <span aria-hidden="true">{content}</span>
    </button>
  );
}

export default memo(Cell);
