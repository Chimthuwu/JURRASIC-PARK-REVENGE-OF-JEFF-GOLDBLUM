// Every number that changes how the game feels, in one place. Saved values: tuning.json.
import { createTuning } from './tune.js';

export const tuner = await createTuning({
  walk: { value: 4.2, min: 1, max: 12, label: 'Walk speed' },
  sprint: { value: 7.5, min: 2, max: 16, label: 'Sprint speed' },
  rifleDamage: { value: 15, min: 1, max: 100, label: 'Rifle damage' },
  raptorSpeed: { value: 6.8, min: 2, max: 14, label: 'Raptor run speed' },
});
export const tuning = tuner.values;

export const T = {
  jeff: { hp: 150, radius: 0.35, accel: 40, respawnDelay: 2.5, start: { x: 0, z: 42 },
    jump: 7.4, gravity: 22, coyote: 0.12, jumpBuffer: 0.14, fenceZap: 13 },
   jeep: { power: 24, brake: 22, drag: 1.05, maxSpeed: 23, reverse: 7, steer: 2.2, grip: 5.5, handbrakeGrip: 1.15, handbrakeBrake: 14, driftThreshold: 3, steerReference: 14, reach: 3.4, radius: 1.35, start: { x: -2.7, z: 41 },
     // Place the first Jeep on the helipad's northbound approach.
     spawns: [{ x: 0, z: 37, heading: -Math.PI / 2 }, { x: 12, z: 38, heading: -Math.PI / 2 }] },
   chase: { triggerRange: 78, breakAway: 22, escapeSeconds: 15, catchRange: 4.1, catchDamage: 65 },
   senses: { gunshotAlert: 72 },
  power: { smashRange: 16, repairReach: 3.4, smashCooldown: 25 },
  camera: { distance: 4.5, aimDistance: 2.7, fov: 60, aimFov: 46, shoulder: 0.6, height: 1.72,
    minPitch: -0.3, maxPitch: 1.0, keyYaw: 2.2, keyPitch: 1.3, sensitivity: 0.0026, follow: 22 },
  rifle: { rate: 9, mag: 30, reserve: 90, maxReserve: 240, reload: 1.4, range: 90, recoil: 0.006 },
    dilophosaurus: { hp: 75, radius: 0.7, speed: 4.5, damage: 12, range: 13, cooldown: 2.5, leash: 34, alertRange: 27, flare: 0.8, projectileSpeed: 13, projectileLife: 2.5, spitDamage: 10 },
    triceratops: { hp: 260, radius: 1.8, speed: 3.2, damage: 35, range: 2.8, cooldown: 3.4, leash: 38, alertRange: 27, chargeWindup: 1.1, chargeMultiplier: 2.25, chargeDuration: 1.6 },
   trex: { hp: 900, radius: 2.2, speed: 4.2, damage: 45, range: 3.4, cooldown: 2.8, leash: 52, alertRange: 42, biteWindup: 0.9, stompWindup: 1.35 },
    shotgun: { rate: 0.8, mag: 8, reserve: 24, reload: 2.2, range: 48, spread: 0.085, pellets: 8, damagePerPellet: 2.4, shellPickup: 12 },
  raptor: { hp: 60, radius: 0.55, alertRange: 30, leash: 38, huntDelay: 13, alertTime: 0.55, noCircle: 8, frontSpread: 15,
      biteDamage: 15, biteEvery: 1.1, biteWindup: 0.32, biteReach: 2.9, standOff: 2.1, waitRing: 4.8, attackers: 2,
    leapDamage: 20, leapEvery: 3, leapMin: 3.6, leapMax: 7, leapTime: 0.55 },
  packs: { raptors: [[0, -19], [-1.6, -20], [1.7, -20.4], [-3, -21.4], [3.1, -21.8]],
    dilophosaurus: [[-19,-7],[-21,-9],[-17,-10],[-22,-5]], triceratops: [[-20,-39],[-23,-41],[-17,-42]], trex: [[0,-94]],
     free: [[-34,-74],[34,-85],[-58,46]] },
  pickups: { amount: 60, reach: 2.4, respawn: 40, spots: [[-4.5, 30], [14.5, 13], [8, -3], [-10, -24], [3, -42]], shells: [[-12,-34],[-23,-36]] },
  quips: { lineCooldown: 30, gap: 3.5, idleAfter: 9 },
  intro: { length: 8, laughAt: 3.5, skipAfter: 0.5 },
  banner: 8,
    world: { roadWidth: 8.2, jeepProbeForward: 1.75, jeepProbeSide: 0.86, jeepGateOpenReach: 6, dinosaurJeepClearance: 2.65, playerJeepClearance: 1.85, shoulderCamera: 8, roadShoulder: 16 },
  // One continuous island, with the northern territory and lateral service loops
  // inside the same playable bounds.
   bounds: { x: 76, north: -118, south: 124 },
      spots: { nearRaptors: 12, nearDilo: [-19,0], nearTrike: [-20,-27], nearTrex: [0,-84], nearShotgun: [-13,-37], nearHunters: [-50,40] },
};
