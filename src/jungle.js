// Instanced vegetation, cliffs and outer canopy, so the island never visibly ends.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { random, between } from './rng.js';
import { T } from './tuning.js';

// A drooping, pointed frond running along +z.
function frond(length, width, lift, droop) {
  const n = 6, pos = [], index = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const w = Math.sin(Math.min(0.97, t + 0.08) * Math.PI) * width * (i % 2 ? 1 : 0.62);
    const y = lift * t - droop * t * t;
    pos.push(-w, y - w * 0.35, t * length, 0, y, t * length, w, y - w * 0.35, t * length);
  }
  for (let i = 0; i < n; i++) {
    const a = i * 3;
    index.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
const crown = (count, length, width, lift, droop, y) => mergeGeometries(Array.from({ length: count }, (_, i) =>
  frond(length * (0.8 + (i % 3) * 0.14), width, lift * (0.6 + (i % 4) * 0.25), droop).rotateY((i / count) * Math.PI * 2).translate(0, y, 0)));

function instances(scene, geometry, color, list, { variance = 0.12, shadow = false, side = THREE.FrontSide } = {}) {
  const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, flatShading: true, side }), list.length);
  const dummy = new THREE.Object3D(), tint = new THREE.Color(), base = new THREE.Color(color);
  list.forEach((p, i) => {
    dummy.position.set(p.x, p.y || 0, p.z);
    dummy.rotation.set(p.rx || 0, p.r ?? random() * 7, p.rz || 0);
    dummy.scale.set(p.s, p.s * (p.tall || 1), p.s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    tint.copy(base).offsetHSL(between(-0.025, 0.025), 0, between(-variance, variance) * 0.5);
    mesh.setColorAt(i, tint);
  });
  mesh.castShadow = shadow;
  mesh.frustumCulled = false;
  scene.add(mesh);
  return mesh;
}

function scatter(count, minX, maxX, minZ, maxZ, keep, make) {
  const list = [];
  for (let tries = 0; list.length < count && tries < count * 8; tries++) {
    const x = between(minX, maxX), z = between(minZ, maxZ);
    if (keep(x, z)) list.push({ x, z, ...make() });
  }
  return list;
}

const nearRuin = (x, z) => x > 11 && x < 31 && z > 3 && z < 23;
const nearPad = (x, z) => Math.hypot(x - 3, z - 47) < 15;
const nearFence = (z) => Math.abs(z + 30) < 4;
const nearOutpost = (x, z) => Math.hypot(x + 53, z + 54) < 17 ||
  Math.hypot(x - 53, z + 54) < 17 || Math.hypot(x + 45, z + 20) < 16 ||
  Math.hypot(x - 49, z + 98) < 18 || Math.hypot(x - 34, z - 26) < 21 ||
  Math.hypot(x + 16, z + 96) < 12;
const roadClear = (x,z) => {
    const north = Math.abs(x) < T.world.roadShoulder && z < 60 && z > -116;
  const loop = z < -68 && z > -114 && Math.abs(x) < 57 && Math.abs(z + 90) + Math.max(0, Math.abs(x)-24)*0.35 < 39;
  const laterals = Math.abs(z + 61) < 5 && Math.abs(x) < 49;
  return north || loop || laterals;
};

export function buildJungle(scene) {
  // Scatter predicates mean "allowed placement". Keep trunks and broad
  // canopies off the road network and landmark clearings; otherwise the
  // shoulder camera starts inside foliage and the northbound drive is hidden.
  const forest = (x, z) => !roadClear(x,z) && !nearPad(x,z) &&
    !nearOutpost(x,z) && !nearRuin(x,z) && !nearFence(z);
  const inner = (x, z) => Math.abs(x) > 9 && forest(x,z);
  const palms = [
     ...scatter(560, -72, 72, -114, 116, forest, () => ({ s: between(0.8, 1.4) })),
     ...scatter(24, -39, 39, -28, 62, inner, () => ({ s: between(0.75, 1.1) })),
  ];
  instances(scene, new THREE.CylinderGeometry(0.17, 0.32, 7, 6).translate(0, 3.5, 0), '#6b5337', palms);
  instances(scene, crown(11, 3.8, 0.62, 2.6, 3.4, 7), '#3f8043', palms, { side: THREE.DoubleSide });

   const broad = scatter(850, -74, 74, -116, 118, forest, () => ({ s: between(0.9, 1.7) }));
  instances(scene, new THREE.CylinderGeometry(0.35, 0.65, 6, 6).translate(0, 3, 0), '#4a3a28', broad);
  const blob = mergeGeometries([[0, 6.8, 0, 2.7], [1.9, 5.7, 0.5, 1.8], [-1.6, 5.9, -0.8, 2], [0.2, 5.2, 1.7, 1.6], [-0.5, 3, -1, 1.7]]
    .map(([x, y, z, r]) => new THREE.IcosahedronGeometry(r, 1).scale(1, 0.72, 1).translate(x, y, z)));
  instances(scene, blob, '#1e4d2e', broad, { variance: 0.22 });

  // Ferns: thick at the edges, thin across open ground, never on the road.
  const fern = crown(8, 1.15, 0.24, 1.25, 1.1, 0.04);
   const edge = (x, z) => Math.abs(x) > 9 && !nearRuin(x, z) && !nearOutpost(x,z) && !nearPad(x, z) && !roadClear(x,z);
   const open = (x, z) => Math.abs(x) > 5.5 && !nearRuin(x, z) && !nearOutpost(x,z) && !nearPad(x, z) && !roadClear(x,z);
   instances(scene, fern, '#4f9447', scatter(1050, -65, 65, -108, 108, edge, () => ({ s: between(0.7, 1.7) })), { side: THREE.DoubleSide, variance: 0.25 });
   instances(scene, fern, '#7fae6b', scatter(260, -22, 22, -108, 108, open, () => ({ s: between(0.25, 0.6) })), { side: THREE.DoubleSide });
  const tuft = mergeGeometries(Array.from({ length: 5 }, (_, i) => new THREE.ConeGeometry(0.035, 0.38, 3).translate(0, 0.18, 0).rotateZ((i - 2) * 0.28).rotateY(i * 1.3)));
  instances(scene, tuft, '#6a9a4a', scatter(900, -38, 38, -60, 66, (x, z) => Math.abs(x) > 4.2 && !nearPad(x, z), () => ({ s: between(0.6, 1.4) })));
  instances(scene, new THREE.DodecahedronGeometry(0.3, 0), '#6d7266', scatter(110, -30, 30, -58, 64, (x, z) => Math.abs(x) > 4.4 && Math.abs(x) < 30 && !nearPad(x, z) && !nearRuin(x, z), () => ({ s: between(0.25, 0.75), tall: 0.6 })));

  // Cliffs enclose the configured island bounds, including the north paddock.
  const rocks = [], tops = [];
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * Math.PI * 2;
    const radiusX = T.bounds.x + 5;
    const radiusZ = (T.bounds.south - T.bounds.north) / 2 + 5;
    const x = Math.cos(a) * radiusX + between(-4, 4);
    const z = (T.bounds.north + T.bounds.south) / 2 + Math.sin(a) * radiusZ + between(-4, 4);
    if (z > 70 && Math.abs(x) < 55) continue; // the sea side, where the helicopter arrives
    const s = between(7, 11), tall = between(0.9, 2);
    rocks.push({ x, z, s, tall, y: s * tall * 0.3 });
    tops.push({ x, z, s: between(1.5, 2.5), y: s * tall * 1.05 - 8 });
  }
  instances(scene, new THREE.DodecahedronGeometry(1, 1), '#56604f', rocks, { variance: 0.2 });
  instances(scene, blob, '#25583a', tops, { variance: 0.2 });

  // Canopy out to the coast, seen from the helicopter.
  const far = scatter(1150, -260, 260, -255, 245, (x, z) => Math.abs(x) > 150 || z < -140 || z > 140, () => ({ s: between(1.2, 2.3), y: -3 }));
  instances(scene, blob, '#245234', far, { variance: 0.3 });

  const vines = scatter(260, -80, 80, -122, 128, (x, z) => Math.abs(x) > 73 || (z < -45 && Math.abs(x) > 14), () => ({ s: between(0.8, 1.5), y: between(5, 8) }));
  instances(scene, new THREE.CylinderGeometry(0.045, 0.02, 4.5, 4).translate(0, -2.25, 0), '#3d5a2a', vines);
}
