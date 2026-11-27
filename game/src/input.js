// input.js — keyboard and mouse, translated into one flight-control object per tick.
// Held keys steer; one-shot keys (drop, pause, confirm) are latched until read.
// The mouse steers by its offset from screen centre and its wheel works the throttle.

export function createInput(canvas) {
  const held = new Set();
  const latched = new Set();
  const mouse = { active: false, x: 0, y: 0, wheel: 0, clicked: false };

  window.addEventListener('keydown', (event) => {
    const code = event.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) event.preventDefault();
    if (!event.repeat) latched.add(code);
    held.add(code);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    mouse.active = true;
  });
  canvas.addEventListener('mouseleave', () => { mouse.active = false; });
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    mouse.wheel += event.deltaY < 0 ? 0.12 : -0.12;
  }, { passive: false });
  canvas.addEventListener('mousedown', () => { mouse.clicked = true; latched.add('MouseClick'); });

  // Read the controls for one tick. Consumes latches and wheel movement.
  function readControls() {
    let pitch = 0;
    let roll = 0;
    let throttleDelta = 0;
    if (held.has('ArrowUp') || held.has('KeyW')) pitch += 1;
    if (held.has('ArrowDown') || held.has('KeyS')) pitch -= 1;
    if (held.has('ArrowLeft') || held.has('KeyA')) roll -= 1;
    if (held.has('ArrowRight') || held.has('KeyD')) roll += 1;
    if (held.has('ShiftLeft') || held.has('ShiftRight') || held.has('KeyR')) throttleDelta += 1;
    if (held.has('ControlLeft') || held.has('ControlRight') || held.has('KeyF')) throttleDelta -= 1;

    if (mouse.active) {
      // Mouse up = climb, mouse down = descend; gentle dead zone around centre.
      const dead = 0.08;
      if (Math.abs(mouse.x) > dead) roll += clampUnit(mouse.x * 1.4);
      if (Math.abs(mouse.y) > dead) pitch += clampUnit(-mouse.y * 1.4);
    }
    throttleDelta += mouse.wheel * 8;
    mouse.wheel = 0;

    const controls = {
      pitch: clampUnit(pitch),
      roll: clampUnit(roll),
      throttleDelta,
      drop: latched.has('Space'),
      confirm: latched.has('Enter') || latched.has('Space') || latched.has('MouseClick'),
      pause: latched.has('KeyP'),
      mute: latched.has('KeyM'),
      back: latched.has('Escape'),
      anyKey: latched.size > 0,
    };
    latched.clear();
    mouse.clicked = false;
    return controls;
  }

  return { readControls };
}

function clampUnit(v) {
  return v < -1 ? -1 : v > 1 ? 1 : v;
}
