// Species-driven marked packs and independent, respawning corridor hunters.
import * as THREE from 'three';
import { createRaptor } from './models/raptor.js';
import { createDinosaur } from './models/dinosaur.js';
import { createPack } from './raptors.js';
import { pushOut } from './physics.js';
import { blocked, waypoint } from './nav.js';
import { between } from './rng.js';
import { T } from './tuning.js';

const specs = {
  raptors: { type: 'velociraptor', tuning: T.raptor, speed: 6.8, spawns: T.packs.raptors, count: 5, pack: 'raptors', scale: 1 },
  dilophosaurus: { type: 'dilophosaurus', tuning: T.dilophosaurus, speed: T.dilophosaurus.speed, spawns: T.packs.dilophosaurus, count: 4, pack: 'dilophosaurus' },
  triceratops: { type: 'triceratops', tuning: T.triceratops, speed: T.triceratops.speed, spawns: T.packs.triceratops, count: 3, pack: 'triceratops' },
  trex: { type: 'trex', tuning: T.trex, speed: T.trex.speed, spawns: T.packs.trex, count: 1, pack: 'trex' },
  free: { type: 'hunter', tuning: T.raptor, speed: 4.8, spawns: T.packs.free, count: 3, pack: null },
};
export function createDinosaurs(scene, events) {
  const groups = {};
  const list = [];
  const projectiles = [];
  const legacyPack = createPack(scene, events);
  for (const [key, spec] of Object.entries(specs)) {
    const group = { key, alerted: false, alertAge: 0, entities: [] };
    if (key === 'raptors') {
      group.entities = legacyPack.list;
      group.entities.forEach((d) => { d.pack = key; d.group = group; d.spec = spec; list.push(d); });
      groups[key] = group;
      continue;
    }
    spec.spawns.forEach(([x, z], index) => {
      const model = key === 'raptors' || key === 'free' ? createRaptor() : createDinosaur(spec.type);
      scene.add(model.root);
        const d = { id: `${key}-${index + 1}`, type: spec.type, pack: spec.pack, index, model, home: { x, z }, x, z, y: 0, heading: 0, hp: spec.tuning.hp, alive: true, state: 'idle', speed: 0, group, spec };
      group.entities.push(d); list.push(d);
    });
    groups[key] = group;
  }
  const system = {
    list, groups,
    packs() {
      const result = {};
      for (const key of ['raptors', 'dilophosaurus', 'triceratops', 'trex']) {
        const g = groups[key], entities = g.entities;
        result[key] = { total: entities.length, remaining: entities.filter(d => d.alive).length,
          cleared: entities.every(d => !d.alive), alerted: g.alerted,
          ...(key === 'trex' ? { hp: entities[0]?.hp ?? 0 } : {}) };
      }
      return result;
    },
    freeRoamers() {
      const g = groups.free;
      return { total: g.entities.length, remaining: g.entities.filter(d => d.alive).length, alerted: g.alerted };
    },
    reset() {
      for (const p of projectiles) scene.remove(p.mesh);
      projectiles.length = 0;
      for (const g of Object.values(groups)) {
         g.alerted = false; g.alertAge = 0; g.roarCount = 0; g.ignorePlayerUntilHome = false;
        if (g.key === 'raptors') continue;
        for (const d of g.entities) {
          d.x = d.home.x; d.z = d.home.z; d.y = 0; d.heading = 0;
          d.hp = d.spec.tuning.hp; d.alive = true; d.state = 'idle'; d.speed = 0; d.deadTime = 0;
          d.attackCd = between(0.3, 1.2); d.timer = 0; d.dead = 0; d.flinch = 0;
          d.model.root.visible = true;
        }
      }
      legacyPack.reset();
    },
    remaining(key) { return groups[key].entities.filter(d => d.alive).length; },
    alert(group) {
      if (group.alerted) return;
      if (group.key === 'raptors') { legacyPack.alert(); group.alerted = legacyPack.alerted; return; }
      group.alerted = true; group.alertAge = 0;
      for (const d of group.entities) if (d.alive) d.state = 'chase';
      events.call(group.key === 'trex' ? 1.5 : 1, group.key);
      if (group.key === 'trex') { group.roarCount = (group.roarCount || 0) + 1; events.roar?.(); }
    },
    disengage() {
      for (const g of Object.values(groups)) {
        g.alerted = false;
        for (const d of g.entities) if (d.alive) d.state = 'return';
      }
    },
    damage(d, amount) {
      if (!d?.alive) return false;
      if (d.pack === 'raptors') return legacyPack.damage(d, amount);
      d.hp = Math.max(0, d.hp - amount); d.flinch = 0.15;
      system.alert(d.group);
      if (d.hp) return false;
      d.alive = false; d.state = 'dead'; d.speed = 0; d.deadTime = 0;
      if (d.group.entities.every(v => !v.alive)) d.group.cleared = true;
      return true;
    },
    raycast(origin, direction, range) {
      const oldHit = legacyPack.raycast(origin, direction, range);
      let best = oldHit ? { ...oldHit, dinosaur: oldHit.raptor } : null;
      for (const d of list) {
        if (!d.alive || d.pack === 'raptors') continue;
        const scale = d.type === 'trex' ? 2.5 : d.type === 'triceratops' ? 1.65 : d.type === 'dilophosaurus' ? 1.15 : 1;
        // Its lean chest is easy to skim with an offset shoulder-origin ray.
        const hitScale = d.type === 'dilophosaurus' ? 2.2 : 1;
        // The ray begins at Jeff's shoulder (about 1.7m), while the T-Rex
        // body rises well above its feet. Generous overlapping spheres make
        // its torso/head hittable from that real shot line at close range.
        const rex = d.type === 'trex';
        const volumes = rex
          ? [[0, 1.25 * scale, 1.15 * scale], [.75 * scale, 1.65 * scale, .8 * scale], [-.7 * scale, 1.1 * scale, .85 * scale]]
          : [[0, 1.05 * scale, .72 * scale * hitScale], [.75 * scale, 1.5 * scale, .48 * scale * hitScale], [-.7 * scale, .9 * scale, .55 * scale * hitScale]];
        for (const [ahead, y, r] of volumes) {
          const fx = Math.sin(d.heading), fz = Math.cos(d.heading);
          const cx = d.x + fx * ahead - origin.x, cy = d.y + y - origin.y, cz = d.z + fz * ahead - origin.z;
          const along = cx * direction.x + cy * direction.y + cz * direction.z;
          if (along < 0 || along > range) continue;
          const miss = cx*cx + cy*cy + cz*cz - along*along;
          if (miss > r*r) continue;
          const hitAt = Math.max(0, along - Math.sqrt(r*r - miss));
          if (!best || hitAt < best.distance) best = { dinosaur: d, raptor: d, distance: hitAt };
        }
      }
      return best;
    },
    update(dt, player) {
      legacyPack.update(dt, player);
      groups.raptors.alerted = legacyPack.alerted;
      for (const g of Object.values(groups)) {
        if (g.key === 'raptors') continue;
        const alive = g.entities.filter(d => d.alive);
        const leash = g.key === 'trex' ? T.trex.leash : g.key === 'triceratops' ? T.triceratops.leash : g.key === 'free' ? T.raptor.leash : T.dilophosaurus.leash;
        // Detection uses its tuned radius. The larger leash supplies hysteresis
        // so alerting does not get silently clamped at the territory edge.
        const alertRange = g.key === 'trex' ? T.trex.alertRange : g.key === 'free' ? T.raptor.alertRange :
          g.key === 'triceratops' ? T.triceratops.alertRange : T.dilophosaurus.alertRange;
        if (g.key === 'trex' && g.ignorePlayerUntilHome &&
            alive.every(d => Math.hypot(d.x-d.home.x,d.z-d.home.z) < 0.6)) g.ignorePlayerUntilHome = false;
        if (player.alive && !(g.key === 'trex' && g.ignorePlayerUntilHome) &&
            alive.some(d => Math.hypot(d.x-player.x,d.z-player.z) < alertRange)) system.alert(g);
        // An alerted group can return members individually at the leash. Re-engage
        // a returned animal when Jeff approaches again; group alert is one-shot.
        if (player.alive && g.alerted) {
          for (const d of alive) {
            if ((d.state === 'idle' || d.state === 'return') &&
                Math.hypot(d.x-d.home.x,d.z-d.home.z) < leash - 2 &&
                Math.hypot(d.x-player.x,d.z-player.z) < alertRange) {
              d.state = 'chase';
              d.timer = 0;
            }
          }
        }
        if (g.alerted) g.alertAge += dt;
        const attackers = alive.slice().sort((a,b)=>Math.hypot(a.x-player.x,a.z-player.z)-Math.hypot(b.x-player.x,b.z-player.z));
        for (const d of g.entities) {
          d.flinch = Math.max(0, d.flinch-dt);
          if (!d.alive) {
            d.dead = Math.min(1,d.dead+dt); d.deadTime=(d.deadTime||0)+dt;
            if (d.pack === null && d.deadTime > 35) {
              d.x=d.home.x; d.z=d.home.z; d.hp=d.spec.tuning.hp; d.alive=true; d.dead=0; d.deadTime=0; d.state='idle';
            }
            continue;
          }
          if ((d.pack && d.pack !== 'raptors' || d.pack === null) && d.state !== 'return') {
            const leash = d.type === 'trex' ? T.trex.leash : d.type === 'triceratops' ? T.triceratops.leash : d.pack === null ? T.raptor.leash : T.dilophosaurus.leash;
            if (Math.hypot(d.x-d.home.x,d.z-d.home.z) > leash) {
              d.state = 'return'; d.windup = ''; d.timer = 0;
            }
          }
          d.attackCd -= dt;
          const tx = d.state === 'return' ? d.home.x : player.x;
          const tz = d.state === 'return' ? d.home.z : player.z;
          const dx=tx-d.x,dz=tz-d.z,dist=Math.hypot(dx,dz)||0.01;
           if (d.state !== 'charge') d.heading += Math.max(-5*dt,Math.min(5*dt,Math.atan2(dx,dz)-d.heading));
          if (d.state === 'idle') {
            d.timer -= dt;
            if (d.timer <= 0 && player.alive) d.timer = 0.4;
            d.speed = 0;
          } else {
            const isReturn = d.state === 'return';
            let speed=d.spec.speed;
            let desired=dist;
            if (d.type === 'dilophosaurus' && !isReturn) {
              if (dist < 8) { speed *= -0.65; desired=8-dist; }
              else if (dist < 14) speed=0;
              if (dist >= 8 && dist <= 14 && d.attackCd <= 0 && player.alive && !player.vehicle && d.state !== 'flare') {
                d.state='flare'; d.timer=d.spec.tuning.flare; d.speed=0;
              }
              if (d.state === 'flare') {
                d.timer -= dt; d.speed = 0;
                if (d.timer <= 0) {
                d.state = 'chase'; d.attackCd=d.spec.tuning.cooldown;
                const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 6), new THREE.MeshBasicMaterial({ color: '#b9db3b' }));
                mesh.position.set(d.x,1.35,d.z); scene.add(mesh);
                projectiles.push({x:d.x,z:d.z,y:1.35,dx:(player.x-d.x)/dist,dz:(player.z-d.z)/dist,life:d.spec.tuning.projectileLife,mesh});
                events.spit?.();
                }
              }
            }
            if (!isReturn && d.type === 'triceratops' && dist < 13 && d.state !== 'charge' && d.state !== 'windup' && d.attackCd <= 0) {
              d.state='windup'; d.timer=d.spec.tuning.chargeWindup; events.bellow?.();
            }
            if (!isReturn && d.type === 'trex' && dist < 8 && d.state !== 'bite-windup' && d.state !== 'stomp-windup' && d.attackCd <= 0) {
              d.state = dist < 5 ? 'stomp-windup' : 'bite-windup';
              d.timer = d.state === 'stomp-windup' ? T.trex.stompWindup : T.trex.biteWindup;
            }
            if (d.state === 'bite-windup' || d.state === 'stomp-windup') {
              d.speed = 0; d.timer -= dt;
              if (d.timer <= 0) {
                const stomp = d.state === 'stomp-windup';
                 if (player.alive && !player.vehicle && dist < (stomp ? 6 : 4.7) && !blocked(d.x,d.z,player.x,player.z,0,1.6))
                  events.hurt(d.spec.tuning.damage,d,{ x: player.x-d.x, z: player.z-d.z });
                if (!stomp) events.roar?.();
                d.attackCd = d.spec.tuning.cooldown; d.state = 'chase';
              }
            }
            if (d.state === 'windup') {
              d.speed=0; speed=0; d.timer-=dt;
               if(d.timer<=0) {
                d.state='charge'; d.timer=d.spec.tuning.chargeDuration;
                d.chargeHeading = d.heading;
                d.chargeTarget = { x: d.x + Math.sin(d.heading) * 30, z: d.z + Math.cos(d.heading) * 30 };
                d.chargeHit = false;
                events.chargeDust?.();
               }
            }
            if (d.state === 'charge') {
              d.timer -= dt;
              speed *= d.spec.tuning.chargeMultiplier;
              if (d.timer <= 0) { d.state='chase'; d.attackCd=d.spec.tuning.cooldown; }
            }
            const holdingAttack = d.state === 'windup' || d.state === 'bite-windup' || d.state === 'stomp-windup';
              if (d.state === 'charge') {
                const fromX = d.x, fromZ = d.z;
                const step = Math.min(speed * dt, Math.hypot(d.chargeTarget.x-d.x,d.chargeTarget.z-d.z));
                d.x += Math.sin(d.chargeHeading) * step;
                d.z += Math.cos(d.chargeHeading) * step;
                d.speed = speed;
                if (!d.chargeHit && player.alive) {
                  const sx=d.x-fromX, sz=d.z-fromZ, denom=sx*sx+sz*sz || 1;
                  const t=Math.max(0,Math.min(1,((player.x-fromX)*sx+(player.z-fromZ)*sz)/denom));
                  const near=Math.hypot(player.x-(fromX+sx*t),player.z-(fromZ+sz*t));
                 if (!player.vehicle && near < 2.15 && !blocked(fromX,fromZ,player.x,player.z,0,1.6)) {
                    d.chargeHit=true;
                    events.hurt(d.spec.tuning.damage,d,{x:player.x-fromX,z:player.z-fromZ});
                  }
                }
             } else if (desired > (d.type==='trex'?3:d.type==='triceratops'?2.8:2.1) && !holdingAttack) {
              const target = isReturn ? {x:tx,z:tz} : {x:tx,z:tz};
              const next=waypoint(d,target,d.spec.tuning.radius), vx=next.x-d.x,vz=next.z-d.z, len=Math.hypot(vx,vz)||1;
              const step=Math.min(len,Math.abs(speed)*dt)*(speed<0?-1:1);
              d.x+=vx/len*step; d.z+=vz/len*step; d.speed=Math.abs(speed);
              if (isReturn && dist < .5) { d.state='idle'; d.speed=0; }
            } else {
              d.speed=0;
               const canAttack = !isReturn && player.alive && !player.vehicle && !blocked(d.x,d.z,player.x,player.z,0,1.6);
              const reach=d.type==='trex'?4.7:d.type==='triceratops'?3.8:2.8;
              if (canAttack && dist<reach && d.attackCd<=0 && d.type !== 'trex' && d.type !== 'triceratops') {
                d.attackCd=d.spec.tuning.cooldown || 1.1;
                events.hurt(d.spec.tuning.damage || d.spec.tuning.biteDamage || 15,d,
                  d.type === 'triceratops' ? { x: player.x-d.x, z: player.z-d.z } : null);
                if(d.type==='trex') events.roar?.();
                if(d.type==='triceratops') d.state='chase';
              }
            }
          }
          pushOut(d, d.type==='trex'?1.35:d.type==='triceratops'?1.1:0.5);
          // Keep the whole group in its authored territory after obstacle
          // push-out; the T-Rex home is the northern paddock.
          const homeDistance = Math.hypot(d.x - d.home.x, d.z - d.home.z);
          const territory = d.type === 'trex' ? T.trex.leash : d.type === 'triceratops'
            ? T.triceratops.leash : d.pack === null ? T.raptor.leash : T.dilophosaurus.leash;
          if (homeDistance > territory) {
            const scale = (territory - 0.2) / homeDistance;
            d.x = d.home.x + (d.x - d.home.x) * scale;
            d.z = d.home.z + (d.z - d.home.z) * scale;
            d.state = 'return'; d.windup = ''; d.timer = 0;
          }
        }
        if (g.key === 'free' && g.alerted && alive.every(d => d.state === 'idle' || d.state === 'return')) {
          const allHome = alive.every(d => Math.hypot(d.x-d.home.x,d.z-d.home.z) < 0.6);
          if (allHome) g.alerted = false;
        }
      }
      for (let i=projectiles.length-1;i>=0;i--) {
        const p=projectiles[i], nx=p.x+p.dx*T.dilophosaurus.projectileSpeed*dt, nz=p.z+p.dz*T.dilophosaurus.projectileSpeed*dt;
        p.life-=dt;
        if (blocked(p.x,p.z,nx,nz,0,0)) { events.splash?.(); scene.remove(p.mesh); projectiles.splice(i,1); continue; }
        p.x=nx; p.z=nz;
        p.mesh.position.set(p.x,p.y,p.z);
         if (player.alive && !player.vehicle && Math.hypot(p.x-player.x,p.z-player.z)<1.1) {
          events.splash?.(); events.hurt(T.dilophosaurus.spitDamage); events.venom?.(); scene.remove(p.mesh); projectiles.splice(i,1); continue;
        }
        if (p.life<=0) { scene.remove(p.mesh); projectiles.splice(i,1); }
      }
    },
    draw(dt,time) {
      for (const d of list) {
        if (d.pack === 'raptors') continue;
        d.model.root.visible = d.alive || d.dead < 1;
        d.model.root.position.set(d.x,d.y,d.z); d.model.root.rotation.y=d.heading;
          d.model.animate(dt,{speed:d.speed,time:time+d.index,dead:d.alive?0:d.dead,flinch:d.flinch>0,look:d.state==='idle'?Math.sin(time*0.8+d.index)*0.16:0,roar:d.state==='roar',flare:d.type==='dilophosaurus'&&d.state==='flare',windup:d.state==='windup',attack:d.state==='windup'||d.state==='charge'||d.state==='flare'||d.state==='bite-windup'||d.state==='stomp-windup'});
      }
      legacyPack.draw(dt,time);
    },
  };
  system.reset();
  return system;
}
