// Arcade driving: throttle, brake, steering that depends on speed, grip and drift,
// checkpoints, laps and reset to track. Pure logic on a flat x/y plane.
// Status: experimental, with unit tests only.
export const carDefaults = { power: 520, brake: 900, drag: 0.9, maxSpeed: 620, reverse: 160, steer: 3.1, grip: 7, handbrakeGrip: 1.6, handbrakeBrake: 0, driftThreshold: 40, steerReference: 180 };

export const createCar = (x = 0, y = 0, heading = 0) => ({ x, y, heading, vx: 0, vy: 0, drifting: false });
export const speedOf = (car) => car.vx * Math.cos(car.heading) + car.vy * Math.sin(car.heading);

/** controls: { throttle: 0..1, brake: 0..1, steer: -1..1, handbrake } */
export function stepCar(car, controls, dt, t = carDefaults) {
  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  let ahead = car.vx * fx + car.vy * fy;
  let side = -car.vx * fy + car.vy * fx;
  ahead += (controls.throttle || 0) * t.power * dt;
  if (controls.brake) ahead = ahead > 0 ? Math.max(0, ahead - controls.brake * t.brake * dt) : Math.max(-t.reverse, ahead - controls.brake * t.power * 0.5 * dt);
  if (controls.handbrake) ahead = Math.sign(ahead) * Math.max(0, Math.abs(ahead) - (t.handbrakeBrake || 0) * dt);
  ahead *= Math.exp(-t.drag * dt);
  ahead = Math.min(t.maxSpeed, ahead);
  side *= Math.exp(-(controls.handbrake ? t.handbrakeGrip : t.grip) * dt);
  car.vx = ahead * fx - side * fy;
  car.vy = ahead * fy + side * fx;
  car.drifting = Math.abs(side) > t.driftThreshold;
  // No turning on the spot; steering reverses when backing up.
  car.heading += (controls.steer || 0) * t.steer * dt * Math.max(-1, Math.min(1, ahead / t.steerReference));
  car.x += car.vx * dt;
  car.y += car.vy * dt;
}

export function createRace(gates, laps = 3) {
  const race = {
    next: 0, lap: 0, time: 0, laps: [], done: false,
    last: gates[gates.length - 1],
    step(car, dt) {
      if (race.done) return null;
      race.time += dt;
      const gate = gates[race.next];
      if (Math.hypot(car.x - gate.x, car.y - gate.y) > gate.r) return null;
      race.last = gate;
      race.next = (race.next + 1) % gates.length;
      if (race.next) return 'checkpoint';
      race.lap++;
      race.laps.push(race.time - race.laps.reduce((a, b) => a + b, 0));
      race.done = race.lap >= laps;
      return race.done ? 'finish' : 'lap';
    },
    reset(car) { Object.assign(car, { x: race.last.x, y: race.last.y, heading: race.last.heading || 0, vx: 0, vy: 0 }); },
  };
  return race;
}
