import * as THREE from 'three';
import { canvasTexture } from './geo.js';

// Code-built 1992 Jeep Wrangler (YJ) park staff vehicle: sand-beige body,
// red/orange livery stripes, round headlights, seven-slot grille, roll bar,
// door roundel, rear spare and a whip antenna. Front faces -z.
const textures = {};

function roundel() {
  if (textures.roundel) return textures.roundel;
  textures.roundel = canvasTexture(256, 256, (g, w, h) => {
    const cx = w / 2, cy = h / 2;
    g.beginPath(); g.arc(cx, cy, 106, 0, 7);
    g.strokeStyle = '#b23a2e'; g.lineWidth = 15; g.stroke();
    // Simplified animal skeleton mark inside the roundel.
    g.strokeStyle = '#b23a2e'; g.lineWidth = 9; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(78, 84); g.lineTo(104, 78); g.lineTo(122, 92); g.lineTo(146, 88);
    g.lineTo(160, 101); g.lineTo(151, 111); g.lineTo(129, 108); g.lineTo(120, 118);
    g.lineTo(139, 128); g.lineTo(158, 137); g.lineTo(146, 146); g.lineTo(123, 136);
    g.lineTo(101, 130); g.lineTo(92, 147); g.lineTo(82, 144); g.lineTo(89, 124);
    g.lineTo(78, 106); g.closePath(); g.stroke();
    g.fillStyle = '#b23a2e'; g.textAlign = 'center';
    g.font = '900 30px "Arial Narrow", Impact, sans-serif';
    g.fillText('JURASSIC', cx, 186);
    g.fillText('PARK', cx, 214);
  });
  return textures.roundel;
}

function hoodText() {
  if (textures.hood) return textures.hood;
  textures.hood = canvasTexture(512, 160, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#b23a2e'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 82px "Arial Narrow", Impact, sans-serif';
    g.fillText('JURASSIC PARK', w / 2, h / 2, w * 0.94);
  });
  return textures.hood;
}

function doorText() {
  if (textures.door) return textures.door;
  textures.door = canvasTexture(256, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#34472b'; g.textAlign = 'center';
    g.font = 'bold 30px sans-serif';
    g.fillText('PARK RANGER', w / 2, 54);
    g.font = 'bold 44px sans-serif';
    g.fillText('04', w / 2, 104);
  });
  return textures.door;
}

export function createJeep() {
  const root = new THREE.Group();

  const sand = new THREE.MeshStandardMaterial({ color: '#c3b184', roughness: 0.72, metalness: 0.08 });
  const sandDark = new THREE.MeshStandardMaterial({ color: '#a99a70', roughness: 0.78 });
  const red = new THREE.MeshStandardMaterial({ color: '#b23a2e', roughness: 0.62 });
  const orange = new THREE.MeshStandardMaterial({ color: '#d9822b', roughness: 0.66 });
  const black = new THREE.MeshStandardMaterial({ color: '#1d201d', roughness: 0.85 });
  const steel = new THREE.MeshStandardMaterial({ color: '#8d968c', metalness: 0.7, roughness: 0.34 });
  const chrome = new THREE.MeshStandardMaterial({ color: '#c8ccc4', metalness: 0.85, roughness: 0.22 });
  const cream = new THREE.MeshStandardMaterial({ color: '#f4efdc', roughness: 0.5, emissive: '#3a3324', emissiveIntensity: 0.35 });
  const amber = new THREE.MeshStandardMaterial({ color: '#f0a52c', roughness: 0.42, emissive: '#6d3d05', emissiveIntensity: 0.8 });
  const glass = new THREE.MeshStandardMaterial({ color: '#9fc4c6', transparent: true, opacity: 0.3, roughness: 0.08, metalness: 0.35 });
  const seatMat = new THREE.MeshStandardMaterial({ color: '#3c423a', roughness: 0.92 });

  const box = (w, h, d, material, x, y, z, shadow = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; root.add(m); return m;
  };
  const cyl = (rt, rb, len, sides, material, x, y, z) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, len, sides), material);
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; root.add(m); return m;
  };

  // Frame, tub and hood.
  box(1.62, 0.16, 3.5, black, 0, 0.62, 0.02);
  box(1.82, 0.66, 2.28, sand, 0, 0.95, 0.72);
  box(1.86, 0.2, 2.3, sandDark, 0, 0.66, 0.72);
  box(1.78, 0.42, 1.42, sand, 0, 1.05, -0.94);
  box(1.74, 0.1, 1.36, sandDark, 0, 1.28, -0.96);
  // Fender flares.
  for (const x of [-0.94, 0.94]) {
    box(0.16, 0.26, 1.5, sand, x, 0.86, -0.9);
    box(0.16, 0.24, 1.7, sand, x, 0.84, 1.35);
  }
  // Seven-slot grille.
  box(1.72, 0.62, 0.14, sandDark, 0, 0.98, -1.68);
  for (let i = 0; i < 7; i++) box(0.11, 0.46, 0.06, black, -0.52 + i * 0.173, 0.99, -1.76, false);
  box(1.74, 0.1, 0.1, chrome, 0, 1.31, -1.72, false);
  // Round headlights and markers.
  for (const x of [-0.62, 0.62]) {
    const lamp = cyl(0.19, 0.19, 0.12, 16, chrome, x, 1.02, -1.77);
    lamp.rotation.x = Math.PI / 2;
    const glassy = cyl(0.145, 0.145, 0.05, 16, cream, x, 1.02, -1.84);
    glassy.rotation.x = Math.PI / 2;
  }
  for (const x of [-0.83, 0.83]) box(0.16, 0.12, 0.08, amber, x, 0.78, -1.76, false);
  // Bumpers and push bar.
  box(1.98, 0.2, 0.22, steel, 0, 0.7, -1.9);
  box(1.94, 0.2, 0.22, steel, 0, 0.72, 1.9);
  for (const x of [-0.42, 0.42]) cyl(0.05, 0.05, 0.7, 6, black, x, 1.05, -1.94);
  box(0.94, 0.07, 0.07, black, 0, 1.38, -1.94, false);
  // Hood lettering.
  const hood = new THREE.Mesh(new THREE.PlaneGeometry(1.34, 0.42), new THREE.MeshBasicMaterial({ map: hoodText(), transparent: true, depthWrite: false }));
  hood.rotation.x = -Math.PI / 2;
  hood.position.set(0, 1.335, -0.94);
  root.add(hood);

  // Livery stripes down each flank.
  for (const x of [-0.92, 0.92]) {
    box(0.03, 0.17, 3.02, red, x, 1.06, 0.42, false);
    box(0.03, 0.06, 3.02, orange, x, 0.94, 0.42, false);
  }
  // Door roundel and ranger number.
  for (const side of [-1, 1]) {
    const badge = new THREE.Mesh(new THREE.CircleGeometry(0.43, 24), new THREE.MeshBasicMaterial({ map: roundel(), transparent: true }));
    badge.rotation.y = side < 0 ? -Math.PI / 2 : Math.PI / 2;
    badge.position.set(side * 0.925, 1.0, 0.42);
    root.add(badge);
    const label = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.31), new THREE.MeshBasicMaterial({ map: doorText(), transparent: true }));
    label.rotation.y = side < 0 ? -Math.PI / 2 : Math.PI / 2;
    label.position.set(side * 0.93, 0.88, -0.62);
    root.add(label);
  }

  // Windshield, roll bar and cage.
  for (const x of [-0.88, 0.88]) {
    const post = box(0.1, 0.92, 0.12, black, x, 1.66, -1.3);
    post.rotation.x = -0.18;
  }
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.66, 0.82), glass);
  screen.position.set(0, 1.66, -1.31);
  screen.rotation.x = -0.18;
  root.add(screen);
  box(1.86, 0.09, 0.14, black, 0, 2.11, -1.38, true);
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.055, 6, 14, Math.PI), black);
  hoop.position.set(0, 1.32, 0.72); hoop.castShadow = true; root.add(hoop);
  for (const x of [-0.92, 0.92]) box(0.1, 0.86, 0.1, black, x, 1.6, 0.72);
  box(1.9, 0.08, 0.1, black, 0, 2.03, 0.72);
  box(0.08, 0.08, 1.6, black, 0.92, 2.03, 1.5);
  box(0.08, 0.08, 1.6, black, -0.92, 2.03, 1.5);

  // Cabin: dash, wheel, seats.
  box(1.66, 0.14, 0.4, black, 0, 1.34, -0.98);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.032, 6, 14), black);
  wheel.position.set(0.42, 1.4, -0.72); wheel.rotation.x = 1.1; root.add(wheel);
  for (const [x, z] of [[0.42, 0.34], [-0.42, 0.34], [0, 1.0]]) {
    box(0.6, 0.16, 0.56, seatMat, x, 1.26, z);
    const back = box(0.6, 0.62, 0.14, seatMat, x, 1.52, z + 0.32);
    back.rotation.x = 0.12;
  }
  // Rear bench, jerry can and spare wheel.
  box(1.5, 0.42, 0.5, seatMat, 0, 1.36, 1.5);
  box(0.42, 0.52, 0.2, matGreen(), 0.62, 1.4, 1.4);
  const spare = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.16, 10, 18), black);
  spare.position.set(0, 1.06, 1.94); spare.rotation.y = 0; root.add(spare);
  const spareHub = cyl(0.2, 0.2, 0.34, 12, steel, 0, 1.06, 1.94);
  spareHub.rotation.x = Math.PI / 2;

  // Whip antenna with amber tip.
  const antenna = cyl(0.02, 0.035, 2.1, 5, black, 0.84, 2.1, 1.5);
  antenna.rotation.z = -0.06;
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), amber);
  tip.position.set(0.78, 3.14, 1.5); root.add(tip);

  // Wheels with knobby tread.
  for (const x of [-0.93, 0.93]) for (const z of [-1.24, 1.34]) {
    const wheelMesh = cyl(0.5, 0.5, 0.36, 18, black, x, 0.5, z);
    wheelMesh.rotation.z = Math.PI / 2;
    const hub = cyl(0.21, 0.21, 0.38, 12, steel, x, 0.5, z);
    hub.rotation.z = Math.PI / 2;
    const cap = cyl(0.1, 0.1, 0.42, 8, chrome, x, 0.5, z);
    cap.rotation.z = Math.PI / 2;
    for (let k = 0; k < 10; k++) {
      const tread = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.09, 0.14), black);
      tread.position.set(x, 0.5 + Math.sin(k * 0.628) * 0.47, z + Math.cos(k * 0.628) * 0.47);
      tread.rotation.x = k * 0.628;
      root.add(tread);
    }
  }

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(2.1, 24), new THREE.MeshBasicMaterial({ color: '#11190f', transparent: true, opacity: 0.24, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  root.add(shadow);

  root.traverse((object) => { if (object.isMesh) { object.castShadow = true; object.receiveShadow = true; } });
  return { root, driver: new THREE.Group() };
}

function matGreen() {
  return new THREE.MeshStandardMaterial({ color: '#4a5d3a', roughness: 0.8 });
}
