const historyKey = 'minesweeper_history';
const container = document.querySelector('#test-frame');
const display = document.querySelector('[role=status]');
const errors = [];
window.recordGameError = message => errors.push(message);
let frame;
let launchCount = 0;

async function report(message, passed) {
  display.textContent = message;
  await fetch('/result', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, passed }),
  });
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

async function until(test, description, timeout = 5000) {
  const deadline = performance.now() + timeout;
  while (performance.now() < deadline) {
    if (errors.length) throw new Error(errors.join('\n'));
    const value = test();
    if (value) return value;
    await wait(25);
  }
  const visibility = frame?.contentDocument?.visibilityState ?? document.visibilityState;
  throw new Error(`Timed out waiting for ${description} (Safari page is ${visibility})`);
}

const doc = () => frame.contentDocument;
const $ = selector => doc()?.querySelector(selector);
const all = selector => Array.from(doc().querySelectorAll(selector));
const cell = (row, col) => $(`[data-row="${row}"][data-col="${col}"]`);
const saved = () => JSON.parse(localStorage.getItem(historyKey));
const current = () => saved()?.[0];
const timer = () => $('[role=timer]').textContent;
const flags = () => Number($('[data-mines-left]').dataset.minesLeft);

async function boot({ raw, keep = false, width = 1000 } = {}) {
  frame?.remove();
  await wait(75);
  if (!keep) {
    if (raw === undefined) localStorage.removeItem(historyKey);
    else localStorage.setItem(historyKey, raw);
  }
  frame = document.createElement('iframe');
  frame.title = 'Minesweeper under test';
  frame.style.width = `${width}px`;
  frame.src = `/minesweeper-game/?test=${++launchCount}`;
  container.append(frame);
  await until(() => cell(0, 0), 'the production board');
}

function button(text, scope = '') {
  const match = all(`${scope} button`).find(candidate => candidate.textContent.trim() === text);
  assert(match, `Missing button ${text}`);
  return match;
}

function press(text, scope) {
  const target = button(text, scope);
  assert(!target.disabled, `Button ${text} was disabled`);
  target.click();
}

function keyboard(target, key, code = key) {
  target.dispatchEvent(new frame.contentWindow.KeyboardEvent('keydown', { key, code, bubbles: true, cancelable: true }));
}

function rightClick(target) {
  return !target.dispatchEvent(new frame.contentWindow.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 }));
}

function pointerClick(target, pointerType = 'mouse') {
  const browser = frame.contentWindow;
  target.dispatchEvent(new browser.PointerEvent('pointerdown', { pointerType, bubbles: true }));
  target.dispatchEvent(new browser.MouseEvent('click', { detail: 1, bubbles: true, cancelable: true }));
}

function escapeDialog() {
  $('dialog').dispatchEvent(new frame.contentWindow.Event('cancel', { cancelable: true }));
}

async function newGame(label) {
  press('New game', '.game-controls');
  await until(() => $('dialog[open]'), 'the difficulty dialog');
  const option = all('.difficulty-options button').find(candidate => candidate.textContent.startsWith(label));
  assert(option, `Missing ${label} difficulty`);
  option.click();
  await until(() => !$('dialog').open && $('.game-difficulty').textContent === label, `${label} game`);
  await until(() => doc().activeElement === button('New game', '.game-controls'), 'focus returns to New game');
  assert(!$('.cell:focus'), 'No cell should be focused after starting a new game');
}

function fixture({ id = 'fixture', allButLast = false } = {}) {
  const mines = [[0, 0], [0, 8], [2, 3], [2, 8], [4, 4], [5, 7], [7, 2], [7, 6], [8, 4], [8, 8]];
  const board = Array.from({ length: 9 }, (_, row) => Array.from({ length: 9 }, (_, col) => {
    const mine = mines.some(([r, c]) => r === row && c === col);
    return {
      value: mine ? 'mine' : mines.filter(([r, c]) => Math.abs(row - r) <= 1 && Math.abs(col - c) <= 1).length,
      isRevealed: !mine && (allButLast ? row !== 1 || col !== 2 : row === 1 && col === 1),
      isFlagged: false,
    };
  }));
  return {
    id, board, difficulty: 'easy', gameStatus: 'playing',
    createdAt: 100000, lastPlayed: 100000, elapsedMs: 0, paused: false,
  };
}

async function playFirstClick() {
  await boot();
  assert(all('.cell').length === 81 && flags() === 10, 'Incorrect easy board');
  const help = $('#controls-help');
  const helpStyle = frame.contentWindow.getComputedStyle(help);
  assert(helpStyle.position === 'absolute' && helpStyle.clipPath === 'inset(50%)',
    'The keyboard instructions should be visually hidden');
  await newGame('Easy');
  assert(all('.cell[tabindex="0"]').length === 1 && cell(0, 0).tagName === 'BUTTON', 'No keyboard entry point');
  cell(0, 0).focus();
  keyboard(cell(0, 0), 'ArrowRight');
  assert(doc().activeElement === cell(0, 1), 'Arrow key did not move focus');
  keyboard(cell(0, 1), 'f', 'KeyF');
  await until(() => cell(0, 1).classList.contains('flagged'), 'keyboard flag');
  assert(flags() === 9, 'Flag counter failed');
  cell(0, 1).click();
  assert(all('.cell.revealed').length === 0, 'A flagged first click was revealed');

  cell(0, 0).click();
  await until(() => current()?.gameStatus === 'playing', 'the first started game');
  assert(cell(0, 0).classList.contains('revealed'), 'The first cell did not open');
  assert(current().board.flat().filter(square => square.value === 'mine').length === 10, 'The initial mine count is wrong');
  assert(current().board.slice(0, 2).every(row => row.slice(0, 2).every(square => square.value !== 'mine')),
    'First click and neighbors were not safe');
  assert(cell(0, 1).classList.contains('flagged'), 'The pregame flag disappeared when mines were placed');
  rightClick(cell(0, 1));
  await until(() => flags() === 10, 'right-click removes the flag');
}

async function checkTimerAndHistory() {
  await boot({ raw: JSON.stringify([fixture()]) });
  const initialTimer = timer();
  await until(() => timer() !== initialTimer, 'the running timer');
  press('Pause', '.game-controls');
  await until(() => cell(0, 0).disabled, 'paused board');
  const pausedTimer = timer();

  press('History', '.game-controls');
  await until(() => $('dialog[open]'), 'history dialog');
  assert(doc().activeElement === $('[aria-label="Close dialog"]'), 'Dialog did not receive focus');
  await wait(1150);
  assert(timer() === pausedTimer, 'Timer ran while paused in History');
  escapeDialog();
  await until(() => !$('dialog').open, 'Escape closes the dialog');
  assert(doc().activeElement === button('History', '.game-controls'), 'Focus did not return to the trigger');
  assert(cell(0, 0).disabled && button('Resume', '.game-controls'), 'Closing History cleared a manual pause');

  await boot({ keep: true });
  assert(timer() === pausedTimer && cell(0, 0).disabled, 'A paused game did not survive reload');
  await until(() => doc().visibilityState === 'visible', 'the reloaded game to be visible');
  press('Resume', '.game-controls');
  await until(() => !cell(0, 0).disabled, 'the reloaded game resumes');
  await until(() => timer() !== pausedTimer, 'timer after Resume');
  doc().activeElement.blur();
  keyboard(doc().body, ' ', 'Space');
  await until(() => cell(0, 0).disabled, 'global Space pauses the game');
  keyboard(doc().body, ' ', 'Space');
  await until(() => !cell(0, 0).disabled, 'global Space resumes the game');

  press('New game', '.game-controls');
  await until(() => $('dialog[open]'), 'the difficulty dialog');
  const modalTime = timer();
  await wait(1150);
  assert(timer() === modalTime, 'Time advanced while choosing a difficulty');
  $('[aria-label="Close dialog"]').click();
  await until(() => timer() !== modalTime, 'timer after closing New game');

  await newGame('Hard');
  assert(all('.cell').length === 480 && flags() === 99, 'Incorrect hard board');
  cell(4, 4).click();
  await until(() => current()?.difficulty === 'hard' && current().gameStatus === 'playing', 'started hard game');
  press('Pause', '.game-controls');
  await until(() => cell(0, 0).disabled, 'hard game pause button');

  await newGame('Medium');
  assert(all('.cell').length === 256 && flags() === 40, 'Incorrect medium board');
  cell(4, 4).click();
  await until(() => current()?.difficulty === 'medium' && current().gameStatus === 'playing', 'started medium game');
  press('Pause', '.game-controls');
  await until(() => cell(0, 0).disabled, 'medium game pause button');

  press('History', '.game-controls');
  await until(() => all('.history-game').length === 3, 'three saved games');
  all('.history-game').find(item => item.textContent.startsWith('Hard')).click();
  await until(() => current()?.difficulty === 'hard' && !$('dialog').open, 'older game restored');
  await until(() => doc().activeElement === button('Resume', '.game-controls'), 'focus on Resume for the restored paused game');
  await boot({ keep: true });
  assert($('.game-difficulty').textContent === 'Hard' && cell(0, 0).disabled, 'Reload restored the wrong game or pause state');

  press('History', '.game-controls');
  await until(() => $('.delete-others'), 'delete others action');
  press('Delete other games', 'dialog');
  await until(() => $('dialog h2').textContent === 'Delete other games?', 'delete confirmation');
  press('Cancel', 'dialog');
  await until(() => all('.history-game').length === 3, 'cancel preserves the history');
  press('Delete other games', 'dialog');
  await until(() => $('dialog h2').textContent === 'Delete other games?', 'delete confirmation reopened');
  press('Delete', 'dialog');
  await until(() => saved()?.length === 1 && all('.history-game').length === 1, 'only the active game remains');
  $('.trash-btn').click();
  await until(() => $('dialog h2').textContent === 'Delete this game?', 'single record confirmation');
  press('Delete', 'dialog');
  await until(() => current()?.difficulty === 'easy' && current().gameStatus === 'idle', 'deleting the last game creates a fresh board');
}

async function checkChordsAndOutcomes() {
  await boot({ raw: JSON.stringify([fixture()]) });
  cell(1, 1).click();
  assert(all('.revealed').length === 1, 'A chord without flags opened cells');
  rightClick(cell(0, 0));
  await until(() => cell(0, 0).classList.contains('flagged'), 'a correct flag');
  cell(1, 1).click();
  await until(() => cell(0, 1).classList.contains('revealed'), 'chord opens adjacent safe cells');
  assert(!$('.game-result .loss'), 'A correctly flagged chord lost');

  await boot({ raw: JSON.stringify([fixture()]) });
  rightClick(cell(0, 1));
  await until(() => cell(0, 1).classList.contains('flagged'), 'an incorrect flag');
  cell(1, 1).click();
  await until(() => $('.game-result .loss'), 'incorrect chord loss');
  assert(all('.cell.mine').length === 10 && current().gameStatus === 'lost', 'Chord loss did not reveal every mine');
  const lossTimer = timer();
  await wait(1150);
  assert(timer() === lossTimer && button('Pause', '.game-controls').disabled, 'Timer kept running after a loss');

  await boot({ raw: JSON.stringify([fixture()]) });
  cell(0, 0).click();
  await until(() => $('.game-result .loss'), 'direct mine loss');
  assert(all('.cell.mine').length === 10, 'Direct loss did not reveal every mine');

  await boot({ raw: JSON.stringify([fixture({ allButLast: true })]) });
  cell(1, 2).click();
  await until(() => $('.game-result .win') && current()?.gameStatus === 'won', 'last safe cell wins');
  await boot({ keep: true });
  assert($('.game-result .win') && button('Pause', '.game-controls').disabled, 'The win did not survive reload');
}

async function checkStorageAndLayout() {
  const legacy = { ...fixture(), timer: 18, elapsedMs: undefined, minesLeft: 100 };
  await boot({ raw: JSON.stringify([{ id: 'broken' }, legacy]), width: 320 });
  assert($('.storage-notice').textContent.includes('Some saved games'), 'Partial recovery was not reported');
  assert(timer().includes('00:18') && flags() === 10, 'Legacy timer or flag count was not restored');

  await boot({ raw: '{malformed', width: 320 });
  assert($('.storage-notice').textContent.includes('could not be read'), 'Corrupt JSON did not show a recovery message');
  assert(localStorage.getItem(historyKey) === '{malformed', 'Corrupt data was overwritten on startup');
  for (const width of [320, 375, 1200]) {
    frame.style.width = `${width}px`;
    await until(() => frame.contentWindow.innerWidth === width, `${width}px easy board`);
    const scroller = $('.board-wrapper');
    assert(scroller.scrollWidth === scroller.clientWidth, `The Easy board scrolls at ${width}px`);
    assert(!$('.board-frame').hasAttribute('data-scroll-right'), 'The Easy board shows a scroll hint');
    for (const control of all('.game-controls button')) {
      const text = doc().createRange();
      text.selectNodeContents(control);
      assert(text.getClientRects().length === 1, `The ${control.textContent.trim()} label wraps at ${width}px`);
    }
  }
  frame.style.width = '320px';
  await until(() => frame.contentWindow.innerWidth === 320, '320px flag mode controls');
  press('Flag mode', '.game-controls');
  await until(() => button('Flag mode', '.game-controls').getAttribute('aria-pressed') === 'true', 'flag mode');
  cell(0, 0).click();
  await until(() => cell(0, 0).classList.contains('flagged'), 'flag mode flags a cell');
  press('Flag mode', '.game-controls');
  await until(() => button('Flag mode', '.game-controls').getAttribute('aria-pressed') === 'false', 'reveal mode');
  cell(1, 1).click();
  await until(() => cell(1, 1).classList.contains('revealed'), 'flag mode can be turned off');

  $('[aria-label="Dark mode"]').click();
  await until(() => doc().body.classList.contains('dark-mode'), 'dark mode');
  await newGame('Hard');
  for (const width of [320, 390, 768, 1200]) {
    frame.style.width = `${width}px`;
    await until(() => frame.contentWindow.innerWidth === width, `${width}px viewport`);
    assert(doc().documentElement.scrollWidth === width, `The page overflows at ${width}px`);
    const scroller = $('.board-wrapper');
    const boardFrame = $('.board-frame');
    if (width < 1200) {
      scroller.scrollLeft = 0;
      await until(() => boardFrame.hasAttribute('data-scroll-right') && !boardFrame.hasAttribute('data-scroll-left'), 'right edge hint at the start');
      scroller.scrollLeft = scroller.scrollWidth;
      assert(scroller.scrollLeft > 0, `Hard board could not scroll at ${width}px`);
      await until(() => !boardFrame.hasAttribute('data-scroll-right') && boardFrame.hasAttribute('data-scroll-left'), 'left edge hint at the end');
      assert(cell(0, 29).getBoundingClientRect().right <= scroller.getBoundingClientRect().right + 1,
        `Rightmost cell was inaccessible at ${width}px`);
    } else {
      assert(scroller.scrollWidth === scroller.clientWidth, 'The desktop board should fit');
      await until(() => !boardFrame.hasAttribute('data-scroll-right') && !boardFrame.hasAttribute('data-scroll-left'), 'no edge hints when the board fits');
      assert($('.game-controls').getBoundingClientRect().width <= 576, 'Hard controls stretch the full board width');
    }
    press('History', '.game-controls');
    await until(() => $('dialog[open]'), 'history on resized viewport');
    const dialog = $('dialog').getBoundingClientRect();
    assert(dialog.left >= 0 && dialog.right <= width, `Dialog overflows at ${width}px`);
    $('[aria-label="Close dialog"]').click();
    await until(() => !$('dialog').open, 'dialog closes after resize');
  }

  const otherTab = JSON.stringify([fixture({ id: 'other-tab' })]);
  localStorage.setItem(historyKey, otherTab);
  press('Flag mode', '.game-controls');
  await until(() => button('Flag mode', '.game-controls').getAttribute('aria-pressed') === 'true', 'flag tool active');
  cell(0, 0).click();
  await until(() => $('.storage-notice')?.textContent.includes('another tab'), 'stale tab warns on save');
  assert(localStorage.getItem(historyKey) === otherTab, 'The newer save was overwritten');
  await boot({ keep: true });
  assert(doc().body.classList.contains('dark-mode') && $('.game-difficulty').textContent === 'Easy', 'Theme or newer tab save did not reload');
}

async function checkFocusAndFinishedBoard() {
  const sessions = [fixture(), { ...fixture({ id: 'paused' }), paused: true }];
  await boot({ width: 390, raw: JSON.stringify(sessions) });
  const outline = element => frame.contentWindow.getComputedStyle(element).outlineStyle;

  pointerClick(button('New game', '.game-controls'), 'touch');
  await until(() => $('dialog[open]'), 'the touch-opened difficulty dialog');
  assert(outline(doc().activeElement) === 'none', 'Touching New game produced an automatic outline in the dialog');
  pointerClick(all('.difficulty-options button').find(option => option.textContent.startsWith('Medium')), 'touch');
  await until(() => !$('dialog').open && doc().activeElement === button('New game', '.game-controls'), 'focus returns after touch');
  assert(outline(doc().activeElement) === 'none' && !$('.cell:focus'), 'Starting a game with touch produced an outline');

  pointerClick(button('History', '.game-controls'));
  await until(() => $('dialog[open]'), 'the pointer-opened History dialog');
  assert(all('dialog[open]').length === 1 && outline(doc().activeElement) === 'none', 'History opened with an extra dialog or outline');
  pointerClick(all('.history-game')[1]);
  await until(() => !$('dialog').open && $('.game-difficulty').textContent === 'Easy' &&
    doc().activeElement === button('History', '.game-controls'), 'pointer restores History focus across difficulties');
  assert(outline(doc().activeElement) === 'none' && !$('.cell:focus'), 'Restoring a game with a pointer produced an outline');

  pointerClick(button('History', '.game-controls'));
  await until(() => $('dialog[open]'), 'History before restoring a paused game');
  pointerClick(all('.history-game').find(item => item.textContent.includes('Paused')));
  await until(() => !$('dialog').open && cell(0, 0).disabled, 'restoring the paused board');
  assert(doc().activeElement === button('History', '.game-controls') && outline(doc().activeElement) === 'none',
    'Restoring a paused game highlighted an unrelated control');
  assert(rightClick(cell(0, 0)), 'Right-click opened a context menu on the paused board');

  pointerClick(button('Resume', '.game-controls'));
  await until(() => !cell(0, 0).disabled, 'resume the paused board');
  pointerClick(cell(0, 0));
  await until(() => $('.game-result .loss'), 'the concluded board');
  const previousFocus = doc().activeElement;
  const restingCell = cell(1, 4);
  pointerClick(restingCell);
  assert(doc().activeElement === previousFocus && outline(doc().activeElement) === 'none', 'Clicking the finished board changed the focus outline');
  assert(frame.contentWindow.getComputedStyle(restingCell).cursor === 'default' && rightClick(restingCell),
    'An inactive cell showed an active cursor or context menu');
  assert(all('.game-controls button').length === 4 && all('.game-controls button:disabled').length === 2,
    'The concluded board should only offer History and New game');

  keyboard(previousFocus, 'ArrowRight');
  assert(doc().activeElement === cell(0, 1) && outline(cell(0, 1)) === 'solid',
    'The keyboard should show its focus outline when inspecting the finished board');
}

async function checkPhoneBoardDensity() {
  await boot({ width: 390 });
  const measurements = [];

  for (const [difficulty, columns] of [['Medium', 16], ['Hard', 30]]) {
    await newGame(difficulty);
    const scroller = $('.board-wrapper');
    const desktopBoardWidth = 32 * columns + 2 * (columns - 1) + 8;

    for (const width of [320, 430, 768, 390]) {
      frame.style.width = `${width}px`;
      await until(() => frame.contentWindow.innerWidth === width, `${width}px ${difficulty} board`);
      const tile = cell(0, 0).getBoundingClientRect();
      assert(tile.width >= 28 && tile.height >= 28, `${difficulty} cells are too small at ${width}px`);
      if (width === 768) {
        assert(tile.width === 32 && tile.height === 32, `${difficulty} cells shrank at desktop size`);
      }
      if (width === 390) {
        const reduction = desktopBoardWidth - scroller.scrollWidth;
        assert(reduction >= 4 * columns, `${difficulty} still needs too much horizontal scrolling`);
        measurements.push(`${difficulty}: ${desktopBoardWidth - scroller.clientWidth} → ${scroller.scrollWidth - scroller.clientWidth}px`);
      }
    }

    const rightmost = cell(0, columns - 1);
    scroller.scrollLeft = scroller.scrollWidth;
    const bounds = rightmost.getBoundingClientRect();
    assert(bounds.right <= scroller.getBoundingClientRect().right + 1,
      `${difficulty} rightmost column could not be reached`);
    const hit = doc().elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2);
    assert(hit?.closest('.cell') === rightmost, `${difficulty} rightmost cell does not receive taps`);
    press('Flag mode', '.game-controls');
    await until(() => button('Flag mode', '.game-controls').getAttribute('aria-pressed') === 'true', 'phone Flag mode');
    rightmost.click();
    await until(() => rightmost.classList.contains('flagged'), 'the rightmost cell can be flagged');
    assert(scroller.scrollLeft > 0, 'Flagging should preserve the horizontal scroll position');
  }

  await report(`Passed 28px minimum phone cells and far-edge flagging. Horizontal scroll at 390px: ${measurements.join(', ')}.`);
}

async function checkShortViewport() {
  await boot({ width: 390 });
  frame.style.height = '540px';
  await newGame('Hard');
  await until(() => frame.contentWindow.innerHeight === 540, '540px viewport height');
  cell(0, 0).click();
  await until(() => current()?.gameStatus === 'playing', 'the Hard board starts');
  frame.contentWindow.scrollTo(0, doc().documentElement.scrollHeight);
  await until(() => frame.contentWindow.scrollY > 0, 'the bottom of the Hard board');

  const mine = current().board.flat().findIndex(square => square.value === 'mine');
  cell(Math.floor(mine / 30), mine % 30).click();
  const result = await until(() => $('.game-result .loss'), 'visible game outcome');
  assert(result.getBoundingClientRect().top >= 0 && result.getBoundingClientRect().bottom <= 540,
    'The game outcome is outside the short viewport after scrolling');

  const longHistory = Array.from({ length: 20 }, (_, index) => fixture({ id: `history-${index}` }));
  await boot({ raw: JSON.stringify(longHistory), width: 390 });
  frame.style.height = '540px';
  press('History', '.game-controls');
  const dialog = await until(() => $('dialog[open]'), 'the long History dialog');
  const records = $('.history-list');
  const close = $('[aria-label="Close dialog"]');
  const batchDelete = $('.delete-others');
  const closeTop = close.getBoundingClientRect().top;
  const deleteTop = batchDelete.getBoundingClientRect().top;
  records.scrollTop = records.scrollHeight;
  assert(records.scrollTop > 0 && dialog.scrollTop === 0, 'Only the game records should scroll');
  assert(close.getBoundingClientRect().top === closeTop && batchDelete.getBoundingClientRect().top === deleteTop,
    'History actions scroll out of view');
}

try {
  assert(navigator.vendor === 'Apple Computer, Inc.' && navigator.userAgent.includes('Safari/'), 'The harness is not running in Safari');
  await playFirstClick();
  await report('Passed first-click safety, cascade, keyboard focus and pregame flagging.');
  await checkTimerAndHistory();
  await report('Passed timer, modal focus, pause, three difficulties, reload and history deletion.');
  await checkChordsAndOutcomes();
  await report('Passed safe chording, incorrect chording, direct loss and winning.');
  await checkStorageAndLayout();
  await report('Passed storage recovery, flag mode, dark theme, compact controls, and board scrolling at 320–1200px.');
  await checkFocusAndFinishedBoard();
  await report('Passed pointer and touch focus, keyboard outlines, and inactive board controls.');
  await checkPhoneBoardDensity();
  await checkShortViewport();
  assert(!errors.length, errors.join('\n'));
  await report('Passed visible game outcomes and pinned History actions on a short viewport. Safari flow passed.', true);
} catch (error) {
  await report(error.stack ? `${error.message}\n${error.stack}` : String(error), false);
}
