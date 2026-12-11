// Third-person movement and orbit camera. Pure logic on plain {x,y,z}; y is up.
// Give castRay(from, direction, length) -> distance|null from your physics world
// (Rapier: world.castRay) to keep the camera out of walls.
export const thirdPersonDefaults = {
  speed: 7, accel: 50, jumpSpeed: 9, gravity: 24, coyote: 0.12, buffer: 0.12,
  distance: 8, minDistance: 1.5, sensitivity: 0.005, minPitch: -0.2, maxPitch: 1.25,
};

export const createCharacter = (x = 0, y = 0, z = 0) => ({ x, y, z, vx: 0, vy: 0, vz: 0, heading: 0, grounded: true, sinceGround: 0, sinceAsked: 99 });
export const createOrbit = () => ({ yaw: 0, pitch: 0.45 });

export function turn(orbit, dx, dy, t = thirdPersonDefaults) {
  orbit.yaw -= dx * t.sensitivity;
  orbit.pitch = Math.max(t.minPitch, Math.min(t.maxPitch, orbit.pitch + dy * t.sensitivity));
}

// "Forward" is where the camera looks. input: {x: right, y: back}, as input.move() gives it.
export function worldMove(move, yaw) {
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  return { x: move.x * cos + move.y * sin, z: -move.x * sin + move.y * cos };
}

const toward = (from, to, by) => (from < to ? Math.min(from + by, to) : Math.max(from - by, to));

/** controls: { move: {x,y}, jumpPressed }. groundAt(x, z) gives the floor height, or null over a gap. */
export function stepCharacter(c, controls, orbit, groundAt, dt, t = thirdPersonDefaults) {
  const events = [];
  const want = worldMove(controls.move || { x: 0, y: 0 }, orbit.yaw);
  c.vx = toward(c.vx, want.x * t.speed, t.accel * dt);
  c.vz = toward(c.vz, want.z * t.speed, t.accel * dt);
  if (Math.hypot(want.x, want.z) > 0.1) c.heading = Math.atan2(want.x, want.z);
  c.sinceGround = c.grounded ? 0 : c.sinceGround + dt;
  c.sinceAsked = controls.jumpPressed ? 0 : c.sinceAsked + dt;
  if (c.sinceAsked <= t.buffer && c.sinceGround <= t.coyote) {
    c.vy = t.jumpSpeed;
    c.grounded = false;
    c.sinceAsked = c.sinceGround = 99;
    events.push('jump');
  }
  c.x += c.vx * dt;
  c.z += c.vz * dt;
  c.vy -= t.gravity * dt;
  const before = c.y;
  c.y += c.vy * dt;
  const floor = groundAt(c.x, c.z);
  const was = c.grounded;
  c.grounded = false;
  // Lands only when coming from above it, or stepping up very slightly.
  if (floor !== null && c.vy <= 0 && c.y <= floor && before >= floor - 0.35) {
    c.y = floor;
    c.vy = 0;
    c.grounded = true;
    if (!was) events.push('land');
  }
  return events;
}

/** idle, run, jump or fall: drive animations from this. */
export const motionOf = (c) => (!c.grounded ? (c.vy > 0 ? 'jump' : 'fall') : Math.hypot(c.vx, c.vz) > 0.4 ? 'run' : 'idle');

export function cameraSpot(c, orbit, castRay = () => null, t = thirdPersonDefaults) {
  const focus = { x: c.x, y: c.y + 1.2, z: c.z };
  const away = { x: Math.sin(orbit.yaw) * Math.cos(orbit.pitch), y: Math.sin(orbit.pitch), z: Math.cos(orbit.yaw) * Math.cos(orbit.pitch) };
  const hit = castRay(focus, away, t.distance);
  const far = hit === null ? t.distance : Math.max(t.minDistance, Math.min(t.distance, hit - 0.3));
  return { focus, position: { x: focus.x + away.x * far, y: focus.y + away.y * far, z: focus.z + away.z * far }, distance: far };
}
