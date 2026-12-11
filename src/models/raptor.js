// Code-built Velociraptor: about 3.8 m long, hip 1.2 m, head near 1.75 m. Faces +z.
// A jointed skeleton (hips, neck, head, jaw, tail chain, two-bone legs) animated in code.
import * as THREE from 'three';
import { loft, add, joint, mat, ball } from './geo.js';

const hide = new THREE.Color('#8a7a45');
const back = new THREE.Color('#56562c');
const stripe = new THREE.Color('#2b2a17');
const belly = new THREE.Color('#d3bd85');
const paint = (offset) => (x, y, z, up) => {
  if (up < -0.45) return belly;
  if (up > -0.05 && Math.sin((z + offset) * 11 + Math.abs(x) * 4) > 0.45) return stripe;
  return up > 0.5 ? back : hide;
};

export function createRaptor() {
  const root = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, flatShading: true });
  const claw = mat('#e6dcc0'), dark = mat('#241d12'), mouth = mat('#7d2d25');
  const eye = mat('#ffb21f', { emissive: '#b86a00', emissiveIntensity: 0.9 });
  const body = joint(root, 0, 1.2, 0);

  add(body, loft([[-0.45, 0, 0.15, 0.19], [-0.15, 0.02, 0.28, 0.33], [0.3, 0, 0.3, 0.36], [0.7, 0.06, 0.23, 0.28], [0.95, 0.14, 0.13, 0.17]], paint(0)), skin);

  const neck = joint(body, 0, 0.12, 0.82);
  add(neck, loft([[-0.1, -0.02, 0.15, 0.2], [0.18, 0.19, 0.12, 0.15], [0.35, 0.4, 0.11, 0.13]], paint(0.9)), skin);
  const head = joint(neck, 0, 0.42, 0.35);
  add(head, loft([[-0.1, 0.02, 0.12, 0.13], [0.07, 0.07, 0.17, 0.15], [0.28, 0.03, 0.11, 0.1], [0.55, 0.01, 0.08, 0.075], [0.66, 0, 0.04, 0.045]], paint(1.4)), skin);
  const jaw = joint(head, 0, -0.07, 0.04);
  add(jaw, loft([[0, -0.01, 0.1, 0.055], [0.3, -0.03, 0.08, 0.04], [0.56, -0.02, 0.035, 0.025]], () => belly, 8), skin);
  add(jaw, loft([[0.05, 0.03, 0.06, 0.012], [0.5, 0.012, 0.025, 0.008]], () => new THREE.Color('#7d2d25'), 6), skin);
  const tooth = new THREE.ConeGeometry(0.013, 0.06, 4);
  for (const side of [-1, 1]) {
    add(head, ball(0.037, 8, 6), eye, side * 0.138, 0.1, 0.13, false);
    add(head, ball(0.016, 6, 5), dark, side * 0.17, 0.1, 0.14, false);
    const brow = add(head, new THREE.BoxGeometry(0.06, 0.035, 0.2), mat('#3d3c20'), side * 0.13, 0.155, 0.12);
    brow.rotation.z = -side * 0.35;
    add(head, ball(0.015, 5, 4), mouth, side * 0.055, 0.045, 0.6, false);
    for (let i = 0; i < 5; i++) {
      const t = add(head, tooth, claw, side * (0.085 - i * 0.009), -0.07, 0.26 + i * 0.08, false);
      t.rotation.x = Math.PI;
    }
  }

  const tail = [];
  let parent = joint(body, 0, 0.02, -0.38);
  const radii = [0.19, 0.14, 0.1, 0.065, 0.015];
  for (let i = 0; i < 4; i++) {
    if (i) parent = joint(parent, 0, 0, -0.45);
    add(parent, loft([[-0.5, 0, radii[i + 1], radii[i + 1] * 1.15], [0.03, 0, radii[i], radii[i] * 1.15]], paint(-0.5 - i * 0.45), 8), skin);
    tail.push(parent);
  }

  const legs = [], arms = [];
  for (const side of [-1, 1]) {
    const hip = joint(body, side * 0.27, -0.02, -0.05);
    const thigh = add(hip, loft([[-0.64, 0, 0.06, 0.09], [-0.3, 0, 0.1, 0.2], [0.08, 0, 0.11, 0.2]], paint(0.2), 8), skin);
    // The loft runs along +z, so tip it to run down the leg.
    thigh.rotation.x = -Math.PI / 2;
    const knee = joint(hip, 0, -0.55, 0);
    const shin = add(knee, new THREE.CylinderGeometry(0.075, 0.048, 0.62, 7), mat('#7a6c3d'), 0, -0.28, 0);
    shin.castShadow = true;
    const ankle = joint(knee, 0, -0.56, 0);
    add(ankle, new THREE.CylinderGeometry(0.045, 0.045, 0.3, 6), mat('#6b5f36'), 0, -0.1, 0.06).rotation.x = -0.65;
    for (const toe of [-0.06, 0.06]) {
      add(ankle, new THREE.BoxGeometry(0.05, 0.06, 0.28), mat('#6b5f36'), toe, -0.22, 0.25).rotation.y = toe * 2;
      add(ankle, new THREE.ConeGeometry(0.024, 0.1, 5), dark, toe * 1.3, -0.23, 0.43).rotation.x = 1.9;
    }
    // The raised sickle claw.
    const sickle = add(ankle, new THREE.TorusGeometry(0.1, 0.025, 5, 8, 2.2), claw, -side * 0.1, -0.1, 0.2);
    sickle.rotation.set(0, -Math.PI / 2, 0.2);
    legs.push({ hip, knee, ankle });

    const shoulder = joint(body, side * 0.22, -0.1, 0.68);
    add(shoulder, new THREE.CylinderGeometry(0.065, 0.045, 0.34, 6), mat('#7a6c3d'), 0, -0.15, 0);
    const elbow = joint(shoulder, 0, -0.3, 0);
    add(elbow, new THREE.CylinderGeometry(0.043, 0.032, 0.3, 6), mat('#6b5f36'), 0, -0.13, 0);
    for (const f of [-0.045, 0, 0.045]) add(elbow, new THREE.ConeGeometry(0.018, 0.14, 4), claw, f, -0.33, 0.02).rotation.x = Math.PI - 0.35;
    arms.push({ shoulder, elbow });
  }
  root.scale.setScalar(1.04);

  let phase = 0;
  // pose: { speed, attack (0..1 or 0), leap, dead (0..1), time, look (head yaw) }
  function animate(dt, pose) {
    const { speed = 0, attack = 0, leap = 0, dead = 0, time = 0, look = 0 } = pose;
    phase += dt * (speed > 0.2 ? 3 + speed * 1.45 : 0);
    const gait = Math.min(1, speed / 6);
    const swing = speed > 0.2 ? 0.32 + gait * 0.45 : 0;
    legs.forEach((leg, i) => {
      const a = phase + i * Math.PI;
      leg.hip.rotation.x = -0.55 + Math.sin(a) * swing - leap * 0.7;
      leg.knee.rotation.x = 1.1 + Math.max(0, Math.cos(a)) * swing * 1.1 - leap * 0.4;
      leg.ankle.rotation.x = -0.55 - Math.max(0, Math.cos(a)) * swing * 0.5 + leap * 0.5;
    });
    const bite = Math.sin(Math.min(1, attack) * Math.PI);
    body.position.y = 1.2 + Math.abs(Math.cos(phase)) * 0.07 * gait + Math.sin(time * 2.2) * 0.012;
    body.position.z = bite * 0.3;
    body.rotation.x = gait * 0.1 + bite * 0.16 - leap * 0.35;
    body.rotation.z = 0;
    neck.rotation.set(-gait * 0.1 + bite * 0.4 + Math.sin(time * 1.7) * 0.04, look * 0.5, 0);
    head.rotation.set(gait * 0.05 - bite * 0.25, look * 0.5, 0);
    jaw.rotation.x = attack > 0 ? 0.2 + bite * 0.5 : 0.06 + Math.max(0, Math.sin(time * 0.9)) * 0.1;
    tail.forEach((t, i) => t.rotation.set(0.04 - body.rotation.x * 0.2, Math.sin(time * 2.4 + phase * 0.5 - i * 0.7) * (0.07 + gait * 0.08), 0));
    arms.forEach((arm) => {
      arm.shoulder.rotation.x = -0.35 - bite * 0.9 - leap * 1.1;
      arm.elbow.rotation.x = -0.9 + bite * 0.4;
    });
    if (dead > 0) {
      // Topple onto its side, legs curling, head and tail going slack.
      const k = 1 - (1 - dead) ** 3;
      body.rotation.z = k * 1.5;
      body.position.y = 1.2 - k * 0.9;
      neck.rotation.x = k * 0.55;
      jaw.rotation.x = k * 0.45;
      legs.forEach((leg) => { leg.hip.rotation.x = -0.9 * k; leg.knee.rotation.x = 1.5 * k; });
      tail.forEach((t) => t.rotation.set(-0.05 * k, 0.12 * k, 0));
    }
  }
  animate(0, {});
  return { root, animate };
}
