// The park's electric paddock fences: a live grid the player has to shut down
// before a fence can be climbed. Geometry, power state and the analytic fence
// probes all live here; world.js registers the collision boxes and main.js
// applies the zaps and the climb.
import * as THREE from 'three';
import { add, mat, box, tube, canvasTexture } from './models/geo.js';
import { between, random } from './rng.js';

export const FENCE_HEIGHT = 4.2;
export const CLIMB_REACH = 2.4;
export const ZAP_REACH = 0.95;
export const CONSOLE_REACH = 2.6;

// Every paddock is a rectangle of live fence with one open service gate.
// `at` is the centre of the gap along the given side.
const PADDOCKS = [
  // The rapter pen straddles the service road, so both ends of the run are gated.
  { name: 'VELOCIRAPTOR PADDOCK', code: 'PADDOCK 01', x0: -16, z0: -28, x1: 16, z1: -6,
    gaps: [{ side: 'z1', at: 0, width: 9 }, { side: 'z0', at: 0, width: 9 }] },
  { name: 'HERBIVORE PADDOCK', code: 'PADDOCK 02', x0: -34, z0: -48, x1: -10, z1: -2,
    gaps: [{ side: 'x1', at: -20, width: 9 }] },
  // A drive-through run north of the loop, gated at both ends of the road.
  { name: 'T-REX PADDOCK', code: 'PADDOCK 03', x0: -26, z0: -104, x1: 14, z1: -84,
    gaps: [{ side: 'z1', at: 0, width: 10 }, { side: 'z0', at: 0, width: 10 }] },
];

// A rectangle as straight runs, minus the gate opening. axis 'x' runs along x
// at z = fixed; axis 'z' runs along z at x = fixed.
export function paddockSegments(p) {
  const segs = [];
  const push = (axis, fixed, a, b) => {
    const lo = Math.min(a, b), hi = Math.max(a, b);
    if (hi - lo < 0.4) return;
    segs.push({ axis, fixed, lo, hi });
  };
  const side = (key, axis, fixed, from, to) => {
    const gaps = p.gaps.filter((gap) => gap.side === key).sort((a, b) => a.at - b.at);
    let cursor = from;
    for (const gap of gaps) {
      push(axis, fixed, cursor, gap.at - gap.width / 2);
      cursor = gap.at + gap.width / 2;
    }
    push(axis, fixed, cursor, to);
  };
  side('z0', 'x', p.z0, p.x0, p.x1);
  side('z1', 'x', p.z1, p.x0, p.x1);
  side('x0', 'z', p.x0, p.z0, p.z1);
  side('x1', 'z', p.x1, p.z0, p.z1);
  return segs;
}

const signTexture = (lines, bg = '#f2b134', fg = '#17140c') => canvasTexture(512, 200, (g, w, h) => {
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#17140c'; g.lineWidth = 12; g.strokeRect(10, 10, w - 20, h - 20);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  const [first, second] = lines;
  g.font = '900 74px "Arial Narrow", Impact, sans-serif';
  g.fillText(first, w / 2, h * 0.38, w * 0.86);
  if (second) { g.font = '700 46px "Arial Narrow", Impact, sans-serif'; g.fillText(second, w / 2, h * 0.74, w * 0.86); }
});

// --- paddock gates -------------------------------------------------------
// Gates are excluded from the static collider list on purpose: their blocking
// is analytic, so a gate that swings open really is passable, for Jeff, the
// dinosaurs and the Jeep alike.
const gates = [];

// Open far enough to walk through?
export const gatePassable = (gate) => !gate || (gate.open && gate.angle > 0.55);

const gateExtent = (gate) => (gate.onX
  ? { hx: gate.half * 0.94, hz: 0.2 }
  : { hx: 0.2, hz: gate.half * 0.94 });

// The first closed gate containing (x, z), grown by pad.
export function gateAt(x, z, pad = 0) {
  for (const gate of gates) {
    if (gatePassable(gate)) continue;
    const { hx, hz } = gateExtent(gate);
    if (Math.abs(x - gate.x) < hx + pad && Math.abs(z - gate.z) < hz + pad) return gate;
  }
  return null;
}

// Circle pushed clear of every closed gate, in place.
export function gatePush(p, radius) {
  for (const gate of gates) {
    if (gatePassable(gate)) continue;
    const { hx, hz } = gateExtent(gate);
    const dx = p.x - gate.x, dz = p.z - gate.z;
    const ox = hx + radius - Math.abs(dx), oz = hz + radius - Math.abs(dz);
    if (ox <= 0 || oz <= 0) continue;
    if (ox < oz) p.x += dx < 0 ? -ox : ox;
    else p.z += dz < 0 ? -oz : oz;
  }
  return p;
}

function hazardMaterial() {
  const tex = canvasTexture(128, 64, (g, w, h) => {
    g.fillStyle = '#f2b134'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1c1a14';
    for (let x = -h; x < w + h; x += 32) {
      g.beginPath();
      g.moveTo(x, h); g.lineTo(x + 14, h); g.lineTo(x + 14 + h, 0); g.lineTo(x + h, 0);
      g.closePath(); g.fill();
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72 });
}

export function buildFences(scene) {
  const concrete = mat('#9d9a8c', { roughness: 0.95 });
  const steel = mat('#4d5256', { metalness: 0.6, roughness: 0.5 });
  const wireMat = new THREE.MeshStandardMaterial({ color: '#9aa6ab', metalness: 0.8, roughness: 0.3, emissive: '#123b52', emissiveIntensity: 0 });
  // Red when the grid is live, green when it is safe to touch.
  const lampMat = new THREE.MeshStandardMaterial({ color: '#3a1a12', emissive: '#ff2d16', emissiveIntensity: 2.1, roughness: 0.4 });
  const consoleLamp = new THREE.MeshStandardMaterial({ color: '#2a1712', emissive: '#ff2d16', emissiveIntensity: 2.4, roughness: 0.35 });

  const segments = [];
  for (const p of PADDOCKS) for (const s of paddockSegments(p)) segments.push(s);

  // --- geometry -------------------------------------------------------------
  for (const s of segments) {
    const len = s.hi - s.lo, mid = (s.lo + s.hi) / 2;
    const alongX = s.axis === 'x';
    const put = (geometry, material, at, y, shadow = false) =>
      alongX ? add(scene, geometry, material, at, y, s.fixed, shadow)
        : add(scene, geometry, material, s.fixed, y, at, shadow);
    put(box(alongX ? len : 0.62, 0.4, alongX ? 0.62 : len), concrete, mid, 0.2);
    for (let y = 0.62; y < FENCE_HEIGHT; y += (FENCE_HEIGHT - 0.62) / 9) {
      put(box(alongX ? len : 0.055, 0.055, alongX ? 0.055 : len), wireMat, mid, y);
    }
    const posts = Math.max(1, Math.round(len / 5));
    for (let i = 0; i <= posts; i++) {
      const at = s.lo + (len * i) / posts;
      put(tube(0.17, 0.2, FENCE_HEIGHT, 6), steel, at, FENCE_HEIGHT / 2, true);
      put(box(0.34, 0.24, alongX ? 0.3 : 0.24), lampMat, at, FENCE_HEIGHT + 0.12);
    }
    // Cross braces every other bay.
    for (let i = 0; i < posts; i += 2) {
      const at = s.lo + (len * (i + 0.5)) / posts;
      const brace = put(box(0.1, FENCE_HEIGHT * 0.5, 0.1), steel, at, FENCE_HEIGHT * 0.28);
      brace.rotation.z = alongX ? 0.5 : 0;
      brace.rotation.x = alongX ? 0 : 0.5;
    }
  }

  // Paddock name boards at each gate.
  const danger = signTexture(['10,000 VOLTS', 'DO NOT TOUCH']);
  for (const p of PADDOCKS) {
    const board = new THREE.MeshStandardMaterial({ map: signTexture([p.name, p.code], '#3a2013', '#f4d58a'), roughness: 0.7 });
    const gap = p.gaps[0];
    const at = gap.side === 'z1' ? { x: gap.at, z: p.z1 + 0.9 }
      : gap.side === 'z0' ? { x: gap.at, z: p.z0 - 0.9 }
        : gap.side === 'x1' ? { x: p.x1 + 0.9, z: gap.at } : { x: p.x0 - 0.9, z: gap.at };
    const facingZ = gap.side === 'z0' || gap.side === 'z1';
    const g = new THREE.Group();
    g.position.set(at.x, 0, at.z);
    g.rotation.y = facingZ ? 0 : Math.PI / 2;
    scene.add(g);
    for (const x of [-1.8, 1.8]) add(g, tube(0.09, 0.11, 2.6, 6), steel, x, 1.3, 0);
    const face = add(g, box(4.2, 1.5, 0.16), board, 0, 2.3, 0);
    face.castShadow = false;
    const warn = add(g, box(3.4, 1.3, 0.14), new THREE.MeshStandardMaterial({ map: danger, roughness: 0.7 }), 0, 1.05, 0.1);
    warn.castShadow = false;
  }

  // --- swinging gates in every paddock gap ----------------------------------
  const hazard = hazardMaterial();
  const gateSteel = mat('#3b4442', { metalness: 0.55, roughness: 0.5 });
  for (const p of PADDOCKS) {
    const centre = { x: (p.x0 + p.x1) / 2, z: (p.z0 + p.z1) / 2 };
    for (const gap of p.gaps) {
      const onX = gap.side === 'z0' || gap.side === 'z1';
      const fixed = gap.side === 'z0' ? p.z0 : gap.side === 'z1' ? p.z1
        : gap.side === 'x0' ? p.x0 : p.x1;
      const half = gap.width / 2;
      const baseYaw = onX ? 0 : -Math.PI / 2;
      const gate = {
        name: p.name, code: p.code, open: false, angle: 0, half, onX,
        x: onX ? gap.at : fixed,
        z: onX ? fixed : gap.at,
        leaves: [],
      };
      for (const end of [-1, 1]) {
        const hinge = new THREE.Group();
        hinge.position.set(onX ? gap.at + end * half : fixed, 0, onX ? fixed : gap.at + end * half);
        const base = baseYaw + (end > 0 ? Math.PI : 0);
        hinge.rotation.y = base;
        scene.add(hinge);
        const L = half, H = 3.3;
        for (const y of [0.32, 1.85, 3.22]) add(hinge, box(L, 0.09, 0.08), gateSteel, L / 2, y, 0, true);
        for (const f of [0.05, 0.5, 0.95]) add(hinge, box(0.09, H, 0.07), gateSteel, L * f, H / 2, 0, true);
        const diag = add(hinge, box(Math.hypot(L, H * 0.86), 0.07, 0.05), gateSteel, L / 2, H * 0.53, 0.03, false);
        diag.rotation.z = Math.atan2(H * 0.86, L);
        add(hinge, box(L * 0.6, 0.6, 0.05), hazard, L * 0.62, 2.62, 0.06, false);
        add(hinge, box(0.12, 0.34, 0.12), mat('#c9c2ad', { metalness: 0.5 }), L - 0.14, 1.5, 0.09, false);
        // Pick the swing direction that folds the leaf into the paddock.
        const tipAt = (s) => {
          const yaw = base + s * 0.25;
          return { x: hinge.position.x + Math.cos(yaw) * L, z: hinge.position.z - Math.sin(yaw) * L };
        };
        const away = (t) => Math.hypot(t.x - centre.x, t.z - centre.z);
        gate.leaves.push({ hinge, base, swing: away(tipAt(1)) < away(tipAt(-1)) ? 1 : -1 });
        add(scene, tube(0.2, 0.24, FENCE_HEIGHT + 0.3, 6), steel, hinge.position.x, (FENCE_HEIGHT + 0.3) / 2, hinge.position.z, true);
        add(scene, box(0.36, 0.26, 0.36), lampMat, hinge.position.x, FENCE_HEIGHT + 0.45, hinge.position.z);
      }
      gates.push(gate);
    }
  }

  // --- breaker console, in the maintenance ruin ------------------------------
  const consoleAt = { x: 20.4, z: 11.6 };
  const console = new THREE.Group();
  console.position.set(consoleAt.x, 0, consoleAt.z);
  console.rotation.y = Math.PI / 2; // face west, toward the ruin's open side
  scene.add(console);
  add(console, box(1.5, 0.14, 1.05), mat('#5c6157', { metalness: 0.4, roughness: 0.6 }), 0, 0.07, 0, true);
  add(console, box(1.4, 1.5, 0.85), mat('#39403c', { metalness: 0.35, roughness: 0.62 }), 0, 0.82, 0, true);
  add(console, box(1.44, 0.1, 0.89), mat('#cfc7ae'), 0, 1.6, 0);
  const screenMat = new THREE.MeshStandardMaterial({ color: '#12201c', emissive: '#2ee08a', emissiveIntensity: 0.6, roughness: 0.4 });
  add(console, box(0.78, 0.46, 0.06), screenMat, -0.24, 1.22, -0.44);
  add(console, box(0.16, 0.42, 0.16), mat('#b23a2e'), 0.42, 1.2, -0.42);
  add(console, box(0.42, 0.1, 0.16), mat('#20201d', { metalness: 0.6 }), 0.42, 1.44, -0.42);
  add(console, tube(0.09, 0.11, 0.22, 8), consoleLamp, -0.24, 1.62, -0.1);
  const lever = new THREE.Group();
  lever.position.set(0.3, 0.72, -0.46);
  console.add(lever);
  add(lever, tube(0.045, 0.05, 0.7, 6), mat('#c9c2ad', { metalness: 0.5 }), 0, 0.35, 0);
  add(lever, new THREE.SphereGeometry(0.11, 8, 6), mat('#b23a2e', { roughness: 0.5 }), 0, 0.72, 0);
  lever.rotation.x = -0.5;
  const cab = add(console, box(1.1, 0.5, 0.1), new THREE.MeshStandardMaterial({ map: signTexture(['GRID CONTROL', 'PADDOCK SECURITY'], '#23303a', '#e8e2d0'), roughness: 0.7 }), 0, 1.95, 0.1);
  cab.castShadow = false;

  // --- arcing sparks along a live fence -------------------------------------
  const sparkTexture = canvasTexture(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 1, 32, 32, 32);
    r.addColorStop(0, 'rgba(220,244,255,1)'); r.addColorStop(0.45, 'rgba(140,210,255,0.5)'); r.addColorStop(1, 'rgba(140,210,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  });
  const arcs = Array.from({ length: 9 }, () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: sparkTexture, color: '#cfeaff', transparent: true, opacity: 0,
      depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    s.visible = false;
    scene.add(s);
    const seg = segments[Math.floor(random() * segments.length)];
    const at = between(seg.lo, seg.hi);
    s.position.set(seg.axis === 'x' ? at : seg.fixed, between(0.9, FENCE_HEIGHT - 0.3), seg.axis === 'x' ? seg.fixed : at);
    return { s, phase: random() * 7, height: s.position.y };
  });

  let powered = true;
  let locked = false;
  let powerChanges = 0;
  let gateClock = 0;

  function probe(x, z) {
    let best = null;
    for (const s of segments) {
      let px, pz;
      if (s.axis === 'x') {
        px = Math.min(Math.max(x, s.lo), s.hi);
        pz = s.fixed;
      } else {
        px = s.fixed;
        pz = Math.min(Math.max(z, s.lo), s.hi);
      }
      const dx = x - px, dz = z - pz;
      const dist = Math.hypot(dx, dz);
      if (best && dist >= best.dist) continue;
      const inv = dist > 1e-5 ? 1 / dist : 0;
      best = {
        dist, x: px, z: pz,
        // Unit normal pointing from the fence out toward the query point.
        nx: dist > 1e-5 ? dx * inv : 0,
        nz: dist > 1e-5 ? dz * inv : 1,
        seg: s,
      };
    }
    return best;
  }

  function applyPower() {
    if (powered) {
      wireMat.emissive.set('#1b6f9c');
      wireMat.emissiveIntensity = 0.45;
      lampMat.emissive.set('#ff2d16');
      lampMat.emissiveIntensity = 2.1;
      consoleLamp.emissive.set('#ff2d16');
      consoleLamp.emissiveIntensity = 2.4;
      screenMat.emissive.set('#ff5a2a');
    } else {
      wireMat.emissive.set('#000000');
      wireMat.emissiveIntensity = 0;
      lampMat.emissive.set('#2ee06a');
      lampMat.emissiveIntensity = 1.5;
      consoleLamp.emissive.set('#2ee06a');
      consoleLamp.emissiveIntensity = 1.8;
      screenMat.emissive.set('#2ee08a');
    }
    lever.rotation.x = powered ? -0.5 : 0.55;
    for (const a of arcs) { a.s.visible = false; a.s.material.opacity = 0; }
  }
  applyPower();

  return {
    height: FENCE_HEIGHT,
    segments,
    console: consoleAt,
    probe,
    paddocks: PADDOCKS,
    gates,
    gateAt,
    gateNear(x, z, reach = 3.8) {
      let best = null;
      for (const gate of gates) {
        const distance = Math.hypot(gate.x - x, gate.z - z);
        if (distance <= reach && (!best || distance < best.distance)) best = { gate, distance };
      }
      return best;
    },
    toggleGate(gate) { gate.open = !gate.open; return gate.open; },
    resolve(position, radius) { return gatePush(position, radius); },
    isPowered: () => powered,
    // A wrecked generator means no amount of breaker-flipping helps.
    isLocked: () => locked,
    lockPower(on) {
      locked = !!on;
      if (locked) { powered = false; applyPower(); }
      return locked;
    },
    setPower(on) {
      if (on && locked) return powered;
      powered = !!on;
      powerChanges++;
      applyPower();
      return powered;
    },
    togglePower() { return this.setPower(!powered); },
    // Called once a frame by world.update.
    update(time) {
      const dt = gateClock ? Math.min(0.08, Math.max(0, time - gateClock)) : 0.016;
      gateClock = time;
      for (const gate of gates) {
        const target = gate.open ? 1.58 : 0;
        gate.angle += (target - gate.angle) * Math.min(1, dt * 4.2);
        if (gate.open && gate.angle > 1.57) gate.angle = 1.58;
        if (!gate.open && gate.angle < 0.005) gate.angle = 0;
        for (const leaf of gate.leaves) leaf.hinge.rotation.y = leaf.base + leaf.swing * gate.angle;
      }
      if (powered) {
        wireMat.emissiveIntensity = 0.35 + Math.sin(time * 9) * 0.15;
        lampMat.emissiveIntensity = 1.7 + Math.sin(time * 6.5) * 0.5;
      }
      for (const a of arcs) {
        if (!powered) continue;
        const flicker = (time * 0.9 + a.phase) % 1;
        if (flicker < 0.09) {
          a.s.visible = true;
          a.s.material.opacity = 0.85 * (1 - flicker / 0.09);
          a.s.scale.setScalar(0.7 + flicker * 6);
          a.s.position.y = a.height + Math.sin(time * 40 + a.phase) * 0.08;
        } else if (a.s.visible) {
          a.s.visible = false;
          a.s.material.opacity = 0;
        }
      }
    },
    get changes() { return powerChanges; },
  };
}
