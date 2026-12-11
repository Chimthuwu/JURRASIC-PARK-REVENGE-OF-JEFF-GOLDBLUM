// Park helicopter with an open left door (-x) for the arrival. Faces +z, skids on y = 0.
import * as THREE from 'three';
import { add, joint, mat, box, ball, tube } from './geo.js';

export function createHeli() {
  const root = new THREE.Group();
  const white = mat('#e8e2d0', { roughness: 0.45 }), red = mat('#b23a2e', { roughness: 0.45 });
  const dark = mat('#20262b', { metalness: 0.5, roughness: 0.4 });
  const glass = mat('#6fa9b8', { transparent: true, opacity: 0.45, roughness: 0.1, metalness: 0.4 });

  // Cabin built from panels so the open door really shows the passenger.
  add(root, box(1.9, 0.22, 2.7), red, 0, 0.72, 0);
  add(root, box(1.9, 0.24, 2.7), white, 0, 2.62, 0);
  add(root, box(0.14, 1.75, 2.7), white, 0.9, 1.7, 0);
  add(root, box(1.9, 1.75, 0.16), white, 0, 1.7, -1.3);
  add(root, box(0.15, 0.35, 2.72), red, 0.91, 1.25, 0);
  add(root, box(0.14, 1.75, 0.35), white, -0.9, 1.7, -1.15);
  add(root, box(0.14, 1.75, 0.3), white, -0.9, 1.7, 1.2);
  add(root, ball(1, 14, 10), glass, 0, 1.65, 1.35, false).scale.set(0.96, 0.95, 0.95);
  add(root, ball(1, 12, 8), red, 0, 1.05, 1.35).scale.set(0.98, 0.5, 1.02);
  add(root, box(1.3, 0.55, 1.8), dark, 0, 3, -0.2);
  const boom = add(root, tube(0.14, 0.4, 3.8), white, 0, 2.15, -3.1);
  boom.rotation.x = Math.PI / 2;
  add(root, box(0.1, 1.25, 0.65), red, 0, 2.65, -4.85).rotation.x = -0.3;
  add(root, box(1.7, 0.07, 0.4), red, 0, 2.15, -4.4);
  for (const side of [-1, 1]) {
    add(root, tube(0.07, 0.07, 3.4, 6), dark, side * 1.05, 0.07, 0.1).rotation.x = Math.PI / 2;
    for (const z of [-0.8, 0.9]) add(root, tube(0.05, 0.05, 0.75, 6), dark, side * 0.95, 0.4, z).rotation.z = side * 0.35;
  }
  add(root, tube(0.1, 0.12, 0.45), dark, 0, 3.4, 0);
  const rotor = joint(root, 0, 3.65, 0);
  for (let i = 0; i < 4; i++) {
    const arm = joint(rotor);
    arm.rotation.y = (i * Math.PI) / 2;
    add(arm, box(0.28, 0.035, 4.4), dark, 0, 0, 2.2);
    add(arm, box(0.29, 0.04, 0.35), mat('#f2b134'), 0, 0, 4.22);
  }
  const tailRotor = joint(root, 0.22, 2.4, -4.9);
  add(tailRotor, box(0.03, 1.3, 0.12), dark);
  add(tailRotor, box(0.03, 0.12, 1.3), dark);

  const spin = (dt, speed) => {
    rotor.rotation.y += dt * 24 * speed;
    tailRotor.rotation.x += dt * 33 * speed;
  };
  return { root: root, spin, materials: [white, red] };
}
export const heliSeat = new THREE.Vector3(-0.62, 0.83, 0.15);
