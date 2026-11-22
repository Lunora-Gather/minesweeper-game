import { useLayoutEffect, useRef } from 'react';
import { formatTime } from '../utils/game';
import type { GameModal, GameSession } from '../utils/game';
import { DIFFICULTY_SETTINGS, difficultyLabel } from '../utils/minesweeper';
import type { Difficulty } from '../utils/minesweeper';

interface GameModalsProps {
  modal: GameModal | null;
  history: GameSession[];
  onClose: () => void;
  onStart: (difficulty: Difficulty) => void;
  onLoad: (id: string, viaKeyboard: boolean) => void;
  onConfirm: (id: string | null) => void;
  onDelete: (id: string | null) => void;
}

const difficulties: Difficulty[] = ['easy', 'medium', 'hard'];
const statuses = { idle: 'Ready', playing: 'In progress', won: 'Won', lost: 'Lost' };

export default function GameModals({ modal, history, onClose, onStart, onLoad, onConfirm, onDelete }: GameModalsProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const kind = modal?.kind;

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (kind) {
      if (!dialog.open) dialog.showModal();
      dialog.querySelector<HTMLElement>('[data-initial-focus]')?.focus();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [kind]);

  const confirmation = modal?.kind === 'delete' || modal?.kind === 'delete-others';
  const deleteId = modal?.kind === 'delete' ? modal.id : null;
  const title = modal?.kind === 'difficulty' ? 'New game'
    : modal?.kind === 'history' ? 'History'
    : modal?.kind === 'delete' ? 'Delete this game?'
    : 'Delete other games?';

  return (
    <dialog
      ref={dialogRef}
      className="game-dialog"
      data-kind={kind}
      aria-labelledby="dialog-title"
      onCancel={event => {
        event.preventDefault();
        onClose();
      }}
      onClick={event => {
        if (event.target !== event.currentTarget) return;
        const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
        if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) onClose();
      }}
    >
      {modal && (
        <div className="dialog-content">
          <div className="dialog-heading">
            <h2 id="dialog-title">{title}</h2>
            {!confirmation && (
              <button type="button" className="dialog-close" aria-label="Close dialog" data-initial-focus onClick={onClose}>
                <span aria-hidden="true">×</span>
              </button>
            )}
          </div>

          {modal.kind === 'difficulty' && (
            <div className="difficulty-options">
              {difficulties.map(difficulty => (
                <button type="button" className="modal-btn" key={difficulty} onClick={() => onStart(difficulty)}>
                  {difficultyLabel(difficulty)}
                </button>
              ))}
            </div>
          )}

          {modal.kind === 'history' && (
            <>
              <ul className="history-list">
                {history.map((game, index) => (
                  <li key={game.id} className="history-item">
                    <button type="button" className="history-game" onClick={event => onLoad(game.id, event.detail === 0)}>
                      <span className="history-diff">
                        {DIFFICULTY_SETTINGS[game.difficulty].label}
                        {index === 0 && <span className="history-active"> · Current</span>}
                      </span>
                      <span className="history-details">
                        {game.paused ? 'Paused' : statuses[game.gameStatus]} · {formatTime(game.elapsedMs)} · {new Date(game.createdAt).toLocaleString([], {
                          month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
                        })}
                      </span>
                    </button>
                    <button type="button" className="trash-btn" aria-label={`Delete ${DIFFICULTY_SETTINGS[game.difficulty].label.toLowerCase()} game ${index + 1}`} onClick={() => onConfirm(game.id)}>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                        <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                      </svg>
                    </button>
                  </li>
                ))}
              </ul>
              {history.length > 1 && (
                <button type="button" className="delete-others" onClick={() => onConfirm(null)}>Delete other games</button>
              )}
            </>
          )}

          {confirmation && (
            <>
              <p className="confirm-message">
                {deleteId ? 'This game will be removed from History.' : 'Only the current game will be kept.'}
              </p>
              <div className="dialog-actions">
                <button type="button" className="modal-btn" data-initial-focus onClick={onClose}>Cancel</button>
                <button type="button" className="modal-btn danger" onClick={() => onDelete(deleteId)}>Delete</button>
              </div>
            </>
          )}
        </div>
      )}
    </dialog>
  );
}
