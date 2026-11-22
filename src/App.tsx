import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent } from 'react';
import Header from './components/Header';
import MinesweeperBoard from './components/MinesweeperBoard';
import GameModals from './components/GameModals';
import { advanceClock, createSession, formatTime, startState, updateGame } from './utils/game';
import type { GameAction, GameModal, GameSession } from './utils/game';
import { DIFFICULTY_SETTINGS, flagsPlaced, initializeBoard } from './utils/minesweeper';
import type { Difficulty, Position } from './utils/minesweeper';
import { readHistory, readTheme, saveHistory, saveTheme } from './utils/storage';

const navigationKeys = new Set([
  'Tab', 'Escape', 'Enter', ' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'f', 'F',
]);

function shouldSave(next: GameSession[], previous: GameSession[]): boolean {
  return next.length !== previous.length || next.some((game, index) => {
    const prior = previous[index];
    return game.id !== prior.id || game.board !== prior.board || game.paused !== prior.paused ||
      game.gameStatus !== prior.gameStatus || game.lastPlayed !== prior.lastPlayed ||
      Math.floor(game.elapsedMs / 5000) !== Math.floor(prior.elapsedMs / 5000);
  });
}

export default function App() {
  const [initial] = useState(() => {
    const saved = readHistory();
    return { ...saved, history: saved.history.length ? saved.history : [createSession('easy')] };
  });
  const [state, dispatch] = useReducer(updateGame, initial.history, history =>
    startState(history, performance.now(), !document.hidden));
  const [darkMode, setDarkMode] = useState(readTheme);
  const [flagMode, setFlagMode] = useState(false);
  const [saveNotice, setSaveNotice] = useState('');
  const attemptedSave = useRef({ raw: initial.raw, history: initial.history });
  const containerRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const historyButton = useRef<HTMLButtonElement>(null);
  const newGameButton = useRef<HTMLButtonElement>(null);
  const focusAfterDialog = useRef<'new-game' | 'history' | 'restored-game' | null>(null);
  const { history, modal, runningSince } = state;
  const game = history[0];
  const { id, difficulty, gameStatus, paused, board } = game;
  const settings = DIFFICULTY_SETTINGS[difficulty];
  const playing = gameStatus === 'playing';
  const covered = paused || (playing && modal !== null);
  const canPlay = (gameStatus === 'idle' || playing) && !covered;
  const minesLeft = settings.mines - useMemo(() => flagsPlaced(board), [board]);
  const running = runningSince !== null;

  const send = useCallback((action: GameAction) => {
    dispatch({ ...action, now: performance.now(), wallTime: Date.now() });
  }, []);

  const save = useCallback((next: GameSession[], flush = false) => {
    const previous = attemptedSave.current;
    if (flush ? next === previous.history : !shouldSave(next, previous.history)) return;
    const result = saveHistory(next, previous.raw);
    attemptedSave.current = { raw: result.raw, history: next };
    setSaveNotice(result.notice);
  }, []);

  useEffect(() => {
    if (!running) return;
    const interval = window.setInterval(() => send({ type: 'tick' }), 250);
    return () => window.clearInterval(interval);
  }, [running, send]);

  useEffect(() => save(history), [history, save]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) save(advanceClock(state, performance.now()).history, true);
      send({ type: 'visibility', visible: !document.hidden });
    };
    const onPageHide = () => save(advanceClock(state, performance.now()).history, true);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [save, send, state]);

  useEffect(() => {
    document.body.classList.toggle('dark-mode', darkMode);
    saveTheme(darkMode);
  }, [darkMode]);

  useEffect(() => {
    const container = containerRef.current;
    const onPointerDown = () => container?.setAttribute('data-pointer-input', '');
    const onKeyboardNavigation = (event: KeyboardEvent) => {
      if (!event.altKey && !event.ctrlKey && !event.metaKey && navigationKeys.has(event.key)) {
        container?.removeAttribute('data-pointer-input');
      }
    };

    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyboardNavigation, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyboardNavigation, true);
    };
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.code !== 'Space' || event.repeat || event.defaultPrevented ||
          event.ctrlKey || event.metaKey || event.altKey || event.isComposing ||
          (event.target instanceof Element && event.target.closest('button, input, select, textarea, a, [contenteditable]'))) return;
      if (!playing || modal) return;
      event.preventDefault();
      send({ type: 'pause' });
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modal, playing, send]);

  const flag = useCallback((position: Position) => {
    send({ type: 'flag', id, position });
  }, [id, send]);

  const activate = useCallback((position: Position) => {
    if (!canPlay) return;
    if (flagMode) {
      flag(position);
      return;
    }
    const [row, col] = position;
    if (board[row][col].isFlagged) return;
    const initialBoard = gameStatus === 'idle' ? initializeBoard(board, settings.mines, position) : undefined;
    send({ type: 'reveal', id, position, initialBoard });
  }, [board, canPlay, flag, flagMode, gameStatus, id, send, settings.mines]);

  function openModal(event: MouseEvent<HTMLButtonElement>, next: GameModal) {
    event.currentTarget.focus();
    send({ type: 'modal', modal: next });
  }

  function closeModal() {
    const confirmation = modal?.kind === 'delete' || modal?.kind === 'delete-others';
    send({ type: 'modal', modal: confirmation ? { kind: 'history' } : null });
  }

  useEffect(() => {
    const destination = focusAfterDialog.current;
    if (modal || !destination) return;
    focusAfterDialog.current = null;
    const target = destination === 'new-game'
      ? newGameButton.current
      : destination === 'history'
        ? historyButton.current
        : mainRef.current?.querySelector<HTMLButtonElement>(paused ? '[data-resume]' : '.cell[tabindex="0"]');
    target?.focus({ preventScroll: true });
  }, [id, modal, paused]);

  function start(difficulty: Difficulty) {
    focusAfterDialog.current = 'new-game';
    setFlagMode(false);
    send({ type: 'new', session: createSession(difficulty) });
  }

  const controls = (
    <div className="game-controls" role="group" aria-label="Game controls">
      <button
        ref={historyButton}
        type="button"
        className="top-btn"
        onClick={event => openModal(event, { kind: 'history' })}
      >
        History
      </button>
      <button type="button" className="top-btn" data-resume disabled={!playing} onClick={() => send({ type: 'pause' })}>
        {paused ? 'Resume' : 'Pause'}
      </button>
      <button type="button" className="top-btn" aria-pressed={flagMode} disabled={!canPlay} onClick={() => setFlagMode(value => !value)}>
        Flag mode
      </button>
      <button
        ref={newGameButton}
        type="button"
        className="top-btn new-game-btn"
        onClick={event => openModal(event, { kind: 'difficulty' })}
      >
        New game
      </button>
    </div>
  );

  return (
    <div className="minesweeper-container" ref={containerRef}>
      <Header isDarkMode={darkMode} onToggleDarkMode={() => setDarkMode(value => !value)} />

      <main ref={mainRef} className="game" data-difficulty={difficulty} style={{ '--columns': settings.cols } as CSSProperties}>
        <div className="game-info">
          <div className="game-state">
            <span className="game-difficulty">{settings.label}</span>
            <span className="game-result" role="status">
              {paused && <span>Paused</span>}
              {gameStatus === 'won' && <span className="win">You won</span>}
              {gameStatus === 'lost' && <span className="loss">Game over</span>}
            </span>
          </div>
          <span className="info-item" data-mines-left={minesLeft}>
            <span aria-hidden="true">🚩 </span>
            <span className="visually-hidden">Mines remaining: </span>{minesLeft}
          </span>
          <span className="info-item" role="timer">
            <span aria-hidden="true">⏱ </span>
            <span className="visually-hidden">Elapsed time: </span>{formatTime(game.elapsedMs)}
          </span>
        </div>
        {difficulty !== 'easy' && controls}
        <MinesweeperBoard key={id} board={board} covered={covered} canPlay={canPlay} onActivate={activate} onFlag={flag} />
        {difficulty === 'easy' && controls}
        {(saveNotice || initial.notice) && <p className="storage-notice" role="status">{saveNotice || initial.notice}</p>}
      </main>

      <GameModals
        modal={modal}
        history={history}
        onClose={closeModal}
        onStart={start}
        onLoad={(selected, viaKeyboard) => {
          focusAfterDialog.current = viaKeyboard ? 'restored-game' : 'history';
          setFlagMode(false);
          send({ type: 'load', id: selected });
        }}
        onConfirm={selected => send({
          type: 'modal', modal: selected ? { kind: 'delete', id: selected } : { kind: 'delete-others' },
        })}
        onDelete={selected => {
          if (selected && selected === id) setFlagMode(false);
          if (selected) send({ type: 'delete', id: selected, fallback: createSession('easy') });
          else send({ type: 'delete-others' });
        }}
      />
    </div>
  );
}
