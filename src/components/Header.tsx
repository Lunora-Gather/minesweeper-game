interface HeaderProps {
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
}

export default function Header({ isDarkMode, onToggleDarkMode }: HeaderProps) {
  return (
    <header className="header">
      <h1>Minesweeper</h1>
      <span className="signature">WJH</span>
      <button
        type="button"
        className="dark-mode-toggle"
        onClick={onToggleDarkMode}
        aria-label="Dark mode"
        aria-pressed={isDarkMode}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        </svg>
      </button>
    </header>
  );
}
