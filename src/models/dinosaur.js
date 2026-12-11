import * as THREE from 'three';
import { add, joint, mat, ball, box } from './geo.js';

// Original low-poly silhouettes, assembled from jointed primitive anatomy.
export function createDinosaur(type) {
  const root = new THREE.Group();
  // Restrained naturalistic pigments: avoid the old fluorescent lime toy look.
  const palettes = {
    dilophosaurus: ['#766b45', '#c1aa79'], triceratops: ['#566247', '#b6a77d'],
    trex: ['#393d32', '#ab8b5d'], hunter: ['#70694a', '#c0aa7d'],
  };
  const [skinColor, bellyColor] = palettes[type] || palettes.hunter;
  const skin = mat(skinColor, { emissive: skinColor, emissiveIntensity: 0.07, roughness: 0.88 }), belly = mat(bellyColor, { emissive: bellyColor, emissiveIntensity: 0.04 }), dark = mat('#30261e'), boneMat = mat('#e4d7ad'), eye = mat('#e6b03d', { emissive: '#714000' });
  const body = joint(root, 0, type === 'trex' ? 2.15 : type === 'triceratops' ? 1.25 : 1.05, 0);
  const scale = type === 'trex' ? 2.25 : type === 'triceratops' ? 1.8 : 1;
  const torso = add(body, new THREE.SphereGeometry(1, type === 'dilophosaurus' ? 12 : 10, 7), skin, 0, 0, 0);
  torso.scale.set(type === 'dilophosaurus' ? 0.42 : 0.58 * scale,
    (type === 'dilophosaurus' ? 0.39 : 0.48) * scale,
    (type === 'dilophosaurus' ? 1.22 : 1.05) * scale);
  add(body, new THREE.SphereGeometry(0.5, 8, 6), belly, 0, -0.17 * scale, 0.18 * scale).scale.set(0.85, 0.55, 1.5);
  const neck = joint(body, 0, 0.12 * scale, 0.68 * scale);
  add(neck, new THREE.CylinderGeometry(0.18 * scale, 0.3 * scale, 0.95 * scale, 7), skin, 0, 0.28 * scale, 0.3 * scale).rotation.x = -0.52;
  const head = joint(neck, 0, 0.55 * scale, 0.58 * scale);
  add(head, new THREE.BoxGeometry(0.52 * scale, 0.43 * scale, 0.95 * scale), skin, 0, 0, 0.2 * scale);
  add(head, new THREE.BoxGeometry(0.45 * scale, 0.18 * scale, 0.8 * scale), belly, 0, -0.18 * scale, 0.32 * scale);
  if (type === 'trex') {
    // Heavy brow and a separate lower jaw make the boss read as a skull, not a block.
    add(head, new THREE.BoxGeometry(0.62 * scale, 0.22 * scale, 0.63 * scale), dark, 0, 0.22 * scale, 0.47 * scale);
    add(head, new THREE.BoxGeometry(0.45 * scale, 0.17 * scale, 0.78 * scale), belly, 0, -0.31 * scale, 0.34 * scale);
    for (const side of [-1, 1]) {
      add(head, ball(0.075 * scale, 7, 5), eye, side * 0.28 * scale, 0.16 * scale, 0.48 * scale, false);
      for (let i=0;i<3;i++) {
        const tooth=add(head,new THREE.ConeGeometry(0.055*scale,0.17*scale,4),boneMat,side*0.19*scale,-0.23*scale,(0.12+i*0.2)*scale);
        tooth.rotation.x=Math.PI;
      }
    }
    // Small, tucked two-fingered arms are a strong tyrannosaur silhouette cue.
    for (const side of [-1, 1]) {
      const arm = joint(body, side * 0.48 * scale, -0.02 * scale, 0.42 * scale);
      arm.rotation.z = side * 0.18;
      add(arm, new THREE.CylinderGeometry(0.075 * scale, 0.055 * scale, 0.42 * scale, 6),
        skin, side * 0.03 * scale, -0.2 * scale, 0.08 * scale);
      for (const digit of [-1, 1]) add(arm, new THREE.ConeGeometry(0.035 * scale, 0.17 * scale, 5),
        boneMat, side * 0.03 * scale + digit * 0.06 * scale, -0.39 * scale, 0.12 * scale).rotation.x = Math.PI;
    }
  }
  let frill = null;
  if (type === 'dilophosaurus') {
    // Long, low tail and slender neck distinguish this small ambush hunter
    // from the heavier two-legged theropods.
    add(body, new THREE.ConeGeometry(0.31, 2.25, 8), skin, 0, -0.08, -1.55).rotation.x = -Math.PI / 2;
    const throat = add(neck, new THREE.CylinderGeometry(0.14, 0.22, 0.78, 8), belly, 0, 0.32, 0.32);
    throat.rotation.x = -0.52;
    frill = new THREE.Group(); head.add(frill); frill.position.set(0, 0.06, -0.12);
    const frillMat = mat('#a84c31', { emissive: '#4d2015', emissiveIntensity: 0.08, side: THREE.DoubleSide });
    const fan = add(frill, new THREE.CircleGeometry(0.58, 10, 0, Math.PI), frillMat, 0, 0, -0.1);
    fan.scale.set(1, 1.15, 1);
    for (let i=-2;i<=2;i++) {
      const ray = add(frill, new THREE.ConeGeometry(0.075, 0.42, 5), frillMat, i*0.18, 0.31, -0.09);
      ray.rotation.z = -i*0.28;
    }
    frill.scale.set(0.48, 0.48, 0.72);
  }
  for (const side of [-1, 1]) {
    add(head, ball(0.065 * scale, 7, 5), eye, side * 0.23 * scale, 0.12 * scale, 0.38 * scale, false);
    if (type === 'dilophosaurus') {
       const crest = add(head, new THREE.ConeGeometry(0.16, 0.55, 6), mat('#786746'), side * 0.2, 0.42, 0.05);
      crest.rotation.z = side * 0.35;
    }
    if (type === 'triceratops') {
      const horn = add(head, new THREE.ConeGeometry(0.12, 0.68, 5), mat('#e4d7ad'), side * 0.22, 0.31, 0.55 * scale);
      horn.rotation.x = Math.PI / 2;
      add(head, new THREE.ConeGeometry(0.1, 0.58, 5), mat('#e4d7ad'), side * 0.42, 0.03, -0.02);
    }
  }
  if (type === 'triceratops') {
     const frillMat = mat('#667451', { roughness: 0.93 });
     add(head, new THREE.SphereGeometry(0.7, 12, 8), frillMat, 0, 0.12, -0.35).scale.set(1.45, 1.18, 0.34);
     add(head, new THREE.ConeGeometry(0.15, 0.72, 5), boneMat, 0, 0.44, 0.62).rotation.x = Math.PI / 2;
     for (let i = -3; i <= 3; i++) {
       const spike = add(head, new THREE.ConeGeometry(0.075, 0.34, 5), boneMat,
         i * 0.19, 0.48 + (1 - Math.abs(i) / 4) * 0.13, -0.58);
       spike.rotation.x = -0.2;
     }
  }
  const tail = joint(body, 0, -0.05 * scale, -0.65 * scale);
  add(tail, new THREE.ConeGeometry(0.42 * scale, 1.9 * scale, 7), skin, 0, 0, -0.7 * scale).rotation.x = -Math.PI / 2;
  const legs = [];
  const legPositions = type === 'triceratops'
    ? [[-0.34,-0.42],[0.34,-0.42],[-0.34,0.38],[0.34,0.38]]
    : [[-0.34,-0.25],[0.34,-0.25]];
  for (const [side, foreAft] of legPositions) {
    const leg = joint(body, side * scale, -0.3 * scale, foreAft * scale);
    add(leg, new THREE.CylinderGeometry(0.13 * scale, 0.09 * scale, 0.75 * scale, 6), skin, 0, -0.42 * scale, 0);
    add(leg, box(0.34 * scale, 0.14 * scale, 0.48 * scale), dark, 0, -0.8 * scale, 0.13 * scale);
    legs.push(leg);
  }
  const arms = [];
  for (const side of [-1, 1]) {
    const arm = joint(body, side * 0.42 * scale, -0.02 * scale, 0.38 * scale);
    add(arm, new THREE.CylinderGeometry(0.07 * scale, 0.05 * scale, 0.38 * scale, 5), skin, 0, -0.17 * scale, 0.1 * scale).rotation.x = -0.5;
    arms.push(arm);
  }
  return {
    root,
    animate(dt, pose = {}) {
      const gait = pose.speed > 0 ? Math.sin((pose.time || 0) * 7) : Math.sin((pose.time || 0) * 1.7) * 0.04;
       const time = pose.time || 0;
        body.rotation.x = pose.windup ? -0.12 + Math.sin(time*17)*0.035 : pose.attack ? Math.sin(time * 9) * 0.18 : 0;
        head.rotation.x = (pose.roar ? -0.42 : 0) + (pose.attack ? Math.sin(time * 8) * 0.12 : 0);
        head.rotation.y = pose.look || 0;
        if (frill) {
          const flare = pose.flare ? 1 : 0.48;
          frill.scale.set(THREE.MathUtils.lerp(frill.scale.x, flare, Math.min(1, dt*12)),
            THREE.MathUtils.lerp(frill.scale.y, flare, Math.min(1, dt*12)), 1);
        }
       body.rotation.z = pose.flinch ? Math.sin(time * 38) * 0.11 : 0;
      body.position.y = (type === 'trex' ? 2.15 : type === 'triceratops' ? 1.25 : 1.05) + Math.abs(gait) * 0.06;
        legs.forEach((l, i) => {
          const paw = pose.windup && type === 'triceratops' && i < 2 ? Math.max(0, Math.sin(time * 16)) * 0.65 : 0;
          l.rotation.x = paw + gait * (i % 2 ? -1 : 1) * 0.45;
        });
      arms.forEach((a, i) => { a.rotation.x = gait * (i ? 1 : -1) * 0.25; });
       tail.rotation.y = Math.sin(time * 1.4) * 0.13;
      if (pose.dead) { body.rotation.z = pose.dead * 1.2; body.position.y -= pose.dead * 0.55; }
    },
  };
}
