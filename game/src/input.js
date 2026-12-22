// Canyon Dust Derby — input: WASD/arrows drive, Shift drifts, Space fires the held item.
// Mouse clicks start the race, fire items, and restart from the podium. M mutes.

export const keys = new Set();
let itemPressedQueued = false;
let confirmQueued = false;

export function installInput(canvas, hooks) {
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (e.repeat) return;
    keys.add(k);
    if (k === ' ') itemPressedQueued = true;
    if (k === 'enter') confirmQueued = true;
    if (k === 'm' && hooks.onMute) hooks.onMute();
    if (k === 'r' && hooks.onRestart) hooks.onRestart();
    if (hooks.onAnyGesture) hooks.onAnyGesture();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointerdown', (e) => {
    if (hooks.onAnyGesture) hooks.onAnyGesture();
    if (hooks.onClick) hooks.onClick(e);
    // A click during the race fires the item; on menus it confirms.
    itemPressedQueued = true;
    confirmQueued = true;
  });
}

// Current driving input for the player kart.
export function playerInput() {
  const up = keys.has('arrowup') || keys.has('w');
  const down = keys.has('arrowdown') || keys.has('s');
  const left = keys.has('arrowleft') || keys.has('a');
  const right = keys.has('arrowright') || keys.has('d');
  return {
    throttle: up ? 1 : down ? -1 : 0,
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    drift: keys.has('shift'),
  };
}

// Edge-triggered item button (Space or click), consumed once per press.
export function consumeItemPress() {
  const pressed = itemPressedQueued;
  itemPressedQueued = false;
  return pressed;
}

export function consumeConfirm() {
  const pressed = confirmQueued;
  confirmQueued = false;
  return pressed;
}
