// The gate pack: idle, alert, chase, attack, circle, return, dead.
import { createRaptor } from './models/raptor.js';
import { pushOut } from './physics.js';
import { blocked, waypoint } from './nav.js';
import { random, between } from './rng.js';
import { T, tuning } from './tuning.js';

const R = T.raptor;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function createPack(scene, events) {
  const list = T.packs.raptors.map(([x, z], i) => {
    const model = createRaptor();
    scene.add(model.root);
    return { id: `raptor-${i + 1}`, index: i, model, home: { x, z } };
  });
  const pack = { list, alerted: false, alertAge: 0, hunt: 0 };

  pack.reset = () => {
    for (const r of list) {
      Object.assign(r, { type: 'velociraptor', x: r.home.x, z: r.home.z, y: 0, heading: between(-0.4, 0.4), hp: R.hp, alive: true,
        state: 'idle', timer: 0, speed: 0, biteCd: 0, leapCd: between(0.4, 1.4), attack: null, dead: 0, flinch: 0, wander: null });
    }
    pack.alerted = false; pack.alertAge = 0; pack.hunt = 0;
  };
  pack.remaining = () => list.filter((r) => r.alive).length;

  pack.alert = () => {
    if (pack.alerted) return;
    pack.alerted = true; pack.alertAge = 0;
    for (const r of list) if (r.alive) { r.state = 'alert'; r.timer = R.alertTime + r.index * 0.07; }
    events.call(1, 'raptors');
  };
  // Jeff is gone: lope home.
  pack.disengage = () => {
    pack.alerted = false; pack.hunt = 0;
    for (const r of list) if (r.alive) { r.state = 'return'; r.attack = null; r.y = 0; }
  };

  pack.damage = (r, amount) => {
    if (!r.alive) return false;
    r.hp = Math.max(0, r.hp - amount);
    r.flinch = 0.12;
    if (!pack.alerted) pack.alert();
    if (r.hp > 0) return false;
    r.alive = false; r.state = 'dead'; r.attack = null; r.speed = 0;
    return true;
  };

  // A bite needs a clear line; only things low enough to snap over (1.6 m) are ignored.
  const reaches = (r, jeff) => !blocked(r.x, r.z, jeff.x, jeff.z, 0, 1.6);

  function travel(r, gx, gz, speed, dt, face) {
    const next = waypoint(r, { x: gx, z: gz });
    const dx = next.x - r.x, dz = next.z - r.z;
    const distance = Math.hypot(dx, dz);
    const step = Math.min(distance, speed * dt);
    if (distance > 0.05) { r.x += (dx / distance) * step; r.z += (dz / distance) * step; }
    r.speed = distance > 0.15 ? speed : 0;
    const want = face ?? (distance > 0.3 ? Math.atan2(dx, dz) : r.heading);
    r.heading += clamp(wrap(want - r.heading), -9 * dt, 9 * dt);
  }

  // jeff: { x, z, facing (angle of aim, atan2(x, z)), alive }
  pack.update = (dt, jeff) => {
    if (jeff.alive) {
      pack.hunt += dt;
      const near = list.some((r) => r.alive && Math.hypot(r.x - jeff.x, r.z - jeff.z) < R.alertRange);
      if (!pack.alerted && near) pack.alert();
    }
    if (pack.alerted) pack.alertAge += dt;

    // Nearest first, but one stuck behind a wall gives up its turn to one that can reach him.
    const rank = (r) => Math.hypot(r.x - jeff.x, r.z - jeff.z) + (reaches(r, jeff) ? 0 : 20);
    const engaged = list.filter((r) => r.alive && pack.alerted).sort((a, b) => rank(a) - rank(b));
    const attackers = new Set(engaged.slice(0, R.attackers));

    for (const r of list) {
      r.flinch = Math.max(0, r.flinch - dt);
      r.biteCd -= dt; r.leapCd -= dt;
      if (!r.alive) { r.dead = Math.min(1, r.dead + dt * 1.4); r.y = Math.max(0, r.y - dt * 4); continue; }
       if (r.state !== 'return' && Math.hypot(r.x-r.home.x,r.z-r.home.z) > R.leash) {
         r.state = 'return'; r.attack = null; r.y = 0;
       }
      const dx = r.x - jeff.x, dz = r.z - jeff.z;
      const distance = Math.hypot(dx, dz) || 0.01;
      const toJeff = Math.atan2(-dx, -dz);
      if (jeff.vehicle && r.state === 'attack') { r.state = 'chase'; r.attack = null; r.y = 0; }
      // A leashed member can re-engage only after it is back inside its
      // territory; this prevents both permanent passivity and boundary jitter.
       if (jeff.alive && (r.state === 'idle' || r.state === 'return') &&
           Math.hypot(r.x-r.home.x,r.z-r.home.z) < R.leash - 2 && distance < R.alertRange) {
        r.state = 'chase';
      }

      if (r.state === 'idle') {
        r.timer -= dt;
        if (r.timer <= 0) {
          r.timer = between(2, 5);
          r.wander = random() < 0.55 ? { x: r.home.x + between(-0.8, 0.8), z: r.home.z + between(-1.2, 1.2) } : null;
        }
        if (r.wander) travel(r, r.wander.x, r.wander.z, 1.1, dt);
        else r.speed = 0;
      } else if (r.state === 'return') {
        travel(r, r.home.x, r.home.z, tuning.raptorSpeed, dt);
        if (Math.hypot(r.x - r.home.x, r.z - r.home.z) < 0.4) { r.state = 'idle'; r.timer = 1; r.wander = null; }
      } else if (r.state === 'alert') {
        r.timer -= dt; r.speed = 0;
        r.heading += clamp(wrap(toJeff - r.heading), -7 * dt, 7 * dt);
        if (r.timer <= 0) r.state = 'chase';
      } else if (r.state === 'attack') {
        const a = r.attack;
        a.t += dt;
        r.heading += clamp(wrap(toJeff - r.heading), -8 * dt, 8 * dt);
        r.speed = 0;
        if (a.kind === 'leap') {
          const k = Math.min(1, a.t / R.leapTime);
          r.x = a.fromX + (a.toX - a.fromX) * k;
          r.z = a.fromZ + (a.toZ - a.fromZ) * k;
          r.y = Math.sin(k * Math.PI) * 1.1;
          if (k >= 1) {
            r.y = 0;
            if (jeff.alive && Math.hypot(r.x - jeff.x, r.z - jeff.z) < R.biteReach && reaches(r, jeff)) events.hurt(R.leapDamage, r);
            r.state = 'chase'; r.attack = null; r.biteCd = 0.7;
          }
        } else {
          if (!a.landed && a.t >= R.biteWindup) {
            a.landed = true;
            if (jeff.alive && distance < R.biteReach && reaches(r, jeff)) events.hurt(R.biteDamage, r);
          }
          if (a.t >= R.biteWindup * 2) { r.state = 'chase'; r.attack = null; }
        }
      } else {
        const early = pack.alertAge < R.noCircle;
        const attacker = attackers.has(r);
        let angle = Math.atan2(dx, dz); // where this raptor stands around Jeff
        const relative = wrap(angle - jeff.facing);
        const spread = (R.frontSpread * Math.PI) / 180;
        // Early on they come from the front and never slip behind him.
        if (early && Math.abs(relative) < Math.PI * 0.6) angle = jeff.facing + clamp(relative, -spread, spread);
        else if (!early && !attacker) angle += (r.index % 2 ? 0.7 : -0.7);
        const ring = attacker ? R.standOff : R.waitRing + (r.index % 3) * 0.8;
        r.state = !attacker && distance < R.waitRing + 3 ? 'circle' : 'chase';
        const far = distance > ring + 5;
        const reach = far ? distance - 3 : ring;
        let gx = jeff.x + Math.sin(angle) * reach;
        let gz = jeff.z + Math.cos(angle) * reach;
        const sees = reaches(r, jeff);
        // A spot on the wrong side of a wall is no use: go to Jeff himself.
        if (!sees || blocked(jeff.x, jeff.z, gx, gz)) { gx = jeff.x; gz = jeff.z; }
        const pace = tuning.raptorSpeed * (r.flinch > 0 ? 0.35 : r.state === 'circle' ? 0.55 : 1);
        travel(r, gx, gz, pace, dt, sees && distance < 9 ? toJeff : undefined);
        if (attacker && jeff.alive && !jeff.vehicle && sees) {
          const toX = jeff.x + (dx / distance) * 1.8, toZ = jeff.z + (dz / distance) * 1.8;
          if (distance < R.standOff + 0.6 && r.biteCd <= 0) {
            r.state = 'attack'; r.biteCd = R.biteEvery; r.attack = { kind: 'bite', t: 0, landed: false };
            events.snap(r);
          } else if (distance > R.leapMin && distance < R.leapMax && r.leapCd <= 0 && !blocked(r.x, r.z, toX, toZ, R.radius - 0.05)) {
            // The whole flight path is clear, so the leap cannot pass through anything.
            r.state = 'attack'; r.leapCd = R.leapEvery;
            r.attack = { kind: 'leap', t: 0, fromX: r.x, fromZ: r.z, toX, toZ };
             events.call(0.7, 'raptors');
          }
        }
      }
      // Keep the pack from piling into one animal, and out of walls.
      for (const other of list) {
        if (other === r || !other.alive) continue;
        const ox = r.x - other.x, oz = r.z - other.z, d = Math.hypot(ox, oz);
        if (d < 1.1 && d > 0.001) { r.x += (ox / d) * (1.1 - d) * 0.3; r.z += (oz / d) * (1.1 - d) * 0.3; }
      }
       pushOut(r, R.radius);
       // Navigation routes around scenery but cannot account for a moving
       // target outside the home range. Enforce the territory after separation
       // so an alerted pack never drags Jeff across the island.
       const homeDx = r.x - r.home.x, homeDz = r.z - r.home.z;
       const homeDistance = Math.hypot(homeDx, homeDz);
       if (homeDistance > R.leash) {
         const scale = (R.leash - 0.15) / homeDistance;
         r.x = r.home.x + homeDx * scale;
         r.z = r.home.z + homeDz * scale;
         r.state = 'return'; r.attack = null; r.y = 0;
       }
    }
  };

  pack.draw = (dt, time) => {
    for (const r of list) {
      r.model.root.position.set(r.x, r.y, r.z);
      r.model.root.rotation.y = r.heading;
      const a = r.attack;
      r.model.animate(dt, {
        speed: r.speed, time: time + r.index * 1.3, dead: r.alive ? 0 : r.dead,
        attack: a?.kind === 'bite' ? a.t / (R.biteWindup * 2) : r.state === 'alert' ? 0.5 : 0,
        leap: a?.kind === 'leap' ? Math.sin(Math.min(1, a.t / R.leapTime) * Math.PI) : 0,
        look: r.state === 'idle' ? Math.sin(time * 0.8 + r.index * 2) * 0.7 : 0,
      });
    }
  };

  // Generous hit volumes: chest, head and hindquarters. Returns the nearest hit along the ray.
  pack.raycast = (origin, direction, range) => {
    let best = null;
    for (const r of list) {
      if (!r.alive) continue;
      const fx = Math.sin(r.heading), fz = Math.cos(r.heading);
       // Broad overlapping body/head volumes avoid the skinny gaps that let the
       // final member of a moving pack survive sustained centre-screen fire.
       for (const [ahead, y, radius] of [[0.15, 1.2, 1.3], [1.35, 1.7, 1.05], [-0.9, 1.15, 1.05]]) {
        const cx = r.x + fx * ahead - origin.x, cy = r.y + y - origin.y, cz = r.z + fz * ahead - origin.z;
        const along = cx * direction.x + cy * direction.y + cz * direction.z;
        if (along < 0 || along > range) continue;
        const miss = cx * cx + cy * cy + cz * cz - along * along;
        if (miss > radius * radius) continue;
        const at = Math.max(0, along - Math.sqrt(radius * radius - miss));
        if (!best || at < best.distance) best = { raptor: r, distance: at };
      }
    }
    return best;
  };

  pack.reset();
  return pack;
}
