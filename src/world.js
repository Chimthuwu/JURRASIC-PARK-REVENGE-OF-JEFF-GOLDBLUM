// Isla Sauna's continuous open island. North is -z. `colliders` are boxes {x, z, hx, hz, h}.
import * as THREE from 'three';
import { add, joint, mat, box, tube, canvasTexture } from './models/geo.js';
import { buildJungle } from './jungle.js';
import { buildFences, FENCE_HEIGHT } from './fences.js';
import { random, between } from './rng.js';
import { T } from './tuning.js';

export const colliders = [];
const solid = (x, z, hx, hz, h = 4, kind = 'world') => colliders.push({ x, z, hx, hz, h, kind });

const loader = new THREE.TextureLoader();
function surface(file, rx, ry, options = {}) {
  const t = loader.load(`./assets/library/models--shacks/${file}`);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, ...options });
}

function groundTexture() {
  const size = 1024, span = 300, k = size / span;
  const px = (x) => (x + span / 2) * k;
  return canvasTexture(size, size, (g) => {
    g.fillStyle = '#3d6234';
    g.fillRect(0, 0, size, size);
    const dabs = (count, colors, min, max, alpha, where = () => [random() * size, random() * size]) => {
      g.globalAlpha = alpha;
      for (let i = 0; i < count; i++) {
        const [x, y] = where();
        g.fillStyle = colors[Math.floor(random() * colors.length)];
        g.beginPath();
        g.ellipse(x, y, between(min, max), between(min, max) * 0.7, random() * 3, 0, 7);
        g.fill();
      }
      g.globalAlpha = 1;
    };
    dabs(3200, ['#2c4d29', '#547a3d', '#4a6b2f', '#6b7b3d'], 4, 18, 0.45);
    dabs(850, ['#7a6a43', '#5d5233'], 3, 14, 0.35);
    // A connected park road network: helipad to gate, then a northern loop and
    // lateral service roads linking the jungle clearings.
    const road = (points, width, color) => {
      g.strokeStyle = color; g.lineWidth = width * k; g.lineCap = 'round';
      g.beginPath();
      points.forEach(([x, z], i) => i ? g.lineTo(px(x), px(z)) : g.moveTo(px(x), px(z)));
      g.stroke();
    };
    const roadPoints = (coords) => coords.map(([x,z]) => [x + Math.sin(z * .09) * .8, z]);
    const routes = [
      roadPoints([[0,52],[0,35],[0,-29],[0,-51],[0,-72],[0,-98],[0,-112]]),
      roadPoints([[0,-70],[-18,-77],[-37,-83],[-52,-96],[-41,-107],[-18,-110],[0,-112],[22,-107],[43,-94],[52,-78],[34,-69],[0,-70]]),
      roadPoints([[-18,-77],[-30,-60],[-42,-45],[-51,-24],[-45,-5],[-28,7]]),
      roadPoints([[18,-77],[31,-60],[45,-46],[53,-26],[46,-8],[29,4]]),
    ];
    for (const route of routes) {
      road(route, 10.5, 'rgba(77,67,43,0.62)');
      road(route, 8.2, '#a08b62');
      const [a,b] = [route[0],route[route.length-1]];
      for (let i = 0; i < 100; i++) {
        const t = random(), x = a[0] + (b[0]-a[0])*t, z = a[1] + (b[1]-a[1])*t;
        dabs(1, ['#c8b48a','#87704d','#b39c70'], 1, 4, .55, () => [px(x + between(-4,4)), px(z + between(-4,4))]);
      }
    }
    for (const side of [-1.5, 1.5]) {
      g.strokeStyle = 'rgba(86,66,42,0.55)'; g.lineWidth = 0.7 * k;
      g.beginPath();
      for (let z = 40; z >= -112; z -= 3) g.lineTo(px(Math.sin(z * .09) * .8 + side), px(z));
      g.stroke();
    }
    // Wet patches that catch the light.
    dabs(34, ['#6f7f7c'], 5, 16, 0.55, () => { const z = between(-112, 110); return [px(Math.sin(z * .09) * .8 + between(-2.5, 2.5)), px(z)]; });
    dabs(260, ['#9a875f', '#b19d72'], 5, 22, 0.5, () => { const a = random() * 7, r = random() * 14; return [px(3 + Math.cos(a) * r), px(47 + Math.sin(a) * r)]; });
  });
}

function sign(width, height, lines, bg = '#b23a2e', fg = '#e8e2d0') {
  return new THREE.MeshStandardMaterial({ roughness: 0.7, map: canvasTexture(width, height, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#f2b134'; g.lineWidth = h * 0.06; g.strokeRect(h * 0.07, h * 0.07, w - h * 0.14, h - h * 0.14);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    let y = h * 0.1;
    const total = lines.reduce((sum, l) => sum + l[1], 0);
    for (const [text, share] of lines) {
      const lh = (h * 0.8 * share) / total;
      g.font = `900 ${lh * 0.82}px "Arial Narrow", Impact, sans-serif`;
      g.fillText(text, w / 2, y + lh / 2, w * 0.9);
      y += lh;
    }
  }) });
}

const flames = [];
function gate(scene) {
  const stone = surface('Concrete_Floor_Texture.png', 2, 5, { color: '#b9a98a' });
  const cap = mat('#6f6650'), timber = mat('#6b3f22'), band = mat('#3a2415'), iron = mat('#2b2a28', { metalness: 0.6 });
  const moss = mat('#4d7434'), vine = mat('#2f5a28');
  for (const side of [-1, 1]) {
    const x = side * 6.2;
    // Tiered, tapering stone towers.
    [[3.4, 4, 2], [2.9, 3.4, 5.7], [2.4, 3, 8.9]].forEach(([w, h, y]) => {
      add(scene, box(w, h, w), stone, x, y, -30);
      add(scene, box(w + 0.35, 0.3, w + 0.35), cap, x, y + h / 2, -30);
    });
    solid(x, -30, 1.7, 1.7, 11);
    // Torches.
    add(scene, tube(0.5, 0.22, 0.65, 8), iron, x, 11, -30);
    const flame = add(scene, new THREE.ConeGeometry(0.42, 1.5, 7), mat('#ffb040', { emissive: '#ff6a00', emissiveIntensity: 1.8 }), x, 12, -30, false);
    flames.push(flame);
    for (let i = 0; i < 38; i++) {
      add(scene, new THREE.IcosahedronGeometry(between(0.12, 0.38), 0), i % 3 ? vine : moss, x + between(-1.6, 1.6), between(0, 1) ** 2 * 8, -28.3 - Math.max(0, random() - 0.5), false).scale.z = 0.35;
    }
    // Huge timber doors, swung open.
    const hinge = joint(scene, side * 4.6, 0, -30.5);
    hinge.rotation.y = side * 1.25;
    for (let i = 0; i < 9; i++) add(hinge, box(0.46, 7.4 + Math.sin((i / 8) * 1.6) * 0.9, 0.28), timber, -side * (0.25 + i * 0.49), 3.8 + Math.sin((i / 8) * 1.6) * 0.45, 0);
    for (const y of [1.2, 4, 6.6]) add(hinge, box(4.5, 0.34, 0.4), band, -side * 2.25, y, 0);
    // The door stands at an angle, so it is a run of small boxes along its length.
    for (let i = 0; i < 8; i++) {
      const along = -side * (i + 0.5) * 0.56;
      solid(side * 4.6 + Math.cos(hinge.rotation.y) * along, -30.5 - Math.sin(hinge.rotation.y) * along, 0.23, 0.29, 7.4);
    }
  }
  add(scene, box(10, 0.75, 1), timber, 0, 9.9, -30);
  add(scene, box(10, 0.4, 1.2), band, 0, 7.6, -30);
  for (const x of [-4.5, 4.5]) add(scene, box(0.35, 2.4, 0.5), band, x, 8.8, -30);
  const board = add(scene, box(8.4, 2.1, 0.35), sign(1024, 256, [['JURASSIC PARK', 2.4], ["JEFF'S PARK — UNDER NEW MANAGEMENT", 1]], '#3a2013', '#f4d58a'), 0, 8.75, -29.55);
  board.material.emissive.set('#241407');
}

function fences(scene) {
  const post = mat('#4d5256', { metalness: 0.6, roughness: 0.5 }), wire = mat('#aeb8bc', { metalness: 0.8, roughness: 0.3 });
  const warn = sign(256, 160, [['DANGER', 1.6], ['10,000 VOLTS', 1]], '#f2b134', '#17140c');
  for (const side of [-1, 1]) {
    const from = 7.9, to = T.bounds.x + 2, length = to - from, mid = (side * (from + to)) / 2;
    for (let i = 0; i <= 7; i++) {
      const x = side * (from + (length * i) / 7);
      add(scene, tube(0.17, 0.23, 5.4, 6), post, x, 2.7, -30);
      add(scene, box(0.34, 0.2, 0.34), mat('#f2b134', { emissive: '#8a5a00' }), x, 5.5, -30, false);
    }
    for (let y = 0.5; y < 5.2; y += 0.55) add(scene, box(length, 0.045, 0.045), wire, mid, y, -30, false);
    for (const at of [13, 28]) add(scene, box(1.4, 0.88, 0.05), warn, side * at, 2.1, -29.88, false);
    add(scene, box(length, 0.5, 0.7), surface('Concrete_Barricade_Texture.png', 14, 1), mid, 0.2, -30);
    solid(mid, -30, length / 2, 0.35, 5);
  }
}

function ruin(scene) {
  const g = joint(scene, 21, 0, 13);
  const wall = surface('Concrete_Floor_Texture.png', 2, 1.5, { color: '#b8bca6' });
  const roof = surface('Shed_Corrugated_Texture.png', 3, 2, { side: THREE.DoubleSide, color: '#c9a48a' });
  const piece = (x, z, w, d, h) => {
    add(g, box(w, h, d), wall, x, h / 2, z);
    for (let i = 0; i < 4; i++) add(g, box(Math.min(w, 0.7), between(0.15, 0.7), Math.min(d, 0.7)), wall, x + between(-0.4, 0.4) * w, h + 0.1, z + between(-0.4, 0.4) * d);
    solid(21 + x, 13 + z, w / 2, d / 2, h);
  };
  add(g, box(10.4, 0.12, 8.4), surface('Concrete_Floor_Texture.png', 5, 4), 0, 0.05, 0, false);
  piece(0, -4, 10, 0.4, 3.4);
  piece(4.8, 0, 0.4, 7.6, 3);
  piece(1.8, 4, 6.4, 0.4, 1.5);
  piece(-4.8, -2.4, 0.4, 2.8, 2.6);
  piece(-4.8, 3, 0.4, 2, 1.2);
  const top = add(g, box(7, 0.08, 4.6), roof, 1.5, 3.5, -2);
  top.rotation.set(0.12, 0, -0.07);
  add(g, box(3.6, 0.08, 2.6), roof, -2.4, 0.5, 2.4).rotation.set(0.1, 0.5, 0.25);
  add(g, box(2.8, 0.9, 0.08), sign(512, 165, [['MAINTENANCE 04', 1.4], ['AUTHORISED STAFF ONLY', 1]], '#23303a'), -4.9, 1.8, -2.4).rotation.y = -Math.PI / 2;
  const barrel = surface('Barrel-Texture.png', 1, 1);
  for (const [x, z] of [[-3.4, -3], [-2.5, -3.1], [3.7, 2.6]]) { add(g, tube(0.42, 0.42, 1.15, 12), barrel, x, 0.58, z); solid(21 + x, 13 + z, 0.42, 0.42, 1.2); }
  for (let i = 0; i < 46; i++) add(g, new THREE.IcosahedronGeometry(between(0.15, 0.45), 0), mat('#35612c'), between(-5, 5), between(0.2, 3.3), -4.25 + (i % 2) * 0.5, false).scale.z = 0.3;
}

function helipad(scene) {
  const paint = canvasTexture(512, 512, (g) => {
    g.fillStyle = '#767a70'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2400; i++) { g.fillStyle = random() < 0.5 ? '#686d63' : '#85897d'; g.fillRect(random() * 512, random() * 512, 5, 4); }
    g.strokeStyle = '#f2b134'; g.lineWidth = 18;
    g.beginPath(); g.arc(256, 256, 222, 0, 7); g.stroke();
    g.fillStyle = '#e8e2d0';
    g.fillRect(148, 118, 52, 276); g.fillRect(312, 118, 52, 276); g.fillRect(190, 232, 132, 48);
  });
  const pad = add(scene, new THREE.CircleGeometry(9, 40), new THREE.MeshStandardMaterial({ map: paint, roughness: 0.6 }), 5, 0.03, 48, false);
  pad.rotation.x = -Math.PI / 2;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    add(scene, tube(0.09, 0.12, 0.32, 6), mat('#ffcf5a', { emissive: '#c77c00', emissiveIntensity: 1.2 }), 5 + Math.cos(a) * 9.3, 0.16, 48 + Math.sin(a) * 9.3, false);
  }
}

function visitorCenter(scene) {
  const stone = surface('Concrete_Floor_Texture.png', 5, 3, { color: '#c6b795' });
  const trim = mat('#d8cdb0'), roof = mat('#8e3126', { roughness: 0.62 });
  const glass = mat('#8fb9bd', { transparent: true, opacity: 0.34, roughness: 0.08, metalness: 0.4 });
  const steel = mat('#4b514e', { metalness: 0.5 });
  const g = joint(scene, 34, 0, 26);
  const plaza = add(g, new THREE.CircleGeometry(17, 28), surface('Concrete_Floor_Texture.png', 7, 7, { color: '#a8a596' }), 0, 0.02, 0, false);
  plaza.rotation.x = -Math.PI / 2;
  // The rotunda, with the red dome from the arrival flyover.
  add(g, new THREE.CylinderGeometry(8.4, 8.8, 7, 12), stone, 0, 3.5, 0);
  add(g, new THREE.CylinderGeometry(9.1, 8.9, 0.6, 12), trim, 0, 7.2, 0);
  const dome = add(g, new THREE.SphereGeometry(8.4, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2), roof, 0, 7.5, 0);
  dome.scale.y = 0.62;
  solid(34, 26, 8.6, 8.6, 9);
  // Entrance canopy, glass doors and the park sign.
  add(g, box(10, 0.5, 5.4), trim, 0, 6.2, 10.2);
  for (const x of [-4.4, 0, 4.4]) add(g, tube(0.17, 0.17, 6.2, 8), steel, x, 3.1, 12.4);
  add(g, box(8, 4.6, 0.25), glass, 0, 2.4, 8.3, false);
  for (const x of [-4.1, -1.35, 1.35, 4.1]) add(g, box(0.16, 4.6, 0.4), trim, x, 2.4, 8.3);
  add(g, box(9.2, 1.5, 0.35), sign(1024, 200, [['JURASSIC PARK', 1.7], ['VISITOR CENTER', 1]], '#3a2013', '#f4d58a'), 0, 7.7, 9.1);
  // Window band all the way round, skipping the door wall.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + Math.PI / 12;
    if (Math.cos(a) > 0.5) continue;
    const pane = add(g, box(2.1, 2.2, 0.2), glass, Math.sin(a) * 8.35, 4.6, Math.cos(a) * 8.35, false);
    pane.rotation.y = a;
  }
  // Side wing: exhibits and the gift shop.
  const wing = joint(g, 13.5, 0, -1.5);
  add(wing, box(11, 4.2, 8.4), stone, 0, 2.1, 0);
  add(wing, box(11.6, 0.5, 8.9), trim, 0, 4.4, 0);
  add(wing, box(0.25, 1.9, 5.4), glass, -5.6, 2.2, 0, false);
  solid(34 + 13.5, 26 - 1.5, 5.6, 4.3, 4.6);
  for (const x of [-6.5, 6.5]) {
    add(g, tube(0.09, 0.11, 9, 6), steel, x, 4.5, 15);
    add(g, box(2.2, 1.3, 0.05), mat('#b23a2e'), x + 1.1, 8.5, 15, false);
  }
  for (const [x, z] of [[-11, 9], [12, 12]]) {
    add(g, box(2.4, 0.18, 0.5), mat('#6b5337'), x, 0.5, z);
    for (const side of [-0.9, 0.9]) add(g, box(0.2, 0.5, 0.4), mat('#4b3a26'), x + side, 0.26, z);
    solid(34 + x, 26 + z, 1.2, 0.3, 0.6);
  }
}

function buildPowerStation(scene) {
  const pad = surface('Concrete_Floor_Texture.png', 4, 3, { color: '#a8a293' });
  const steel = mat('#3f4744', { metalness: 0.55, roughness: 0.52 });
  const rusty = surface('Shed_Corrugated_Texture.png', 2, 2, { color: '#8a6a4d' });
  const green = mat('#4c5f3f', { roughness: 0.6 });
  const lamp = new THREE.MeshStandardMaterial({ color: '#1b2a20', emissive: '#37e07a', emissiveIntensity: 2.2, roughness: 0.4 });
  // Inside the T-Rex paddock, in its own maintenance compound.
  const g = joint(scene, -16, 0, -96);

  add(g, box(12, 0.14, 10), pad, 0, 0.07, 0, false);
  // Concrete hall with a corrugated roof.
  add(g, box(7, 4.2, 5.4), pad, 0, 2.1, 0);
  add(g, box(7.5, 0.4, 5.9), steel, 0, 4.3, 0);
  for (let i = -3; i <= 3; i++) add(g, box(0.18, 0.1, 5.9), rusty, i * 1.05, 4.52, 0, false);
  // Steel door on the paddock side.
  add(g, box(0.22, 3.1, 2.4), steel, 3.55, 1.55, 0);
  for (let i = 0; i < 7; i++) add(g, box(0.24, 2.9, 0.07), rusty, 3.66, 1.5, -1.05 + i * 0.35, false);
  for (const z of [-1.9, 1.9]) add(g, box(0.5, 0.5, 0.9), steel, -3.2, 3.3, z);
  add(g, box(0.16, 0.16, 5.2), steel, -2.0, 4.0, 0, false);
  add(g, box(5.4, 1.15, 0.3), sign(1024, 220, [['POWER STATION', 1.7], ['PADDOCK GRID · NO 3', 1]], '#23303a'), 0, 5.0, 3.05);
  solid(-16, -96, 3.6, 2.8, 4.5);

  // The diesel set that feeds the paddock grid, on its plinth beside the hall.
  const gen = joint(g, 0, 0, 5.2);
  add(gen, box(3.3, 0.32, 2.2), pad, 0, 0.16, 0);
  add(gen, box(2.8, 1.45, 1.8), green, 0, 1.05, 0);
  add(gen, box(2.95, 0.16, 1.95), steel, 0, 1.85, 0);
  for (let i = 0; i < 5; i++) add(gen, box(2.6, 0.09, 0.12), steel, 0, 0.65 + i * 0.22, 0.95, false);
  add(gen, tube(0.22, 0.26, 2.4, 8), steel, -0.9, 2.9, 0.5);
  add(gen, tube(0.3, 0.26, 0.25, 8), mat('#2a2a28'), -0.9, 4.15, 0.5);
  add(gen, box(0.9, 0.7, 0.18), mat('#20241f'), 0.6, 1.45, 0.95);
  add(gen, tube(0.1, 0.12, 0.22, 8), lamp, 1.15, 1.95, 0.95, false);
  add(gen, tube(0.42, 0.42, 1.1, 12), surface('Barrel-Texture.png', 1, 1), -1.55, 0.55, -1.15);
  solid(-16, -90.8, 1.5, 1.0, 2.1);
  // Cable run from the set out to the paddock fence line.
  for (let i = 0; i < 7; i++) add(scene, box(0.9, 0.09, 0.09), mat('#2b2f2c'), -16 + i * 0.78, 0.34, -89.6, false);

  return {
    x: -16, z: -90.8, online: true,
    knockOut() {
      if (!this.online) return false;
      this.online = false;
      lamp.emissive.set('#ff2d16');
      lamp.emissiveIntensity = 0.1;
      return true;
    },
    repair() {
      this.online = true;
      lamp.emissive.set('#37e07a');
      lamp.emissiveIntensity = 2.2;
    },
    update(time) {
      lamp.emissiveIntensity = this.online
        ? 1.8 + Math.sin(time * 5) * 0.25
        : Math.abs(Math.sin(time * 13)) * 0.22;
    },
  };
}

function roadside(scene) {
  const wood = mat('#5a3b22');
  const board = (x, z, turn, lines) => {
    const g = joint(scene, x, 0, z);
    g.rotation.y = turn;
    for (const side of [-1.1, 1.1]) add(g, tube(0.09, 0.11, 2.2, 6), wood, side, 1.1, 0);
    add(g, box(2.8, 1.2, 0.14), sign(512, 220, lines), 0, 2, 0);
    solid(x, z, 1.1, 0.2, 2.6);
  };
   board(-6.8, 33, 0.35, [['JURASSIC PARK ↑', 1.7], ['PLEASE DO NOT FEED ANYTHING', 1]]);
  board(7.6, -12, -0.4, [['RAPTORS', 1.7], ['SERIOUSLY. TURN BACK.', 1]]);
}

function northRuins(scene, x, z, label) {
  const stone = surface('Concrete_Floor_Texture.png', 2, 1.5, { color: '#929783' });
  const rust = surface('Shed_Corrugated_Texture.png', 2, 1, { color: '#80654c' });
  const g = joint(scene, x, 0, z);
  const wall = (px, pz, w, d, h, material = stone, turn = 0) => {
    const m = add(g, box(w,h,d), material, px,h/2,pz);
    m.rotation.y = turn;
    // Conservative axis-aligned footprint for navigation and collision.
    solid(x+px,z+pz,(turn ? d : w)/2,(turn ? w : d)/2,h);
  };
  add(g, box(20,.14,15), surface('Concrete_Floor_Texture.png',5,4), 0,.06,0,false);
  wall(0,-7,20,.5,3.8);
  wall(9,-1,.5,12,3.1);
  wall(-8,5,4,.5,2.1);
  wall(-1,1,5,.45,1.4,rust,.22);
  add(g, box(4,.5,.25), sign(512,150,[[label,1.5],['PARK SERVICE AREA',1]]),0,2.8,-7.25);
  // Deliberately leave broad doorways on the road-facing sides.
}

function sky(scene) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 p; void main(){ vec3 d = normalize(p); float h = clamp(d.y, 0.0, 1.0);
      vec3 c = mix(vec3(0.76,0.78,0.60), vec3(0.22,0.43,0.50), pow(h, 0.55));
      float s = max(dot(d, normalize(vec3(-0.45,0.4,-0.7))), 0.0);
      c += vec3(0.95,0.62,0.2) * (pow(s, 10.0) * 0.55 + pow(s, 300.0));
      gl_FragColor = vec4(c, 1.0); }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(380, 24, 16), material);
  scene.add(dome);
  const sea = add(scene, new THREE.CircleGeometry(600, 32), mat('#2f6670', { roughness: 0.25, metalness: 0.3 }), 0, -3.4, 0, false);
  sea.rotation.x = -Math.PI / 2;
}

function atmosphere(scene) {
  const soft = canvasTexture(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,0.8)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  });
  const haze = new THREE.SpriteMaterial({ map: soft, color: '#cfe0c0', transparent: true, opacity: 0.13, depthWrite: false });
  const banks = [];
  for (let i = 0; i < 48; i++) {
    const s = new THREE.Sprite(haze);
    const side = i % 2 ? 1 : -1;
    s.position.set(side * between(17, 46), between(0.5, 1.6), between(-112, 112));
    s.scale.set(between(12, 22), between(3, 5), 1);
    scene.add(s);
    banks.push({ s, x: s.position.x, p: random() * 7 });
  }
  const shaftMap = canvasTexture(64, 256, (g) => {
    for (let x = 0; x < 64; x++) {
      const a = Math.sin((x / 63) * Math.PI) ** 2;
      const v = g.createLinearGradient(0, 0, 0, 256);
      v.addColorStop(0, 'rgba(255,214,140,0)'); v.addColorStop(0.4, `rgba(255,214,140,${a})`); v.addColorStop(1, 'rgba(255,214,140,0)');
      g.fillStyle = v; g.fillRect(x, 0, 1, 256);
    }
  });
  const shaft = new THREE.MeshBasicMaterial({ map: shaftMap, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  for (const [x, z] of [[-19, 20], [-15, -6], [17, -18], [-22, -44], [23, 36]]) {
    const p = add(scene, new THREE.PlaneGeometry(between(3, 6), 24), shaft, x, 9, z, false);
    p.receiveShadow = false;
    p.rotation.z = -0.42;
  }
  return banks;
}

export function buildWorld(scene) {
  scene.fog = new THREE.Fog('#a9bb95', 38, 230);
  sky(scene);
  scene.add(new THREE.HemisphereLight('#d5ecda', '#3d5528', 1.9));
  const sun = new THREE.DirectionalLight('#ffd28a', 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, far: 120 });
  sun.shadow.bias = -0.0008;
  scene.add(sun, sun.target);

  const ground = add(scene, new THREE.PlaneGeometry(300, 300), new THREE.MeshStandardMaterial({ map: groundTexture(), roughness: 0.92 }), 0, 0, 0, false);
  ground.rotation.x = -Math.PI / 2;
  const outer = add(scene, new THREE.CircleGeometry(385, 48), mat('#2f5230'), 0, -0.15, 0, false);
  outer.rotation.x = -Math.PI / 2;

  helipad(scene);
  gate(scene);
  fences(scene);
  ruin(scene);
  northRuins(scene, -53, -54, 'NORTH FIELD STATION');
  northRuins(scene, 53, -54, 'EAST SERVICE RUIN');
  northRuins(scene, -45, -20, 'WESTERN OUTPOST');
  northRuins(scene, 49, -98, 'NORTH PADDOCK RUIN');
  roadside(scene);
  visitorCenter(scene);
  const station = buildPowerStation(scene);
  buildJungle(scene);

  // Live paddock fences: geometry, then the collision the grid keeps standing up.
  const fenceGrid = buildFences(scene);
  for (const s of fenceGrid.segments) {
    const alongX = s.axis === 'x';
    const mid = (s.lo + s.hi) / 2, half = (s.hi - s.lo) / 2;
    solid(alongX ? mid : s.fixed, alongX ? s.fixed : mid,
       alongX ? half : 0.17, alongX ? 0.17 : half, FENCE_HEIGHT, 'fence');
  }
  solid(fenceGrid.console.x, fenceGrid.console.z, 0.58, 0.48, 2.2);
  const banks = atmosphere(scene);

  // Continuous invisible island shore boundary, enclosing the full expanded map.
  const { x, north, south } = T.bounds;
  solid(-x - 1, (north + south) / 2, 1, (south - north) / 2);
  solid(x + 1, (north + south) / 2, 1, (south - north) / 2);
  solid(0, north - 1, x + 1, 1);
  solid(0, south + 1, x + 1, 1);

  return {
    fences: fenceGrid,
    power: station,
    update(time, focus) {
      fenceGrid.update(time);
      station.update(time);
      sun.position.set(focus.x - 22, 34, focus.z - 18);
      sun.target.position.set(focus.x, 0, focus.z);
      flames.forEach((f, i) => { f.scale.set(1 + Math.sin(time * 13 + i) * 0.08, 1 + Math.sin(time * 9 + i * 2) * 0.18, 1); });
      for (const b of banks) b.s.position.x = b.x + Math.sin(time * 0.12 + b.p) * 3;
    },
  };
}
