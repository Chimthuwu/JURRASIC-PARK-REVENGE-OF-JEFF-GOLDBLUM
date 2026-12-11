// Original stylised caricature: lanky, curls, glasses, open black shirt, khakis. Faces +z.
import * as THREE from 'three';
import { add, joint, mat, box, ball, tube } from './geo.js';

export function createJeff({ armed = true } = {}) {
  const root = new THREE.Group();
  const skin = mat('#c99a7a'), shirt = mat('#17181c', { roughness: 0.6 }), khaki = mat('#b59c6b');
  const hair = mat('#2a211d'), grey = mat('#6d625b'), frame = mat('#0c0c0e', { roughness: 0.3, metalness: 0.4 });
  const boot = mat('#4a3322'), belt = mat('#32251a'), steel = mat('#2a2e30', { metalness: 0.7, roughness: 0.4 });
  const wood = mat('#6e4324');

  // Mirrored so the rifle sits in his right hand (he faces +z, so his right is -x).
  const mirror = joint(root);
  mirror.scale.x = -1;
  const hips = joint(mirror, 0, 1.04, 0);
  add(hips, box(0.34, 0.16, 0.21), khaki);
  add(hips, box(0.355, 0.055, 0.225), belt, 0, 0.08, 0);
  add(hips, box(0.07, 0.045, 0.02), mat('#d9b75c', { metalness: 0.6 }), 0, 0.08, 0.12);

  const legs = [], arms = [];
  for (const side of [-1, 1]) {
    const hip = joint(hips, side * 0.1, -0.04, 0);
    add(hip, tube(0.095, 0.072, 0.5), khaki, 0, -0.24, 0);
    const knee = joint(hip, 0, -0.48, 0);
    add(knee, tube(0.073, 0.058, 0.46), khaki, 0, -0.22, 0);
    add(knee, box(0.13, 0.11, 0.26), boot, 0, -0.47, 0.05);
    legs.push({ hip, knee });
  }

  const chest = joint(hips, 0, 0.1, 0);
  add(chest, tube(0.225, 0.165, 0.56, 8), shirt, 0, 0.28, 0).scale.z = 0.62;
  // Open collar, chest and a thin chain.
  const vee = add(chest, new THREE.ConeGeometry(0.075, 0.25, 3), skin, 0, 0.43, 0.121);
  vee.rotation.set(Math.PI - 0.08, 0, 0);
  vee.scale.z = 0.25;
  add(chest, new THREE.TorusGeometry(0.055, 0.005, 4, 12, Math.PI), mat('#d8c27a', { metalness: 0.8 }), 0, 0.5, 0.14).rotation.z = Math.PI;
  for (const side of [-1, 1]) {
    const lapel = add(chest, box(0.05, 0.22, 0.025), shirt, side * 0.085, 0.47, 0.14);
    lapel.rotation.z = -side * 0.42;
    add(chest, ball(0.085), shirt, side * 0.215, 0.49, 0);
    const shoulder = joint(chest, side * 0.265, 0.49, 0);
    add(shoulder, tube(0.065, 0.052, 0.34), shirt, 0, -0.16, 0);
    const elbow = joint(shoulder, 0, -0.33, 0);
    add(elbow, tube(0.044, 0.032, 0.31), skin, 0, -0.14, 0);
    add(elbow, tube(0.055, 0.055, 0.07), shirt, 0, -0.01, 0);
    add(elbow, box(0.065, 0.11, 0.045), skin, 0, -0.34, 0);
    arms.push({ shoulder, elbow });
  }

  add(chest, tube(0.055, 0.065, 0.14), skin, 0, 0.62, 0);
  const head = joint(chest, 0, 0.77, 0.005);
  head.scale.setScalar(1.13);
  add(head, ball(0.12, 14, 12), skin, 0, 0.015, 0).scale.set(0.93, 1.18, 1);
  // Long jaw, shadowed with stubble.
  add(head, tube(0.092, 0.052, 0.09, 8), mat('#a98371'), 0, -0.083, 0.022).scale.z = 0.95;
  add(head, new THREE.ConeGeometry(0.027, 0.085, 5), skin, 0, -0.005, 0.127).rotation.x = -0.12;
  add(head, box(0.07, 0.012, 0.012), mat('#7c4238'), 0, -0.065, 0.107);
  for (const side of [-1, 1]) {
    add(head, ball(0.013, 8, 6), mat('#241712'), side * 0.045, 0.028, 0.107);
    add(head, box(0.065, 0.016, 0.022), hair, side * 0.047, 0.072, 0.11).rotation.z = side * -0.1;
    add(head, new THREE.TorusGeometry(0.036, 0.0075, 5, 4), frame, side * 0.047, 0.028, 0.128).rotation.z = Math.PI / 4;
    add(head, box(0.008, 0.01, 0.13), frame, side * 0.105, 0.04, 0.063);
    add(head, ball(0.028, 8, 6), skin, side * 0.115, 0.005, 0).scale.set(0.5, 1.2, 0.9);
  }
  add(head, box(0.03, 0.007, 0.008), frame, 0, 0.04, 0.13);
  // Curls: a seeded-free spiral so the silhouette is always the same.
  const curl = new THREE.IcosahedronGeometry(0.038, 0);
  for (let i = 0; i < 80; i++) {
    const y = 1 - (i / 79) * 1.35;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const a = i * 2.39996;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (z > 0.35 && y < 0.72) continue;
    const c = add(head, curl, i % 11 === 0 ? grey : hair, x * 0.118, 0.045 + y * 0.13, z * 0.12 - 0.008, false);
    c.rotation.set(i, i * 2, 0);
    c.scale.setScalar(0.9 + (i % 3) * 0.17);
  }

  let gun = null, muzzle = null;
  if (armed) {
    gun = joint(chest, 0.14, 0.32, 0.28);
    add(gun, box(0.065, 0.11, 0.38), steel);
    add(gun, box(0.06, 0.1, 0.24), wood, 0, -0.025, -0.29).rotation.x = -0.14;
    add(gun, box(0.07, 0.07, 0.2), wood, 0, -0.01, 0.28);
    add(gun, tube(0.018, 0.018, 0.34, 6), steel, 0, 0.015, 0.52).rotation.x = Math.PI / 2;
    add(gun, box(0.05, 0.17, 0.08), steel, 0, -0.12, 0.06).rotation.x = 0.25;
    add(gun, box(0.02, 0.045, 0.1), steel, 0, 0.08, 0);
    muzzle = joint(gun, 0, 0.015, 0.72);
  }

  let phase = 0, stepped = 0;
  // pose: { speed, aiming, pitch, hurt (0..1), dead (0..1), fidget (seconds or -1), laugh, time, reload, kick }
  function animate(dt, pose) {
    const { speed = 0, aiming = false, pitch = 0, hurt = 0, dead = 0, fidget = -1, laugh = 0, time = 0, reload = 0, kick = 0 } = pose;
    const moving = speed > 0.3;
    if (moving) phase += dt * (3.2 + speed * 1.15);
    const swing = moving ? Math.min(0.85, 0.25 + speed * 0.085) : 0;
    const sprint = Math.max(0, Math.min(1, (speed - 4.4) / 3));
    legs.forEach((leg, i) => {
      const a = phase + i * Math.PI;
      leg.hip.rotation.x = Math.sin(a) * swing;
      leg.knee.rotation.x = Math.max(0, Math.cos(a + Math.PI)) * swing * 1.4;
    });
    const breath = Math.sin(time * 1.8);
    hips.position.set(0, 1.04 + Math.abs(Math.cos(phase)) * 0.05 * (moving ? 1 : 0) - sprint * 0.03, 0);
    hips.rotation.set(0, moving ? Math.sin(phase) * 0.08 : 0, 0);
    chest.rotation.set(sprint * 0.28 + breath * 0.012 - hurt * 0.35, -hips.rotation.y, hurt * 0.15);
    head.rotation.set(-sprint * 0.18 + (aiming ? -pitch * 0.4 : 0), 0, moving ? 0 : Math.sin(time * 0.7) * 0.05);
    const [left, right] = arms;
    if (gun) {
      if (aiming) {
        right.shoulder.rotation.set(-0.85 - pitch, 0, 0.12);
        right.elbow.rotation.set(-0.95, 0, -0.1);
        left.shoulder.rotation.set(-1.35 - pitch, 0, 0.5);
        left.elbow.rotation.set(-0.35, 0, 0.2);
        gun.position.set(0.1, 0.4 + pitch * 0.12, 0.34 - kick * 0.07);
        gun.rotation.set(-pitch - kick * 0.12, 0, 0);
      } else if (reload > 0) {
        // Both hands bring it in front of him to swap magazines.
        right.shoulder.rotation.set(-0.35, 0, 0.1);
        right.elbow.rotation.set(-1.15, 0, -0.15);
        left.shoulder.rotation.set(-0.75, 0, 0.55);
        left.elbow.rotation.set(-1.0, 0, 0.25);
        gun.position.set(0.09, 0.22, 0.27);
        gun.rotation.set(0.35, -0.6, 0);
      } else {
        // Carried low and out to his right, where the camera behind him can see it.
        right.shoulder.rotation.set(0.05 - Math.sin(phase) * swing * 0.15, 0, 0.3);
        right.elbow.rotation.set(-0.5, 0, 0);
        left.shoulder.rotation.set(-0.1 + Math.sin(phase) * swing * 0.6, 0, -0.1);
        left.elbow.rotation.set(-0.25, 0, 0);
        gun.position.set(0.45, -0.14 + breath * 0.004, 0.27);
        gun.rotation.set(0.45, 0.4, 0);
      }
      if (reload > 0) {
        const dip = Math.sin(reload * Math.PI);
        gun.rotation.x += dip * 0.55;
        gun.rotation.z = dip * 0.7;
        left.elbow.rotation.x -= Math.sin(reload * Math.PI * 4) * 0.35;
      } else gun.rotation.z = 0;
    }
    if (fidget >= 0) {
      // Adjusts his glasses, then has a long look around.
      const raise = Math.min(1, fidget * 3) * Math.min(1, Math.max(0, (1.8 - fidget) * 3));
      left.shoulder.rotation.set(-0.1 - raise * 1.2, 0, -0.1 + raise * 0.3);
      left.elbow.rotation.set(-0.25 - raise * 2.1, 0, raise * 0.55);
      if (fidget > 1.8) head.rotation.y = Math.sin((fidget - 1.8) * 2) * 0.8;
      else head.rotation.x = raise * 0.1;
    }
    if (pose.seated) {
      // Perched in the helicopter doorway, shins dangling.
      hips.position.y = 0.55;
      legs.forEach((leg, i) => { leg.hip.rotation.x = -1.5; leg.knee.rotation.x = 1.35 + i * 0.15; });
    }
    if (laugh > 0) {
      const shake = Math.sin(time * 28) * 0.06 * laugh;
      head.rotation.set(-0.35 * laugh + shake, 0.15, 0.08);
      chest.rotation.x = -0.08 * laugh + shake * 0.6;
      right.shoulder.rotation.set(-0.5, 0, 0.35);
      right.elbow.rotation.set(-1.5, 0, 0);
    }
    if (dead > 0) {
      const k = Math.min(1, dead) ** 2;
      hips.position.y = 1.04 - k * 0.88;
      hips.rotation.x = -k * 1.5;
      chest.rotation.x = -k * 0.1;
      legs[0].knee.rotation.x = k * 0.8;
      left.shoulder.rotation.set(-0.2, 0, -k * 1.4);
      right.shoulder.rotation.set(-0.2, 0, k * 1.2);
    }
    // True once per footfall.
    const beat = Math.floor(phase / Math.PI);
    const step = moving && beat !== stepped;
    stepped = beat;
    return step;
  }
  animate(0, {});
  return { root, animate, muzzle };
}
