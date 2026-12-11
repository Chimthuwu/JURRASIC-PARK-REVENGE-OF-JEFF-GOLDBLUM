// A fixed-step simulation, so movement and jumps behave the same on every computer.
// step(n) takes over the clock for tests: exactly n updates, then one picture.
// A watchdog keeps the simulation going when a hidden window stops giving animation frames.
export function startLoop({ update, draw, step = 1 / 60 }) {
  let last = performance.now();
  let lastFrame = last;
  let owed = 0;
  let manual = false;
  function advance(now, cap) {
    if (!manual) {
      owed += Math.min(cap, Math.max(0, now - last) / 1000); // never try to catch up on a long pause
      while (owed >= step) { update(step); owed -= step; }
    }
    last = now;
  }
  function frame() {
    const now = performance.now();
    lastFrame = now;
    advance(now, 0.25);
    draw(manual ? 0 : owed / step);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  setInterval(() => {
    const now = performance.now();
    if (now - lastFrame > 200) advance(now, 1.05);
  }, 50);
  return {
    step(count = 1) {
      manual = true;
      owed = 0;
      for (let i = 0; i < Math.min(count, 3600); i++) update(step);
      draw(0);
    },
    resume() { manual = false; },
  };
}
