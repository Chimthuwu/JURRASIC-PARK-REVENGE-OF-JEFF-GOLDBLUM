// Reference scene: third-person movement and orbit camera on the three.js kit, with a
// Rapier ray keeping the camera out of the wall.
import * as THREE from 'three';
import RAPIER from 'rapier';
import { input } from './input.js';
import { sound } from './sound.js';
import { startLoop } from './loop.js';
import { installHooks, happened } from './hooks.js';
import { createTuning } from './tune.js';
import { thirdPersonDefaults, createCharacter, createOrbit, turn, stepCharacter, motionOf, cameraSpot } from './systems/thirdperson.js';

await RAPIER.init();
const tuner = await createTuning(Object.fromEntries(['speed', 'accel', 'jumpSpeed', 'gravity', 'distance'].map((k) => [k, { value: thirdPersonDefaults[k], min: 0.5, max: thirdPersonDefaults[k] * 4 }])));
const settings = () => ({ ...thirdPersonDefaults, ...tuner.values });

const renderer = new THREE.WebGLRenderer({ antialias: true });
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#9fd0ff');
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200);
scene.add(new THREE.HemisphereLight('#ffffff', '#56624a', 2));
const resize = () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
addEventListener('resize', resize);
resize();

const physics = new RAPIER.World({ x: 0, y: 0, z: 0 });
function box(w, h, d, x, y, z, color) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color }));
  mesh.position.set(x, y, z);
  scene.add(mesh);
  physics.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z));
}
box(30, 1, 30, 0, -0.5, 0, '#6fae62');
box(8, 6, 1, 0, 3, 6, '#b08968');
physics.step();
const hero = new THREE.Mesh(new THREE.CapsuleGeometry(0.4, 0.8), new THREE.MeshStandardMaterial({ color: '#ff8a4c' }));
scene.add(hero);

const ground = (x, z) => (Math.abs(x) <= 15 && Math.abs(z) <= 15 ? 0 : null);
const castRay = (from, direction, length) => {
  const hit = physics.castRay(new RAPIER.Ray(from, direction), length, true);
  return hit ? hit.timeOfImpact : null;
};

let c; let orbit; let state;
function reset() {
  c = createCharacter(0, 0, 0);
  orbit = createOrbit();
  state = { mode: 'playing', motion: 'idle', cameraDistance: settings().distance, player: c, orbit };
}
reset();

function update(dt) {
  input.frame();
  if (input.pressed('KeyR')) reset();
  const t = settings();
  if (input.held('Mouse0')) turn(orbit, input.mouse.dx, input.mouse.dy, t);
  if (input.held('KeyQ')) orbit.yaw += 2 * dt;
  if (input.held('KeyE')) orbit.yaw -= 2 * dt;
  const events = stepCharacter(c, { move: input.move(), jumpPressed: input.pressed('Space', 'Pad0') }, orbit, ground, dt, t);
  if (events.includes('jump')) { sound.tone({ from: 280, to: 560 }); happened('jump'); }
  if (c.y < -8) { reset(); happened('fell'); }
  state.motion = motionOf(c);
  state.cameraDistance = cameraSpot(c, orbit, castRay, t).distance;
  input.clear();
}

function draw() {
  hero.position.set(c.x, c.y + 0.8, c.z);
  hero.rotation.y = c.heading;
  const spot = cameraSpot(c, orbit, castRay, settings());
  camera.position.set(spot.position.x, spot.position.y, spot.position.z);
  camera.lookAt(spot.focus.x, spot.focus.y, spot.focus.z);
  renderer.render(scene, camera);
}

const loop = startLoop({ update, draw });
installHooks({ state: () => state, loop, reset, tuning: tuner });
