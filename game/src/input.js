// Keyboard and mouse flight controls. Held keys give pitch/roll/throttle axes;
// one-shot presses (confirm, pause, drop, camera, mute) queue as bit flags and are
// taken once by the loop. The mouse steers by offset from screen centre and the
// wheel trims the throttle, so the game plays with keyboard, mouse, or both.
// Space is dual-purpose: a quick tap (< 200 ms) drops cargo / confirms on release,
// while holding it (or holding B) lights the afterburner via axes().boost.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_DROP = 4;
export const ACTION_CAMERA = 8;
export const ACTION_MUTE = 16;
export const ACTION_TITLE = 32;

const PITCH_UP = new Set(['KeyW', 'ArrowUp']);
const PITCH_DOWN = new Set(['KeyS', 'ArrowDown']);
const ROLL_LEFT = new Set(['KeyA', 'ArrowLeft']);
const ROLL_RIGHT = new Set(['KeyD', 'ArrowRight']);
const THR_UP = new Set(['ShiftLeft', 'ShiftRight', 'KeyR']);
const THR_DOWN = new Set(['ControlLeft', 'ControlRight', 'KeyF']);

const BOOST_HOLD_MS = 200;

export function createInput() {
  const held = new Set();
  let actions = 0;
  let spaceDownAt = 0;
  let spaceHeld = false;
  let mouseX = 0;
  let mouseY = 0;
  let mouseActive = false;
  let wheelThrottle = 0;

  window.addEventListener('keydown', (event) => {
    if (PITCH_UP.has(event.code) || PITCH_DOWN.has(event.code)
      || ROLL_LEFT.has(event.code) || ROLL_RIGHT.has(event.code)
      || THR_UP.has(event.code) || THR_DOWN.has(event.code)) {
      held.add(event.code);
      event.preventDefault();
      return;
    }
    if (event.code === 'KeyB') { held.add(event.code); return; }
    if (event.repeat) return;
    if (event.code === 'Space') {
      // Do not fire yet: release decides tap (drop/confirm) vs hold (afterburner).
      spaceHeld = true;
      spaceDownAt = performance.now();
      event.preventDefault();
    }
    else if (event.code === 'Enter') actions |= ACTION_CONFIRM;
    else if (event.code === 'KeyP') actions |= ACTION_PAUSE;
    else if (event.code === 'KeyC') actions |= ACTION_CAMERA;
    else if (event.code === 'KeyM') actions |= ACTION_MUTE;
    else if (event.code === 'Escape') actions |= ACTION_TITLE;
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
    if (event.code === 'Space' && spaceHeld) {
      spaceHeld = false;
      if (performance.now() - spaceDownAt < BOOST_HOLD_MS) {
        actions |= ACTION_DROP | ACTION_CONFIRM;
      }
      event.preventDefault();
    }
  });
  window.addEventListener('blur', () => { held.clear(); spaceHeld = false; });
  window.addEventListener('mousemove', (event) => {
    mouseX = (event.clientX / window.innerWidth) * 2 - 1;
    mouseY = (event.clientY / window.innerHeight) * 2 - 1;
    mouseActive = true;
  });
  window.addEventListener('wheel', (event) => {
    wheelThrottle += event.deltaY < 0 ? 0.08 : -0.08;
  }, { passive: true });
  window.addEventListener('pointerdown', () => { actions |= ACTION_CONFIRM; });

  function axis(upSet, downSet) {
    let v = 0;
    for (const c of upSet) if (held.has(c)) v += 1;
    for (const c of downSet) if (held.has(c)) v -= 1;
    return Math.max(-1, Math.min(1, v));
  }

  return {
    /** pitch +1 = nose up, roll +1 = bank right, throttleDelta -1..1 per step. */
    axes() {
      let pitch = axis(PITCH_UP, PITCH_DOWN);
      let roll = axis(ROLL_RIGHT, ROLL_LEFT);
      if (mouseActive) {
        if (Math.abs(mouseY) > 0.12) pitch = -mouseY;
        if (Math.abs(mouseX) > 0.12) roll = mouseX;
      }
      let throttleDelta = axis(THR_UP, THR_DOWN);
      if (wheelThrottle !== 0) {
        throttleDelta += Math.sign(wheelThrottle);
        wheelThrottle = 0;
      }
      const boost = held.has('KeyB')
        || (spaceHeld && performance.now() - spaceDownAt >= BOOST_HOLD_MS);
      return { pitch, roll, throttleDelta: Math.max(-1, Math.min(1, throttleDelta)), boost };
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
