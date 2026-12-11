// Small helpers for the code-built low-poly models.
import * as THREE from 'three';

const cache = new Map();
export function mat(color, options = {}) {
  const key = color + JSON.stringify(options);
  if (!cache.has(key)) cache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.82, flatShading: true, ...options }));
  return cache.get(key);
}

export function add(parent, geometry, material, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function joint(parent, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const ball = (r, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);
export const tube = (top, bottom, length, sides = 8) => new THREE.CylinderGeometry(top, bottom, length, sides);

// A smooth body along +z from cross-sections [z, y, halfWidth, halfHeight].
// paint(x, y, z, upness) returns a THREE.Color for vertex colouring.
export function loft(sections, paint, sides = 10) {
  const positions = [], colors = [], index = [];
  const rows = [];
  for (let i = 0; i < sections.length - 1; i++) {
    for (let k = 0; k < 3; k++) rows.push(sections[i].map((v, n) => v + (sections[i + 1][n] - v) * (k / 3)));
  }
  rows.push(sections[sections.length - 1]);
  const first = rows[0], lastRow = rows[rows.length - 1];
  rows.unshift([first[0], first[1], 0.001, 0.001]);
  rows.push([lastRow[0], lastRow[1], 0.001, 0.001]);
  for (const [z, y, w, h] of rows) {
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      const px = Math.sin(a) * w, py = y + Math.cos(a) * h;
      positions.push(px, py, z);
      const c = paint(px, py, z, Math.cos(a));
      colors.push(c.r, c.g, c.b);
    }
  }
  for (let r = 0; r < rows.length - 1; r++) {
    for (let s = 0; s < sides; s++) {
      const a = r * (sides + 1) + s, b = a + sides + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1); // wound to face outward
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export function canvasTexture(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  paint(canvas.getContext('2d'), width, height);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
