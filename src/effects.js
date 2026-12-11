// Pooled muzzle flash, tracers and puffs.
import * as THREE from 'three';
import { canvasTexture } from './models/geo.js';
import { between } from './rng.js';

export function createEffects(scene) {
  const soft = canvasTexture(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.5, 'rgba(255,255,255,0.6)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  });
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: '#ffd277', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  const light = new THREE.PointLight('#ffb347', 0, 9, 1.5);
  flash.visible = false;
  scene.add(flash, light);
  let flashLife = 0;

  const streak = new THREE.BoxGeometry(0.025, 0.025, 1);
  const glow = new THREE.MeshBasicMaterial({ color: '#ffe3a0', transparent: true, opacity: 0.85 });
  const tracers = Array.from({ length: 8 }, () => {
    const mesh = new THREE.Mesh(streak, glow);
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, life: 0 };
  });
  const puffs = Array.from({ length: 70 }, () => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, transparent: true, depthWrite: false }));
    sprite.visible = false;
    scene.add(sprite);
    return { sprite, life: 0, max: 1, vx: 0, vy: 0, vz: 0, size: 1 };
  });
  let nextTracer = 0, nextPuff = 0;

  function puff(at, color, count = 4, size = 0.35, speed = 1.6) {
    for (let i = 0; i < count; i++) {
      const p = puffs[nextPuff++ % puffs.length];
      p.sprite.position.set(at.x, at.y, at.z);
      p.sprite.material.color.set(color);
      p.sprite.visible = true;
      p.life = p.max = between(0.25, 0.6);
      p.vx = between(-speed, speed); p.vy = between(0, speed); p.vz = between(-speed, speed);
      p.size = size * between(0.6, 1.4);
    }
  }
  return {
    puff,
    shot(from, to) {
      flash.position.copy(from);
      flash.scale.setScalar(between(0.35, 0.6));
      flash.visible = true;
      light.position.copy(from);
      light.intensity = 9;
      flashLife = 0.045;
      const t = tracers[nextTracer++ % tracers.length];
      const length = from.distanceTo(to);
      t.mesh.position.copy(from).lerp(to, 0.5);
      t.mesh.lookAt(to);
      t.mesh.scale.z = length;
      t.mesh.visible = true;
      t.life = 0.05;
    },
    clear() {
      for (const p of puffs) { p.life = 0; p.sprite.visible = false; }
    },
    update(dt) {
      flashLife -= dt;
      if (flashLife <= 0) { flash.visible = false; light.intensity = 0; }
      for (const t of tracers) { t.life -= dt; if (t.life <= 0) t.mesh.visible = false; }
      for (const p of puffs) {
        if (p.life <= 0) continue;
        p.life -= dt;
        p.vy -= dt * 2.5;
        p.sprite.position.x += p.vx * dt; p.sprite.position.y = Math.max(0.05, p.sprite.position.y + p.vy * dt); p.sprite.position.z += p.vz * dt;
        const k = Math.max(0, p.life / p.max);
        p.sprite.material.opacity = k * 0.85;
        p.sprite.scale.setScalar(p.size * (1.6 - k));
        if (p.life <= 0) p.sprite.visible = false;
      }
    },
  };
}
