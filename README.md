# Minesweeper · WJH

[Play on GitHub Pages](https://lunora-gather.github.io/minesweeper-game)

A browser-based Minesweeper game built with React 18, TypeScript, and Vite.

| Difficulty | Board | Mines |
| --- | --- | ---: |
| Easy | 9 × 9 | 10 |
| Medium | 16 × 16 | 40 |
| Hard | 16 × 30 | 99 |

## How to play

- Click or tap a square to reveal it. The first reveal and its immediate neighbors are safe.
- Right-click or press **F** on a focused square to toggle a flag. On touchscreens, turn on **Flag mode** and tap to flag. Flags can be placed before the first reveal. The counter goes below zero if you place more flags than there are mines.
- Click a revealed number to open its unflagged neighbors when the surrounding flag count matches the number. A misplaced flag can cause a loss.
- Use **Tab** to reach the board, arrow keys to move, and **Enter** or **Space** to use the focused square. Use **Pause** or press **Space** with focus outside an interactive control to pause the game.
- Open **History** to resume or delete a game. The browser saves the active game, other games, and the theme on this device. The timer stops while manually paused, while a game dialog is open, and while the tab is hidden.

On narrow screens, scroll the board horizontally to reach all columns.

## Development

Use Node.js 22.12+ (22.x), 24.x, or 26+. Install with `npm ci`, then run:

| Command | Purpose |
| --- | --- |
| `npm start` | Start the development server on port 3000 |
| `npm run typecheck` | Check TypeScript |
| `npm test` | Run the rules, session, and storage regression tests |
| `npm run build` | Type-check and build the static site in `build/` |
| `npm run preview` | Preview the production build locally |
| `npm run test:safari` | Build and run the full game flow in macOS Safari. Requires Python 3. Keep the test tab visible. |

`npm run deploy` publishes the production build to the existing `gh-pages` branch. The production assets use relative paths so the build works under the repository URL.
