// Ammo crates: press E beside one.
import * as THREE from 'three';
import { add, joint, mat, box } from './models/geo.js';
import { T } from './tuning.js';

export function createPickups(scene) {
  const list = [...T.pickups.spots.map(([x,z]) => ({x,z,weapon:'rifle'})), ...T.pickups.shells.map(([x,z]) => ({x,z,weapon:'shotgun'}))].map(({x,z,weapon}) => {
    const root = joint(scene, x, 0, z);
    const crate = joint(root, 0, 0.45, 0);
    add(crate, box(0.75, 0.42, 0.48), mat('#4c5a2c'));
    add(crate, box(0.79, 0.09, 0.52), mat('#2f381c'), 0, 0.17, 0);
    add(crate, box(0.2, 0.43, 0.5), mat(weapon === 'shotgun' ? '#b23a2e' : '#f2b134', { emissive: weapon === 'shotgun' ? '#4a100c' : '#6a4200' }));
    const ring = add(root, new THREE.RingGeometry(0.48, 0.53, 24), new THREE.MeshBasicMaterial({ color: '#d7b875', transparent: true, opacity: 0.28 }), 0, 0.05, 0, false);
    ring.rotation.x = -Math.PI / 2;
    return { x, z, weapon, root, crate, wait: 0 };
  });
  return {
    near: (p, weapon = 'rifle', shotgunOwned = false) => list.find((c) =>
      c.wait <= 0 &&
      (c.weapon === 'rifle' || (c.weapon === 'shotgun' && shotgunOwned && weapon === 'shotgun')) &&
      Math.hypot(c.x - p.x, c.z - p.z) < T.pickups.reach) || null,
    take(c, weapon = 'rifle', currentAmmo = 0, maxReserve = Infinity, shotgunOwned = false) {
      if (!c || (c.weapon === 'shotgun' && (!shotgunOwned || weapon !== 'shotgun'))) return 0;
      const amount = weapon === 'shotgun' ? T.shotgun.shellPickup : T.pickups.amount;
      const accepted = Math.min(amount, Math.max(0, maxReserve - currentAmmo));
      if (accepted <= 0) return 0;
      c.wait = T.pickups.respawn; c.root.visible = false;
      return accepted;
    },
    update(dt) {
      for (const c of list) {
        if (c.wait > 0) { c.wait -= dt; if (c.wait <= 0) c.root.visible = true; }
      }
    },
    draw(time) {
      for (const c of list) { c.crate.position.y = 0.48 + Math.sin(time * 2.4 + c.x) * 0.07; c.crate.rotation.y = time * 0.8; }
    },
    reset() { for (const c of list) { c.wait = 0; c.root.visible = true; } },
  };
}
