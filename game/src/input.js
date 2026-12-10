// Keyboard turns: movement, waiting, fight choices, and the title screen's
// seed entry. Every key becomes one plain action object for the game engine.

const MOVES = {
  ArrowUp: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 },
  w: { dx: 0, dy: -1 },
  s: { dx: 0, dy: 1 },
  a: { dx: -1, dy: 0 },
  d: { dx: 1, dy: 0 },
  k: { dx: 0, dy: -1 },
  j: { dx: 0, dy: 1 },
  h: { dx: -1, dy: 0 },
  l: { dx: 1, dy: 0 },
};

const CHOICE_KEYS = { 1: 'strike', 2: 'brace', 3: 'shove', 4: 'gear', f: 'flee', F: 'flee' };

/**
 * Listen for keys and call `onAction(action)` with one of:
 * {type:'move',dx,dy} {type:'wait'} {type:'choiceKey',key} {type:'confirm'}
 * {type:'seedDigit',digit} {type:'seedBack'} {type:'help'}.
 */
export function createInput(onAction) {
  function onKey(event) {
    const key = event.key;
    if (key === 'Enter') {
      onAction({ type: 'confirm' });
      return;
    }
    if (key === '?') {
      onAction({ type: 'help' });
      return;
    }
    if (/^[0-9]$/.test(key)) {
      onAction({ type: 'seedDigit', digit: key });
      return;
    }
    if (key === 'Backspace') {
      onAction({ type: 'seedBack' });
      return;
    }
    const move = MOVES[key];
    if (move) {
      event.preventDefault();
      onAction({ type: 'move', dx: move.dx, dy: move.dy });
      return;
    }
    if (key === '.' || key === ' ') {
      event.preventDefault();
      onAction({ type: 'wait' });
      return;
    }
    const choice = CHOICE_KEYS[key];
    if (choice) onAction({ type: 'choiceKey', key: choice });
  }
  document.addEventListener('keydown', onKey);
  return {
    dispose() {
      document.removeEventListener('keydown', onKey);
    },
  };
}
