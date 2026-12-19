// input.js — keyboard + mouse controls for the Lanternwing.
// Mouse position steers (offset from centre); keys always override.

export function createInput(canvas, hooks) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, active: false };
  addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) hooks.onKey(e.code);
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    mouse.y = ((e.clientY - r.top) / r.height) * 2 - 1;
    mouse.active = true;
  });
  canvas.addEventListener('pointerleave', () => { mouse.active = false; });
  canvas.addEventListener('pointerdown', () => hooks.onPointer());

  const dead = (v) => (Math.abs(v) < 0.08 ? 0 : v);
  return {
    read() {
      let pitch = 0, roll = 0, rudder = 0, throttleDelta = 0;
      if (keys.has('ArrowUp')) pitch -= 1;      // push: nose down
      if (keys.has('ArrowDown')) pitch += 1;    // pull: nose up
      if (keys.has('ArrowLeft')) roll -= 1;
      if (keys.has('ArrowRight')) roll += 1;
      if (keys.has('KeyA')) rudder -= 1;
      if (keys.has('KeyD')) rudder += 1;
      if (keys.has('KeyW')) throttleDelta += 1;
      if (keys.has('KeyS')) throttleDelta -= 1;
      if (mouse.active && pitch === 0 && roll === 0) {
        roll = dead(mouse.x) * 1.15;
        pitch = dead(-mouse.y) * 0.95;
      }
      return {
        pitch, roll, rudder, throttleDelta,
        brake: keys.has('Space'),
        boost: keys.has('ShiftLeft') || keys.has('ShiftRight'),
      };
    },
  };
}
