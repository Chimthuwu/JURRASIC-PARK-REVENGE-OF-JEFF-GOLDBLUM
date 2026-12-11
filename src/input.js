// Keyboard, mouse, touch and gamepad in one place. Call input.frame() at the start of
// each fixed step and input.clear() at the end.
const held = new Set();
const pressed = new Set();
const mouse = { x: 0.5, y: 0.5, dx: 0, dy: 0, wheel: 0 };
const touches = new Map(); // pointerId -> { x, y, fromX, fromY } as shares of the window
let padBefore = [];

const down = (code) => { if (!held.has(code)) pressed.add(code); held.add(code); };
const place = (e) => ({ x: e.clientX / innerWidth, y: e.clientY / innerHeight });
addEventListener('keydown', (e) => {
  down(e.code);
  if (e.code === 'Space' || e.code.startsWith('Arrow') || e.code === 'F8') {
    e.preventDefault();
  }
}, { capture: true });
addEventListener('keyup', (e) => held.delete(e.code));
addEventListener('mousedown', (e) => down(`Mouse${e.button}`));
addEventListener('mouseup', (e) => held.delete(`Mouse${e.button}`));
addEventListener('mousemove', (e) => { Object.assign(mouse, place(e)); mouse.dx += e.movementX; mouse.dy += e.movementY; });
addEventListener('wheel', (e) => { mouse.wheel += e.deltaY; }, { passive: true });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'touch') return;
  const at = place(e);
  touches.set(e.pointerId, { ...at, fromX: at.x, fromY: at.y });
  down('Touch');
});
addEventListener('pointermove', (e) => { const t = touches.get(e.pointerId); if (t) Object.assign(t, place(e)); });
const lift = (e) => { touches.delete(e.pointerId); if (!touches.size) held.delete('Touch'); };
addEventListener('pointerup', lift);
addEventListener('pointercancel', lift);
addEventListener('blur', () => { held.clear(); touches.clear(); });
addEventListener('gamepaddisconnected', () => { for (const code of held) if (code.startsWith('Pad')) held.delete(code); padBefore = []; });

const dead = (v) => (Math.abs(v) < 0.18 ? 0 : v);
const pad = () => navigator.getGamepads?.()[0] || null;

export const input = {
  mouse,
  touches: () => [...touches.values()],
  held: (...codes) => codes.some((c) => held.has(c)),
  pressed: (...codes) => codes.some((c) => pressed.has(c)),
  // Movement from WASD, arrows, the left stick or a drag on the left half of a touch
  // screen, never longer than 1.
  move() {
    const stick = pad();
    let x = (this.held('KeyD', 'ArrowRight') ? 1 : 0) - (this.held('KeyA', 'ArrowLeft') ? 1 : 0) + dead(stick?.axes[0] || 0);
    let y = (this.held('KeyS', 'ArrowDown') ? 1 : 0) - (this.held('KeyW', 'ArrowUp') ? 1 : 0) + dead(stick?.axes[1] || 0);
    for (const t of touches.values()) {
      if (t.fromX > 0.5) continue;
      x += dead((t.x - t.fromX) * 8);
      y += dead((t.y - t.fromY) * 8);
    }
    const length = Math.hypot(x, y);
    if (length > 1) { x /= length; y /= length; }
    return { x, y };
  },
  // Gamepad buttons appear as Pad0, Pad1 ...
  frame() {
    const buttons = pad()?.buttons.map((b) => b.pressed) || [];
    for (let i = 0; i < Math.max(buttons.length, padBefore.length); i++) {
      if (buttons[i] && !padBefore[i]) down(`Pad${i}`);
      else if (!buttons[i] && padBefore[i]) held.delete(`Pad${i}`);
    }
    padBefore = buttons;
  },
  clear() { pressed.clear(); mouse.dx = 0; mouse.dy = 0; mouse.wheel = 0; },
};
