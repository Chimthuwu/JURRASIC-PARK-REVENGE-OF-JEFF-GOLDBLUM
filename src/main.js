// Game flow: title, helicopter intro, play, pause, death and respawn.
import * as THREE from 'three';
import { input } from './input.js';
import { startLoop } from './loop.js';
import { installHooks, happened } from './hooks.js';
import { currentSeed, between } from './rng.js';
import { T, tuning, tuner } from './tuning.js';
import { createCharacter, createOrbit, turn, stepCharacter, cameraSpot } from './systems/thirdperson.js';
import { audio } from './audio.js';
import { buildWorld, colliders } from './world.js';
import { createPhysics, pushOut } from './physics.js';
import { createJeff } from './models/jeff.js';
import { createHeli, heliSeat } from './models/heli.js';
import { createDinosaurs } from './dinosaurs.js';
import { createEffects } from './effects.js';
import { createQuips } from './quips.js';
import { createUI, settings } from './ui.js';
import { createPickups } from './pickups.js';
import { createCar, speedOf, stepCar } from './systems/driving.js';
import { createJeep } from './models/jeep.js';

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(T.camera.fov, 1, 0.1, 800);
scene.add(camera);
const resize = () => {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
};
addEventListener('resize', resize);
resize();

const world = buildWorld(scene);
colliders.push({ x: 7, z: 50.5, hx: 1.2, hz: 2.2, h: 3 }); // the parked helicopter
const physics = await createPhysics();
// A small staff fleet. Each Jeep owns its body, seated driver rig and wreck state.
const jeepFleet = T.jeep.spawns.map((spawn) => {
  const model = createJeep();
  model.root.position.set(spawn.x, 0, spawn.z);
  model.root.rotation.y = -spawn.heading - Math.PI / 2;
  scene.add(model.root);
  const seated = createJeff({ armed: false });
  seated.root.visible = false;
  scene.add(seated.root);
  return { spawn, car: createCar(spawn.x, spawn.z, spawn.heading), model, driver: seated, wrecked: false };
});
let activeJeep = jeepFleet[0];
let car = activeJeep.car, jeepModel = activeJeep.model, driver = activeJeep.driver;
let occupied = false, wrecked = false, climb = null;

function nearestJeep(x, z, reach) {
  let best = null;
  for (const jeep of jeepFleet) {
    if (jeep.wrecked) continue;
    const distance = Math.hypot(jeep.car.x - x, jeep.car.y - z);
    if (distance <= reach && (!best || distance < best.distance)) best = { jeep, distance };
  }
  return best;
}

function driveJeep(jeep) {
  activeJeep = jeep;
  car = jeep.car; jeepModel = jeep.model; driver = jeep.driver;
  wrecked = jeep.wrecked;
}

function resetFleet() {
  for (const jeep of jeepFleet) {
    Object.assign(jeep.car, { x: jeep.spawn.x, y: jeep.spawn.z, heading: jeep.spawn.heading, vx: 0, vy: 0 });
    jeep.wrecked = false;
    jeep.model.root.visible = true;
    jeep.model.root.position.set(jeep.spawn.x, 0, jeep.spawn.z);
    jeep.model.root.rotation.y = -jeep.spawn.heading - Math.PI / 2;
    jeep.driver.root.visible = false;
  }
  driveJeep(jeepFleet[0]);
  occupied = false; wrecked = false; climb = null;
}

// Climbing a dead fence: a scripted arc over the wires, so the powered grid can
// still be a hard wall while a shut-down one is a route.
function startClimb(near) {
  if (!near) return;
  climb = {
    t: 0, duration: 1.15, apex: world.fences.height + 0.3,
    from: { x: body.x, z: body.z },
    to: { x: near.x - near.nx * 1.8, z: near.z - near.nz * 1.8 },
  };
  body.y = 0; body.vx = body.vz = body.vy = 0;
  audio.door();
  happened('climb-start');
}

function advanceClimb(dt) {
  climb.t += dt;
  const k = Math.min(1, climb.t / climb.duration);
  const ease = k * k * (3 - 2 * k);
  body.x = climb.from.x + (climb.to.x - climb.from.x) * ease;
  body.z = climb.from.z + (climb.to.z - climb.from.z) * ease;
  body.y = Math.sin(k * Math.PI) * climb.apex;
  body.vx = body.vz = 0;
  game.speed = 0;
  if (k < 1) return;
  body.y = 0; body.vy = 0; body.grounded = true;
  physics.place(body.x, body.z);
  climb = null;
  quips.say('fenceClimb');
  happened('fence-climb');
}

function toggleView() {
  game.firstPerson = !game.firstPerson;
  following = false;
  arm = game.firstPerson ? 0.04 : T.camera.distance;
  // Snap both camera modes to their correct subject; do not interpolate from
  // the previous car/shoulder camera pose after a view-key press.
  if (occupied) {
    orbit.yaw = car.heading + Math.PI / 2;
    camera.position.set(car.x, 1.52, car.y);
  } else {
    camera.position.copy(pivot());
    if (game.firstPerson) camera.position.y = body.y + T.camera.height;
  }
  camera.rotation.set(-orbit.pitch, orbit.yaw, 0, 'YXZ');
  fpRifle.visible = game.firstPerson && game.weapon === 'rifle';
  fpShotgun.visible = game.firstPerson && game.weapon === 'shotgun';
  audio.ui();
  quips.caption(game.firstPerson ? '[First-person view]' : '[Third-person view]', 1.2);
  happened('view', game.firstPerson ? 'first' : 'third');
}
// Handle the view switch as a discrete browser key event, rather than relying
// on an edge surviving the fixed-step input buffer. This remains usable with
// or without pointer lock and ignores OS key-repeat.
addEventListener('keydown', (event) => {
  if (event.code !== 'F8' || event.repeat || game.phase !== 'playing') return;
  event.preventDefault();
  event.stopPropagation();
  toggleView();
}, { capture: true });

function smashGenerator() {
  const site = world.power;
  if (!site.online) return;
  site.knockOut();
  world.fences.lockPower(true);
  world.fences.setPower(false);
  game.generatorCooldown = T.power.smashCooldown;
  game.shake = 1;
  effects.puff({ x: site.x, y: 1.4, z: site.z }, '#2b2b2b', 12, 0.6, 2.6);
  effects.puff({ x: site.x, y: 1.0, z: site.z }, '#ffe08a', 5, 0.28, 1.8);
  audio.crunch();
  audio.power(false);
  quips.say('generatorDown');
  happened('generator-down');
}

// The T-Rex takes the generator out by walking through it. The district has to
// be on site, so this reads as something that happened to Jeff, not off-screen.
function stepPowerStation(dt) {
  game.generatorCooldown = Math.max(0, game.generatorCooldown - dt);
  if (game.phase !== 'playing' || !world.power.online || game.generatorCooldown > 0) return;
  const trex = dinos.groups.trex.entities[0];
  if (!trex?.alive) return;
  const site = world.power;
  if (Math.hypot(trex.x - site.x, trex.z - site.z) > T.power.smashRange) return;
  const px = occupied ? car.x : body.x, pz = occupied ? car.y : body.z;
  if (Math.hypot(px - site.x, pz - site.z) > 55) return;
  smashGenerator();
}

function zapAt(near) {
  if (!near || game.zapCool > 0) return;
  game.zapCool = 0.85;
  quips.say('fenceZap');
  audio.zap();
  game.shake = Math.min(1, game.shake + 0.9);
  effects.puff({ x: near.x, y: 1.2, z: near.z }, '#bfe9ff', 7, 0.32, 2.4);
  hurtJeff(T.jeff.fenceZap, { x: near.nx, z: near.nz });
  happened('fence-zap');
}
const firstPersonRig = new THREE.Group();
const fpSleeve = new THREE.Mesh(new THREE.CylinderGeometry(.11,.14,.62,8), new THREE.MeshStandardMaterial({color:'#15191a'}));
fpSleeve.rotation.z=-.9; fpSleeve.position.set(.29,-.3,-.62); firstPersonRig.add(fpSleeve);
const fpRifle = new THREE.Mesh(new THREE.BoxGeometry(.13,.13,.72), new THREE.MeshStandardMaterial({color:'#26352c',metalness:.35,roughness:.55}));
fpRifle.position.set(.18,-.24,-.92); firstPersonRig.add(fpRifle);
const fpShotgun = new THREE.Group();
const fpShotBody = new THREE.Mesh(new THREE.BoxGeometry(.16,.14,.62), new THREE.MeshStandardMaterial({color:'#4a3322',roughness:.72}));
fpShotBody.position.set(.18,-.24,-.9); fpShotgun.add(fpShotBody);
const fpBarrel = new THREE.Mesh(new THREE.CylinderGeometry(.035,.045,.55,8), new THREE.MeshStandardMaterial({color:'#272b29',metalness:.55,roughness:.42}));
fpBarrel.rotation.x=Math.PI/2; fpBarrel.position.set(.18,-.19,-1.26); fpShotgun.add(fpBarrel);
firstPersonRig.add(fpShotgun);
firstPersonRig.visible=false;
camera.add(firstPersonRig);
const wreckSmoke = new THREE.Group();
for (let i = 0; i < 5; i++) {
  const puff = new THREE.Mesh(new THREE.SphereGeometry(0.23 + i * 0.07, 8, 6),
    new THREE.MeshBasicMaterial({ color: '#343833', transparent: true, opacity: 0.42 }));
  puff.position.set((i % 2 - 0.5) * 0.3, 2.25 + i * 0.35, -0.45);
  wreckSmoke.add(puff);
}
wreckSmoke.visible = false;
scene.add(wreckSmoke);
const jeff = createJeff();
scene.add(jeff.root);
const heli = createHeli();
const passenger = createJeff({ armed: false });
passenger.root.position.copy(heliSeat);
passenger.root.rotation.y = -Math.PI / 2;
heli.root.add(passenger.root);
scene.add(heli.root);
const effects = createEffects(scene);
const pickups = createPickups(scene);
const shotgunKit = new THREE.Group();
shotgunKit.position.set(T.spots.nearShotgun[0], 0, T.spots.nearShotgun[1]);
const kitBox = new THREE.Mesh(new THREE.BoxGeometry(1, 0.65, 0.72), new THREE.MeshStandardMaterial({ color: '#455338', roughness: 0.85 }));
kitBox.position.y = 0.38; kitBox.castShadow = true; shotgunKit.add(kitBox);
const kitBand = new THREE.Mesh(new THREE.BoxGeometry(1.03, 0.12, 0.75), new THREE.MeshStandardMaterial({ color: '#d79d35', metalness: 0.25 }));
kitBand.position.y = 0.45; shotgunKit.add(kitBand); scene.add(shotgunKit);

let game, body, orbit;
const ui = createUI({ resume: () => setPaused(false), restart: () => { reset(); begin(); } });
const gridStateEl = document.querySelector('#grid-state');
document.querySelector('[data-action=roam]').addEventListener('click', () => {
  document.querySelector('#victory').hidden = true;
  setPhase('playing');
  audio.pause(false);
});
document.querySelector('#victory [data-action=restart]').addEventListener('click', () => { reset(); begin(); });
const quips = createQuips(ui.subtitle);
const cueCounts = { trexRoar: 0, diloHiss: 0, diloSpit: 0, diloSplash: 0, trikeBellow: 0, trikeChargeDust: 0,
  shotgunBlast: 0, shotgunReload: 0, hitPuff: 0, killPuff: 0, victorySting: 0 };
const dinos = createDinosaurs(scene, {
  call(volume, species = 'raptors') {
    audio.call(volume);
    const captions = {
      raptors: '[Raptor shrieks]',
      dilophosaurus: '[Dilophosaurus hisses]',
      triceratops: '[Triceratops bellows]',
      trex: '[A deep, ground-shaking roar]',
      free: '[Dinosaur calls from the jungle]',
    };
    quips.caption(captions[species] || captions.raptors);
  },
  snap() { audio.bite(); },
  hurt(amount, source, knockback) { hurtJeff(amount, knockback); },
  roar() { cueCounts.trexRoar++; audio.call(1.5); game.shake = Math.min(1, game.shake + 0.8); quips.caption('[A deep, ground-shaking roar]'); },
  spit() { cueCounts.diloHiss++; cueCounts.diloSpit++; audio.call(0.65); quips.caption('[Dilophosaurus hisses; its frill flares before the venom spit]'); },
  venom() { game.blind = 2.2; game.slow = 2.2; },
  splash() { cueCounts.diloSplash++; audio.hit(); },
  bellow() { cueCounts.trikeBellow++; audio.call(0.8); },
  chargeDust() { cueCounts.trikeChargeDust++; audio.hit(); },
});

const alive = () => game.phase === 'playing';
const aimDirection = () => ({ x: -Math.sin(orbit.yaw) * Math.cos(orbit.pitch), y: -Math.sin(orbit.pitch), z: -Math.cos(orbit.yaw) * Math.cos(orbit.pitch) });
const pivot = () => game.firstPerson
  ? ({ x: body.x, y: T.camera.height + body.y, z: body.z })
  : ({
    x: body.x + Math.cos(orbit.yaw) * T.camera.shoulder,
    y: T.camera.height + body.y,
    z: body.z - Math.sin(orbit.yaw) * T.camera.shoulder,
  });
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function switchWeapon(next) {
  if (next === game.weapon || (next === 'shotgun' && !game.shotgunOwned)) return;
  if (game.weapon === 'rifle') { game.rifleMag=game.mag; game.rifleReserve=game.reserve; }
  else { game.shotgunMag=game.mag; game.shotgunReserve=game.reserve; }
  game.weapon=next;
  fpRifle.visible=next==='rifle'; fpShotgun.visible=next==='shotgun';
  game.mag=next==='rifle'?game.rifleMag:game.shotgunMag;
  game.reserve=next==='rifle'?game.rifleReserve:game.shotgunReserve;
}

function reset() {
  game = {
    phase: 'title', time: 0, phaseTime: 0, hp: T.jeff.hp, mag: T.rifle.mag, reserve: T.rifle.reserve, rifleMag: T.rifle.mag, rifleReserve: T.rifle.reserve, weapon: 'rifle', shotgunOwned: false, shotgunMag: T.shotgun.mag, shotgunReserve: T.shotgun.reserve, kills: 0, deaths: 0,
    introPlayed: false, laughPlayed: false, laughTried: false, cooldown: 0, reload: 0, kick: 0, flinch: 0, blind: 0, slow: 0, dead: 0,
    idle: 0, fidget: -1, saidSight: false, secured: false, aiming: false, blockFire: true, shake: 0, speed: 0, sinceShot: 9, landQuip: 0, firstPerson: false, won: false,
    zapCool: 0, fenceDist: 999, generatorCooldown: 0,
  };
  fpRifle.visible=true; fpShotgun.visible=false;
  for (const key of Object.keys(cueCounts)) cueCounts[key] = 0;
  body = createCharacter(T.jeff.start.x, 0, T.jeff.start.z);
  body.heading = Math.PI;
  orbit = createOrbit();
  orbit.pitch = 0.12;
  physics.place(body.x, body.z);
  resetFleet();
  // A restart also puts the grid and its generator back the way the park left them.
  world.fences.lockPower(false);
  world.fences.setPower(true);
  world.power.repair();
  chase.active=false; chase.escapeTime=0; chase.survived=false; chase.caught=false;
  dinos.reset();
  pickups.reset();
  shotgunKit.visible = true;
  effects.clear();
  quips.reset();
  ui.resetPrompts();
  ui.banner(0);
  document.querySelector('#victory').hidden = true;
  audio.pause(false);
  audio.rotor(false);
  setPhase('title');
}
const chase = { active:false, escapeTime:0, survived:false, caught:false, lastQuip:0 };

function toggleJeep() {
  if (occupied) {
    // A chase is specifically a vehicle pursuit; abandoning the Jeep ends it.
    stopChase();
    occupied=false;
    const sideX=car.x + Math.cos(car.heading + Math.PI/2)*2.2;
    const sideZ=car.y + Math.sin(car.heading + Math.PI/2)*2.2;
    const placed=physics.move({x:car.x,z:car.y},sideX-car.x,sideZ-car.y);
    body.x=placed.x; body.z=placed.z; body.y=0; body.vx=body.vz=body.vy=0; physics.place(body.x,body.z);
    driver.root.visible=false; jeff.root.visible=!game.firstPerson; following=false;
    audio.door(); quips.say('jeepExit');
    return;
  }
  const found = nearestJeep(body.x, body.z, T.jeep.reach);
  if (!found) return;
  driveJeep(found.jeep);
  occupied=true; body.x=car.x; body.z=car.y; body.y=0; body.vx=body.vz=body.vy=0; physics.place(body.x,body.z);
  jeff.root.visible=false; driver.root.visible=!game.firstPerson;
  game.landQuip=0;
  // Reset the orbit spring on every vehicle transition so the first rendered
  // frame is already aligned with the Jeep, rather than sweeping through Jeff.
  orbit.yaw=car.heading+Math.PI/2;
  orbit.pitch=0.06;
  arm=T.camera.distance;
  following=false;
  audio.door(); quips.say('jeepEnter'); happened('jeep-enter');
}

function stopChase() {
  if (!chase.active) return;
  chase.active=false;
  chase.escapeTime=0;
  const trex=dinos.groups.trex.entities[0];
  if (trex?.alive) {
    trex.group.alerted=false;
    trex.state='return';
  }
}

function carCollision(x,z) {
  if (Math.abs(x)>T.bounds.x-1 || z<T.bounds.north+1 || z>T.bounds.south-1) return true;
  // Probe all four corners and the chassis centre. At the gate, preserve the
  // real six-metre opening rather than ignoring every collider in a wide band.
  const fx=Math.cos(car.heading), fz=Math.sin(car.heading);
  const sx=-fz, sz=fx, probes=[[0,0],[1,1],[1,-1],[-1,1],[-1,-1]];
  return colliders.some(c => {
    let contacts = 0;
    for (const [forward,side] of probes) {
    const px=x+fx*forward*T.world.jeepProbeForward+sx*side*T.world.jeepProbeSide;
    const pz=z+fz*forward*T.world.jeepProbeForward+sz*side*T.world.jeepProbeSide;
    // The open gate is a deliberate clearance for the park Jeep.
    const isGateDoor = Math.abs(c.z + 30) < 1 && Math.abs(c.x) < 6 && c.hz < 0.5;
    if (isGateDoor && Math.abs(pz + 30) < c.hz + 0.7 && Math.abs(px) < 3.15) continue;
    if (Math.abs(px-c.x)<c.hx+0.36 && Math.abs(pz-c.z)<c.hz+0.36) contacts++;
    }
    return contacts > 0;
  }) || probes.some(([forward, side]) => {
    // Paddock gates are not static boxes: a closed leaf is a solid, an open one is not.
    const px=x+fx*forward*T.world.jeepProbeForward+sx*side*T.world.jeepProbeSide;
    const pz=z+fz*forward*T.world.jeepProbeForward+sz*side*T.world.jeepProbeSide;
    return !!world.fences.gateAt(px,pz,0.36);
  });
}

function stepJeep(dt, move) {
  const trex=dinos.groups.trex.entities[0];
  const distance=trex?.alive ? Math.hypot(trex.x-car.x,trex.z-car.y) : Infinity;
  // The service gates are interactive on foot, but a driver has no way to
  // leave the seat and press E without abandoning the chase. Swing a nearby
  // paddock gate open as the Jeep approaches so the northbound road stays
  // genuinely traversable.
  const approachingGate = world.fences.gateNear(car.x, car.y, T.world.jeepGateOpenReach);
  if (approachingGate && !approachingGate.gate.open) {
    world.fences.toggleGate(approachingGate.gate);
    audio.gate(true);
    happened('vehicle-gate-open');
  }
   const inNorthTerritory = trex?.alive && Math.hypot(car.x-trex.home.x,car.y-trex.home.z) <= T.trex.leash;
   if (occupied && trex?.alive && !chase.active && (distance<T.chase.triggerRange || inNorthTerritory)) {
    chase.active=true; chase.escapeTime=0; dinos.alert(trex.group); quips.say('chaseStart');
  }
  if(chase.active && !trex?.alive) stopChase();
  if (chase.active && occupied && trex?.alive) {
     if (distance>=T.chase.breakAway) chase.escapeTime+=dt;
     if (distance<T.chase.catchRange) {
       chase.caught=true; chase.active=false; wrecked=true; activeJeep.wrecked=true; occupied=false;
        const away=Math.atan2(car.y-trex.z,car.x-trex.x);
        const ejected=physics.move({x:car.x,z:car.y},Math.cos(away)*4.2,Math.sin(away)*4.2);
        body.x=ejected.x; body.z=ejected.z;
        body.vx=Math.cos(away)*5; body.vz=Math.sin(away)*5; physics.place(body.x,body.z);
        driver.root.visible=false; jeff.root.visible=true;
        trex.group.alerted=false; trex.group.ignorePlayerUntilHome=true; trex.state='return'; trex.windup=''; trex.timer=0;
        audio.crunch(); quips.say('chaseCaught'); hurtJeff(T.chase.catchDamage); following=false;
    } else if (chase.escapeTime>=T.chase.escapeSeconds) {
      chase.active=false; chase.survived=true; trex.state='return'; trex.group.alerted=false; quips.say('chaseEscape');
    } else if (distance<10 && game.time-chase.lastQuip>8) {
      chase.lastQuip=game.time; quips.say('chaseClose');
    }
  }
  if (!occupied) return;
   const controls={throttle:move.y<0?1:0, brake:move.y>0?1:0, steer:move.x,
     handbrake:input.held('Space')};
  const previous={x:car.x,y:car.y};
  stepCar(car,controls,dt,T.jeep);
   if (carCollision(car.x,car.y)) {
    const candidate={x:car.x,y:car.y}, vx=car.vx, vy=car.vy;
    // Sweep each axis independently so a glancing corner can slide along a
    // wall instead of cancelling all throttle and pinning the Jeep in place.
    car.x=candidate.x; car.y=previous.y;
    if (carCollision(car.x,car.y)) car.x=previous.x;
    car.y=candidate.y;
    if (carCollision(car.x,car.y)) car.y=previous.y;
     car.vx=car.x===previous.x ? -vx*.12 : vx;
     car.vy=car.y===previous.y ? -vy*.12 : vy;
    if (car.x===previous.x && car.y===previous.y) audio.crunch();
  }
  car.x=THREE.MathUtils.clamp(car.x,-T.bounds.x+1,T.bounds.x-1);
  car.y=THREE.MathUtils.clamp(car.y,T.bounds.north+1,T.bounds.south-1);
  body.x=car.x; body.z=car.y; body.heading=car.heading+Math.PI/2; physics.place(body.x,body.z);
  jeepModel.root.position.set(car.x,0,car.y); jeepModel.root.rotation.y=-car.heading-Math.PI/2;
  driver.root.position.set(car.x,0,car.y); driver.root.rotation.y=jeepModel.root.rotation.y;
  audio.vehicle(speedOf(car),controls.handbrake);
  if(Math.abs(speedOf(car))>18 && !game.jeepFast){game.jeepFast=true;quips.say('jeepFast');}
  if(controls.handbrake && Math.abs(speedOf(car))>4 && !game.handbrakeQuip){game.handbrakeQuip=true;quips.say('jeepHandbrake');}
  if(!controls.handbrake) game.handbrakeQuip=false;
}

function setPhase(phase) {
  game.phase = phase;
  game.phaseTime = 0;
  ui.screen(phase);
  if (phase !== 'playing') ui.interact('');
  ui.skippable(false);
}

function startIntro() {
  audio.unlock();
  audio.theme(true);
  audio.rotor(true);
  audio.ambience();
  game.laughPlayed = false;
  game.laughTried = false;
  setPhase('intro');
  happened('intro-started');
}

// Hand over control at the helipad.
function begin() {
  audio.unlock();
  audio.ambience();
  audio.theme(false);
  audio.rotor(false);
  setPhase('playing');
   game.blockFire = false;
  game.landQuip = 0.4;
}

function setPaused(on) {
  if (on && game.phase === 'playing') {
    setPhase('paused');
    audio.pause(true);
    document.exitPointerLock?.();
  } else if (!on && game.phase === 'paused') {
    audio.pause(false);
    setPhase('playing');
    game.blockFire = false;
    audio.ui();
  }
}

function hurtJeff(amount, knockback = null) {
  if (!alive()) return;
  if (occupied) quips.say('jeepHurt');
  if (knockback) {
    const length = Math.hypot(knockback.x, knockback.z) || 1;
    const moved = physics.move(body, knockback.x / length * 1.8, knockback.z / length * 1.8);
    body.x = moved.x; body.z = moved.z; physics.place(body.x, body.z);
  }
  game.hp = Math.max(0, game.hp - amount);
  game.flinch = 0.3;
  game.shake = Math.min(1, game.shake + 0.6);
  game.idle = 0;
  ui.hurt();
  effects.puff({ x: body.x, y: 1.2, z: body.z }, '#8d1f1a', 5, 0.25);
  happened('hurt', amount);
  if (game.hp > 0) { quips.say('hurt'); return; }
  game.deaths++;
   if (occupied) {
     const sideX=car.x+Math.cos(car.heading+Math.PI/2)*2.2;
     const sideZ=car.y+Math.sin(car.heading+Math.PI/2)*2.2;
     const placed=physics.move({x:car.x,z:car.y},sideX-car.x,sideZ-car.y);
     body.x=placed.x; body.z=placed.z; body.vx=body.vz=0; physics.place(body.x,body.z);
     occupied=false; driver.root.visible=false; jeff.root.visible=true;
   }
  stopChase();
  game.dead = 0;
  game.reload = 0;
  setPhase('dead');
  dinos.disengage();
  audio.death();
  happened('died');
}

function respawn() {
  stopChase();
  chase.survived=false;
  chase.caught=false;
  // Wrecked Jeeps are recovered to their parking spots when Jeff respawns.
  for (const jeep of jeepFleet) {
    if (!jeep.wrecked) continue;
    Object.assign(jeep.car, { x: jeep.spawn.x, y: jeep.spawn.z, heading: jeep.spawn.heading, vx: 0, vy: 0 });
    jeep.wrecked = false;
    jeep.model.root.visible = true;
  }
  wrecked = false;
  if (game.weapon === 'shotgun') { game.shotgunMag=game.mag; game.shotgunReserve=game.reserve; }
  Object.assign(game, { hp: T.jeff.hp, weapon: 'rifle', mag: T.rifle.mag, reserve: Math.max(game.rifleReserve, T.rifle.reserve), rifleMag: T.rifle.mag, rifleReserve: Math.max(game.rifleReserve, T.rifle.reserve), dead: 0, flinch: 0, idle: 0, blockFire: false });
  Object.assign(body, { x: T.jeff.start.x, y: 0, z: T.jeff.start.z, vx: 0, vz: 0, vy: 0, heading: Math.PI, grounded: true });
  climb = null;
  orbit.yaw = 0; orbit.pitch = 0.12;
  physics.place(body.x, body.z);
  dinos.disengage();
  setPhase('playing');
  quips.say('respawn');
  happened('respawn');
}

function startReload() {
  const gun = game.weapon === 'rifle' ? T.rifle : T.shotgun;
  if (game.reload > 0 || game.mag >= gun.mag) return;
  if (game.reserve <= 0) { quips.say('dry'); return; }
  game.reload = gun.reload;
  audio.reload();
  if (game.weapon === 'shotgun') cueCounts.shotgunReload++;
}

const tmpFrom = new THREE.Vector3(), tmpTo = new THREE.Vector3();
function shoot() {
  const gun = game.weapon === 'rifle' ? T.rifle : T.shotgun;
  game.mag--;
  game.kick = 1;
  game.sinceShot = 0;
  game.shake = Math.min(1, game.shake + 0.09);
  const from = occupied ? { x: camera.position.x, y: camera.position.y, z: camera.position.z } : pivot();
  const direction = occupied
    ? (() => { const d = camera.getWorldDirection(new THREE.Vector3()); return { x: d.x, y: d.y, z: d.z }; })()
    : aimDirection();
  jeff.root.updateMatrixWorld(true);
  // Hitscan follows the reticle ray, not the offset muzzle. Mixing a shoulder
  // muzzle origin with a camera direction creates a parallel ray that can pass
  // beside small moving targets, especially the Dilophosaurus.
  tmpFrom.set(from.x, from.y, from.z);
  const pelletCount = game.weapon === 'shotgun' ? T.shotgun.pellets : 1;
  const right = occupied
    ? new THREE.Vector3(-Math.sin(car.heading), 0, Math.cos(car.heading))
    : new THREE.Vector3(Math.cos(orbit.yaw), 0, -Math.sin(orbit.yaw));
  const up = new THREE.Vector3().crossVectors(new THREE.Vector3(direction.x,direction.y,direction.z), right).normalize();
  const hits = new Map();
  for (let i = 0; i < pelletCount; i++) {
    const angle = between(0, Math.PI * 2);
    const radius = Math.sqrt(between(0, 1)) * T.shotgun.spread;
    const ox = pelletCount === 1 ? 0 : Math.cos(angle) * radius;
    const oy = pelletCount === 1 ? 0 : Math.sin(angle) * radius;
    const ray = { x: direction.x + right.x * ox + up.x * oy, y: direction.y + right.y * ox + up.y * oy, z: direction.z + right.z * ox + up.z * oy };
    const len = Math.hypot(ray.x,ray.y,ray.z); ray.x/=len; ray.y/=len; ray.z/=len;
    let distance = physics.rayShot(from, ray, gun.range) ?? gun.range;
    if (ray.y < 0) distance = Math.min(distance, from.y / -ray.y);
    const hit = dinos.raycast(from, ray, distance);
    if (hit) {
      const target = hit.dinosaur || hit.raptor;
      hits.set(target, (hits.get(target) || 0) + 1);
      tmpTo.set(from.x + ray.x * hit.distance, from.y + ray.y * hit.distance, from.z + ray.z * hit.distance);
    } else tmpTo.set(from.x + ray.x * distance, from.y + ray.y * distance, from.z + ray.z * distance);
    if (i === 0 || hit) effects.shot(tmpFrom, tmpTo);
  }
  audio.gunshot();
  // Gunfire carries across the paddock. A pack may investigate the sound even
  // when the round misses; damage and pack objectives still require a real hit.
  const soundRadius = T.senses.gunshotAlert;
  for (const group of Object.values(dinos.groups)) {
    if (!group.alerted && group.entities.some((d) => d.alive &&
      Math.hypot(d.x - from.x, d.z - from.z) <= soundRadius)) dinos.alert(group);
  }
  if (game.weapon === 'shotgun') cueCounts.shotgunBlast++;
  orbit.pitch = Math.max(T.camera.minPitch, orbit.pitch - (game.weapon === 'rifle' ? T.rifle.recoil : 0.025));
  happened('shot');
  for (const [target, pellets] of hits) {
    effects.puff({ x: target.x, y: 1, z: target.z }, '#9b241c', 5, 0.3);
    audio.hit();
    cueCounts.hitPuff++;
    const killed = dinos.damage(target, game.weapon === 'rifle' ? tuning.rifleDamage : T.shotgun.damagePerPellet * pellets);
    ui.hit(killed);
    if (killed) {
      game.kills++; audio.death();
      cueCounts.killPuff++;
      effects.puff({ x: target.x, y: 0.2, z: target.z }, '#b39c70', 9, 1);
      quips.say('kill'); happened('kill', target.id);
    }
  }
  if (game.mag === 0) startReload();
}

function look(dt) {
  const C = T.camera;
  const limits = { sensitivity: C.sensitivity * settings.sensitivity, minPitch: C.minPitch, maxPitch: C.maxPitch };
  if (document.pointerLockElement || input.held('Mouse2')) turn(orbit, input.mouse.dx, input.mouse.dy * (settings.invertY ? -1 : 1), limits);
  const yaw = (input.held('ArrowRight') ? 1 : 0) - (input.held('ArrowLeft') ? 1 : 0);
  const pitch = (input.held('ArrowDown') ? 1 : 0) - (input.held('ArrowUp') ? 1 : 0);
  orbit.yaw -= yaw * C.keyYaw * dt;
  orbit.pitch = Math.max(C.minPitch, Math.min(C.maxPitch, orbit.pitch + pitch * C.keyPitch * dt));
}

function play(dt) {
  if (input.pressed('Escape')) { setPaused(true); return; }
  if (game.landQuip > 0) { game.landQuip -= dt; if (game.landQuip <= 0 && !occupied) quips.say('land'); }
  look(dt);
  if (climb) { advanceClimb(dt); return; }

  // Shared input path also supports arrows and gamepad without pointer lock.
  const move = input.move();
  const length = Math.hypot(move.x, move.y);
  if (length > 1) { move.x /= length; move.y /= length; }
  const trigger = input.held('Mouse0') || input.pressed('Mouse0');
  const firing = trigger;
  const aim = input.held('Mouse2');
  game.sinceShot += dt;
  game.aiming = aim || firing || game.sinceShot < 0.6;
  const sprinting = input.held('ShiftLeft', 'ShiftRight') && !game.aiming && length > 0;
  const speed = (sprinting ? tuning.sprint : tuning.walk) * (game.slow > 0 ? 0.58 : 1);

  if (occupied) stepJeep(dt, move);
  const before = { x: body.x, z: body.z };
  if (!occupied) {
    const events = stepCharacter(body, { move, jumpPressed: input.pressed('Space') }, orbit, () => 0, dt, {
      speed, accel: T.jeff.accel, gravity: T.jeff.gravity, jumpSpeed: T.jeff.jump,
      coyote: T.jeff.coyote, buffer: T.jeff.jumpBuffer,
    });
    if (events.includes('jump')) { ui.used('jump'); audio.step(false); happened('jump'); }
  }
  if (!occupied) {
  const to = physics.move(before, body.x - before.x, body.z - before.z);
  // Rapier can return a zero displacement for a capsule that has been restored
  // slightly inside a collider (notably after a title/intro start). Retry the
  // requested step with an axis sweep so the player never gets silently stuck.
  let movedX = to.x - before.x, movedZ = to.z - before.z;
  if (length > 0 && Math.hypot(movedX, movedZ) < 0.001) {
    const requestedX = body.x - before.x, requestedZ = body.z - before.z;
    const xOnly = physics.move(before, requestedX, 0);
    const zOnly = physics.move({ x: xOnly.x, z: before.z }, 0, requestedZ);
    body.x = zOnly.x; body.z = zOnly.z;
   } else {
    body.x = to.x; body.z = to.z;
  }
  // Keep Jeff outside the parked/rolling Jeep even when entering from a side
  // or being pushed there by a dinosaur.
  const jeepDx = body.x - car.x, jeepDz = body.z - car.y;
  const jeepDistance = Math.hypot(jeepDx, jeepDz);
  if (jeepDistance < T.world.playerJeepClearance) {
    const safeDistance = Math.max(jeepDistance, 0.001);
    const nx = jeepDistance > 0.001 ? jeepDx / safeDistance : 0;
    const nz = jeepDistance > 0.001 ? jeepDz / safeDistance : 1;
    const px = car.x + nx * T.world.playerJeepClearance;
    const pz = car.y + nz * T.world.playerJeepClearance;
    const separated = physics.move(body, px - body.x, pz - body.z);
    body.x = separated.x; body.z = separated.z; physics.place(body.x, body.z);
  }
  // A closed paddock gate is not in the physics world, so close it here.
  world.fences.resolve(body, T.jeff.radius);
  game.speed = Math.hypot(body.x - before.x, body.z - before.z) / dt;
  if (game.aiming) body.heading = orbit.yaw + Math.PI;
  }

  // A live fence bites anything that leans on it.
  game.zapCool = Math.max(0, game.zapCool - dt);
  const fenceProbe = occupied ? null : world.fences.probe(body.x, body.z);
  game.fenceDist = fenceProbe ? fenceProbe.dist : 999;
  if (fenceProbe && fenceProbe.dist < 0.95 && world.fences.isPowered()) zapAt(fenceProbe);

  if (length > 0 && !occupied) ui.used('move');
  if (sprinting) ui.used('sprint');
  if (aim) ui.used('aim');

  if (input.pressed('KeyR')) { ui.used('reload'); startReload(); }
  if (input.pressed('Digit1')) switchWeapon('rifle');
  if (input.pressed('Digit2')) switchWeapon('shotgun');

  game.cooldown = Math.max(0, game.cooldown - dt);
  if (game.reload > 0) {
    game.reload -= dt;
    if (game.reload <= 0) {
      const gun = game.weapon === 'rifle' ? T.rifle : T.shotgun;
      const load = Math.min(gun.mag - game.mag, game.reserve);
      game.mag += load; game.reserve -= load; game.reload = 0;
    }
  }
  if (firing) {
    ui.used('shoot');
    if (game.cooldown <= 1e-6 && game.reload <= 0) {
        const gun = game.weapon === 'rifle' ? T.rifle : T.shotgun;
        if (game.mag > 0) { shoot(); game.cooldown += 1 / gun.rate; }
      else { audio.empty(); startReload(); game.cooldown = 0.4; }
    }
  }

  const jeepNear = occupied ? null : nearestJeep(body.x, body.z, T.jeep.reach);
  const gateNear = occupied ? null : world.fences.gateNear(body.x, body.z, 3.6);
  const consoleNear = !occupied && Math.hypot(body.x - world.fences.console.x, body.z - world.fences.console.z) < 2.6;
  const stationNear = !occupied && Math.hypot(body.x - world.power.x, body.z - world.power.z) <= T.power.repairReach;
  const crate = !occupied && pickups.near(body, game.weapon, game.shotgunOwned);
  const shotgunNear = !occupied && Math.hypot(body.x - T.spots.nearShotgun[0], body.z - T.spots.nearShotgun[1]) < 2.8;
  const full = game.reserve >= (game.weapon === 'rifle' ? T.rifle.maxReserve : T.shotgun.reserve);
  const fenceNear = !occupied && game.fenceDist < 2.4;
  const hint = occupied ? 'E — exit Jeep'
    : gateNear ? (gateNear.gate.open ? 'E — close paddock gate' : 'E — open paddock gate')
      : fenceNear ? (world.fences.isPowered() ? 'LIVE FENCE — cut the grid at Maintenance 04' : 'F — climb the fence')
        : consoleNear ? (world.fences.isLocked() ? 'GENERATOR DOWN — power station is offline' : world.fences.isPowered() ? 'E — cut paddock power' : 'E — restore paddock power')
          : stationNear && !world.power.online ? 'E — restart generator'
            : jeepNear ? 'E — drive Jeep'
            : !game.shotgunOwned && shotgunNear ? 'E — take ruin shotgun'
              : crate ? (full ? 'Ammo pouches are full' : 'E — take ammo') : '';
  ui.interact(game.phase !== 'playing' ? '' : hint);

  if (input.pressed('KeyF') && fenceNear && !world.fences.isPowered()) {
    ui.used('interact');
    startClimb(world.fences.probe(body.x, body.z));
  }
  if (input.pressed('KeyE')) {
    ui.used('interact');
    if (occupied) toggleJeep();
    else if (gateNear) {
      const opened = world.fences.toggleGate(gateNear.gate);
      audio.gate(opened);
      quips.say(opened ? 'gateOpen' : 'gateClosed');
      happened(opened ? 'gate-open' : 'gate-close');
    } else if (consoleNear) {
      if (world.fences.isLocked()) {
        quips.caption('[Grid is dead — restart the generator at the power station]', 2.6);
      } else {
        const on = world.fences.setPower(!world.fences.isPowered());
        audio.power(on);
        effects.puff({ x: body.x, y: 1.2, z: body.z }, on ? '#ff5a2a' : '#2ee08a', 6, 0.3, 1.4);
        quips.say(on ? 'powerOn' : 'powerOff');
        happened(on ? 'power-restored' : 'power-cut');
      }
    } else if (stationNear && !world.power.online) {
      world.power.repair();
      world.fences.lockPower(false);
      world.fences.setPower(true);
      audio.power(true);
      effects.puff({ x: world.power.x, y: 1.5, z: world.power.z }, '#8fd8a8', 8, 0.35, 1.8);
      quips.say('generatorUp');
      happened('generator-restart');
    } else if (jeepNear) toggleJeep();
    else if (!game.shotgunOwned && shotgunNear) {
      game.shotgunOwned = true; game.shotgunMag = T.shotgun.mag; game.shotgunReserve = T.shotgun.reserve; switchWeapon('shotgun');
      shotgunKit.visible = false;
      audio.pickup(); quips.caption('[Found a battered park shotgun — an upsetting upgrade]', 2);
    } else if (crate && !full) {
      const gun = game.weapon === 'rifle' ? T.rifle : T.shotgun;
      const amount = pickups.take(crate, game.weapon, game.reserve, gun.maxReserve || gun.reserve, game.shotgunOwned);
      if (amount > 0) {
        game.reserve += amount;
        audio.pickup();
        effects.puff({ x: crate.x, y: 0.7, z: crate.z }, '#c8b48a', 5, 0.2, 0.45);
        quips.say('ammo');
        happened('ammo-pickup');
      }
    }
  }
  if (game.weapon === 'rifle') { game.rifleMag=game.mag; game.rifleReserve=game.reserve; }
  else { game.shotgunMag=game.mag; game.shotgunReserve=game.reserve; }

  if (!game.saidSight && dinos.list.some((r) => r.alive && Math.hypot(r.x - body.x, r.z - body.z) < 32)) {
    game.saidSight = true;
    quips.say('sight');
  }
  game.idle = length > 0 || firing || aim || Object.values(dinos.groups).some(g => g.alerted) || game.reload > 0 ? 0 : game.idle + dt;
  game.fidget = game.idle > T.quips.idleAfter ? (game.idle - T.quips.idleAfter) : -1;
  if (game.fidget > 2 && game.fidget < 2.05) quips.say('idle');
  if (game.fidget > 5) game.idle = 0;
}

function checkSecured() {
  if (game.secured || dinos.remaining('raptors') > 0) return;
  game.secured = true;
  ui.banner(T.banner);
  audio.sting();
  quips.say('gate');
  happened('gate-secured');
}

function update(dt) {
  input.frame();
  if (game.phase === 'paused') {
    if (input.pressed('Escape')) setPaused(false);
    input.clear();
    return;
  }
  game.time += dt;
  game.blind = Math.max(0, game.blind - dt);
  game.slow = Math.max(0, game.slow - dt);
  document.querySelector('#venom-blind').style.opacity = game.blind > 0 ? String(Math.min(0.28, game.blind * 0.13)) : '0';
  game.phaseTime += dt;
  audio.tick();
  if (!occupied) audio.vehicle(0, false);

  if (game.phase === 'title') {
    if (input.pressed('Enter', 'NumpadEnter', 'Pad0', 'Mouse0')) startIntro();
  } else if (game.phase === 'intro') {
    const t = game.phaseTime;
    ui.skippable(t > T.intro.skipAfter);
    if (!game.laughTried && t >= T.intro.laughAt) {
      game.laughTried = true;
      game.laughPlayed = audio.laugh();
      quips.caption("[Jeff's laugh — placeholder synth] Eh... heh-heh-heh. Heh-hehhh.", 3);
    }
    if (t > T.intro.skipAfter && (input.pressed('Enter', 'NumpadEnter', 'Mouse0', 'Pad0') ||
        input.held('KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'))) { quips.reset(); begin(); }
    else if (t >= T.intro.length) { game.introPlayed = true; begin(); happened('landed'); }
  } else if (game.phase === 'playing') {
    play(dt);
  } else if (game.phase === 'dead') {
    game.dead += dt;
    if (game.dead >= T.jeff.respawnDelay) respawn();
  }

  if (game.phase === 'playing' || game.phase === 'dead') {
      dinos.update(dt, { x: occupied ? car.x : body.x, z: occupied ? car.y : body.z, facing: orbit.yaw + Math.PI, alive: game.phase === 'playing', vehicle: occupied });
      stepPowerStation(dt);
    // Jeff and the animals do not pass through each other.
    if (game.phase === 'playing') {
      for (const r of dinos.list) {
        if (!r.alive || r.y > 0.2) continue;
        {
          const dx=r.x-car.x,dz=r.z-car.y,d=Math.hypot(dx,dz);
          if (d<T.world.dinosaurJeepClearance) {
            const safeDistance=Math.max(d,0.001);
            const nx=d>0.001?dx/safeDistance:Math.sin(r.heading || 0);
            const nz=d>0.001?dz/safeDistance:Math.cos(r.heading || 0);
            r.x=car.x+nx*T.world.dinosaurJeepClearance;
            r.z=car.y+nz*T.world.dinosaurJeepClearance;
          }
        }
        // Dinosaur movement is kinematic; keep each full footprint outside
        // scenery after Jeep separation to avoid pushing it through a wall.
        pushOut(r, r.spec?.tuning?.radius || 0.5);
        const rx=r.x-car.x, rz=r.z-car.y, rd=Math.hypot(rx,rz);
        if (rd<T.world.dinosaurJeepClearance) {
          const inv=1/Math.max(rd,0.001);
          const candidate={x:car.x+rx*inv*T.world.dinosaurJeepClearance,z:car.y+rz*inv*T.world.dinosaurJeepClearance};
          pushOut(candidate, r.spec?.tuning?.radius || 0.5);
          r.x=candidate.x; r.z=candidate.z;
        }
        if (!occupied) {
        const dx = r.x - body.x, dz = r.z - body.z, d = Math.hypot(dx, dz);
        if (d < 1 && d > 0.001) { r.x += (dx / d) * (1 - d); r.z += (dz / d) * (1 - d); }
        }
      }
    }
    checkSecured();
    const objectives = dinos.packs();
    if (game.phase === 'playing' && !game.won && Object.values(objectives).every(p => p.remaining === 0)) {
      game.won = true;
      setPhase('victory');
      locked = false;
      document.exitPointerLock?.();
      document.querySelector('#victory').hidden = false;
      audio.sting(); cueCounts.victorySting++; happened('island-saved');
    }
    pickups.update(dt);
  }
  game.kick = Math.max(0, game.kick - dt * 12);
  game.flinch = Math.max(0, game.flinch - dt);
  game.shake = Math.max(0, game.shake - dt * 2.5);
  quips.update(dt);
  input.clear();
}

// ---------- drawing ----------
const eye = new THREE.Vector3(), target = new THREE.Vector3(), door = new THREE.Vector3();
const flight = new THREE.CatmullRomCurve3([new THREE.Vector3(-70, 34, 165), new THREE.Vector3(-30, 27, 112),
  new THREE.Vector3(2, 19, 70), new THREE.Vector3(7, 11, 52), new THREE.Vector3(7, 0, 50.5)]);
const ease = (k) => k * k * (3 - 2 * k);
let last = performance.now(), arm = T.camera.distance, following = false;

function drawIntro(t) {
  const k = Math.min(1, t / T.intro.length);
  const u = 1 - (1 - k) ** 1.35;
  flight.getPoint(u, heli.root.position);
  const tangent = flight.getTangent(Math.min(u, 0.8));
  const settle = ease(Math.max(0, (k - 0.65) / 0.35));
  heli.root.rotation.set(0.08 * (1 - settle), Math.atan2(tangent.x, tangent.z) * (1 - settle) + Math.PI * settle, Math.sin(t * 1.3) * 0.04 * (1 - settle));
  heli.root.updateMatrixWorld(true);
  const p = heli.root.position;
  if (t < 3) {
    eye.set(p.x - 11 + t, p.y + 4, p.z + 14 - t * 1.5);
    target.set(p.x + 2, p.y, p.z - 7);
  } else if (t < 6.2) {
    // Close on the open door for the laugh.
    heli.root.localToWorld(eye.set(-3.7 + (t - 3) * 0.22, 2.05, 1.35 - (t - 3) * 0.25));
    heli.root.localToWorld(target.copy(door.set(-0.62, 1.95, 0.15)));
  } else {
    eye.set(-11, 6, 34);
    target.set(p.x - 2, p.y + 2, p.z - 3);
  }
  camera.position.copy(eye);
  camera.lookAt(target);
  camera.fov = t >= 3 && t < 6.2 ? 40 : 58;
}

function draw() {
  const now = performance.now();
  const dt = game.phase === 'paused' ? 0 : Math.min(0.05, (now - last) / 1000);
  last = now;
  const intro = game.phase === 'intro', title = game.phase === 'title';

  jeff.root.visible = !intro && !title && !game.firstPerson && !occupied;
  jeff.root.position.set(body.x, body.y, body.z);
  // Turn smoothly toward the way he is going.
  jeff.root.rotation.y += wrap(body.heading - jeff.root.rotation.y) * Math.min(1, dt * 16);
  jeepModel.root.position.set(car.x,0,car.y);
  jeepModel.root.rotation.y=-car.heading-Math.PI/2;
  jeepModel.root.visible=!title && !intro;
  for (const jeep of jeepFleet) {
    if (jeep === activeJeep) continue;
    jeep.model.root.position.set(jeep.car.x,0,jeep.car.y);
    jeep.model.root.rotation.y=-jeep.car.heading-Math.PI/2;
    jeep.model.root.visible=!title && !intro;
    jeep.driver.root.visible=false;
  }
  const wreck = jeepFleet.find((jeep) => jeep.wrecked);
  wreckSmoke.visible = !!wreck && !title && !intro;
  if (wreck) wreckSmoke.position.set(wreck.car.x, 0, wreck.car.y);
  driver.root.visible=occupied && !game.firstPerson;
  if(occupied) {
    // Jeff faces the windshield (the code-built character's forward axis is +z).
    driver.root.position.set(car.x,1.15,car.y-0.28);
    driver.root.rotation.y=jeepModel.root.rotation.y+Math.PI;
    driver.animate(dt,{seated:true,time:game.time,speed:0,aiming:false});
  }
  firstPersonRig.visible=game.firstPerson && !occupied && !intro && !title;
  const stepped = jeff.animate(dt, {
    speed: game.phase === 'playing' ? game.speed : 0, aiming: game.aiming, pitch: -orbit.pitch, hurt: game.flinch / 0.3,
    dead: game.phase === 'dead' ? Math.min(1, game.dead / 0.7) : 0, fidget: game.fidget, time: game.time, kick: game.kick,
    reload: game.reload > 0 ? 1 - game.reload / T.rifle.reload : 0,
  });
  if (stepped && game.phase === 'playing') {
    audio.step(game.speed > 5);
    effects.puff({ x: body.x, y: 0.1, z: body.z }, '#c8b48a', 1, game.speed > 5 ? 0.45 : 0.2, 0.4);
  }

  passenger.root.visible = intro || title;
  passenger.animate(dt, { seated: true, time: game.time,laugh: intro && game.phaseTime > T.intro.laughAt && game.phaseTime < T.intro.laughAt + 2.4 ? 1 : 0 });
  heli.spin(dt, intro ? 1 : title ? 0 : Math.max(0.08, 1 - game.phaseTime * 0.2));
  dinos.draw(dt, game.time);

  if (intro) drawIntro(game.phaseTime);
  else if (title) {
    flight.getPoint(0, heli.root.position);
    camera.position.set(Math.sin(game.time * 0.12) * 4 - 3, 2.4, -6.5);
    camera.lookAt(0, 5.2, -28);
    camera.fov = 58;
  } else {
    heli.root.position.set(7, 0, 50.5);
    heli.root.rotation.set(0, Math.PI, 0);
  }

  if (!intro && !title) {
    const C = T.camera;
    if(occupied) {
       const heading=car.heading;
       if (!game.firstPerson && !input.held('Mouse2') && !input.held('ArrowLeft','ArrowRight')) {
         const desired=wrap(heading+Math.PI/2);
         orbit.yaw+=wrap(desired-orbit.yaw)*Math.min(1,dt*2.8);
       }
        const lookYaw=orbit.yaw-Math.PI/2;
       if (game.firstPerson) {
         // Eyes in the cockpit: seat height, hood in front, free look on the mouse.
         camera.position.set(car.x+Math.cos(heading)*0.12, 1.52, car.y+Math.sin(heading)*0.12);
         target.set(car.x+Math.cos(lookYaw)*24, 1.52+Math.sin(orbit.pitch)*24, car.y+Math.sin(lookYaw)*24);
         camera.lookAt(target);
         camera.fov+=(74-camera.fov)*Math.min(1,dt*6);
       } else {
         const carOrbit={yaw:orbit.yaw,pitch:orbit.pitch};
         const spot=cameraSpot({x:car.x,y:5.5,z:car.y},carOrbit,physics.ray,{distance:T.world.shoulderCamera,minDistance:5});
         eye.set(spot.position.x,spot.position.y,spot.position.z);
         target.set(car.x+Math.cos(lookYaw)*20,2.1+Math.sin(orbit.pitch)*7,car.y+Math.sin(lookYaw)*20);
          if (following) camera.position.lerp(eye,Math.min(1,dt*7));
          else camera.position.copy(eye);
          camera.lookAt(target);
         const speed=Math.min(1,Math.abs(speedOf(car))/T.jeep.maxSpeed);
         camera.fov+=((68+speed*9)-camera.fov)*Math.min(1,dt*4);
       }
      following=true;
    } else {
    const zoom = input.held('Mouse2') && game.phase === 'playing';
    const from = pivot();
    const wanted = game.firstPerson ? 0.04 : zoom ? C.aimDistance : C.distance;
    const spot = cameraSpot({ x: from.x, y: from.y - 1.2, z: from.z }, orbit, physics.ray, { distance: wanted, minDistance: game.firstPerson ? 0.01 : 0.5 });
    // Pull in at once, ease back out.
    arm = !following || spot.distance < arm ? spot.distance : arm + (spot.distance - arm) * Math.min(1, dt * 6);
    const d = aimDirection();
    eye.set(from.x - d.x * arm, Math.max(0.35, from.y - d.y * arm), from.z - d.z * arm);
    if (following) camera.position.lerp(eye, Math.min(1, 1 - Math.exp(-C.follow * dt)));
    else camera.position.copy(eye);
    camera.rotation.set(-orbit.pitch, orbit.yaw, 0, 'YXZ');
    if (!settings.reducedMotion && game.shake > 0 && dt > 0) {
      camera.rotation.x += between(-1, 1) * game.shake * 0.012;
      camera.rotation.z += between(-1, 1) * game.shake * 0.012;
    }
    camera.fov += ((zoom ? C.aimFov : C.fov) - camera.fov) * Math.min(1, dt * 10);
    following = true;
    }
  } else following = false;
  camera.updateProjectionMatrix();

  effects.update(dt);
  pickups.draw(game.time);
  world.update(game.time, intro ? heli.root.position : title ? { x: 0, z: -18 } : occupied ? {x:car.x,z:car.y} : body);

  // Objective and its pointer.
  const packs = dinos.packs();
  const gridOn = world.fences.isPowered();
  const gridLabel = world.fences.isLocked() ? 'NO SUPPLY' : gridOn ? 'ONLINE' : 'OFFLINE';
  if (gridStateEl.textContent !== gridLabel) {
    gridStateEl.textContent = gridLabel;
    gridStateEl.classList.toggle('off', !gridOn);
  }
  const chasePanel=document.querySelector('#chase');
  chasePanel.hidden=!chase.active;
  if(chase.active){
    const trex=dinos.groups.trex.entities[0];
    const gap=trex?.alive?Math.hypot(trex.x-car.x,trex.z-car.y):0;
    document.querySelector('#chase-gap').textContent=`${Math.round(gap)} m`;
    document.querySelector('#chase-fill').style.width=`${Math.min(100,chase.escapeTime/T.chase.escapeSeconds*100)}%`;
  }
  document.querySelector('.rifle-icon').hidden = game.weapon !== 'rifle';
  document.querySelector('.shotgun-icon').hidden = game.weapon !== 'shotgun';
  const left = dinos.remaining('raptors');
    const objectiveOrder = ['raptors', 'dilophosaurus', 'triceratops', 'trex'];
    const currentObjective = objectiveOrder.find(key => dinos.remaining(key) > 0);
    const objectiveEntities = objectiveOrder.flatMap(key => dinos.groups[key].entities.filter(d => d.alive));
   let bearing = null, distance = 0, nearest = null;
    if (objectiveEntities.length) {
        const pointerX=occupied?car.x:body.x, pointerZ=occupied?car.y:body.z;
        nearest = objectiveEntities.reduce((a,b) => Math.hypot(a.x-pointerX,a.z-pointerZ) < Math.hypot(b.x-pointerX,b.z-pointerZ) ? a : b);
        // CSS rotates clockwise from the up-pointing glyph; reverse the camera-relative
        // bearing so the displayed arrow tracks the target's actual screen side.
         bearing = -wrap(Math.atan2(nearest.x - pointerX, pointerZ - nearest.z) + (occupied ? orbit.yaw-Math.PI/2 : orbit.yaw));
     distance = Math.round(Math.hypot(nearest.x - pointerX, nearest.z - pointerZ));
  }
  for (const [key, label] of [['raptors','Velociraptor'],['dilophosaurus','Dilophosaurus'],['triceratops','Triceratops'],['trex','T-Rex']]) {
    const row = document.querySelector(`[data-pack="${key}"]`);
    const p = packs[key];
    row.innerHTML = `${label} <span>${p.remaining} / ${p.total}${p.cleared ? ' · CLEARED' : ''}</span>`;
  }
  ui.update(dt, {
    hp: game.hp, maxHp: T.jeff.hp, mag: game.mag, reserve: game.reserve, aiming: game.aiming, bearing, distance,
    note: game.reload > 0 ? 'RELOADING…' : game.weapon === 'shotgun' ? 'PARK SHOTGUN' : 'PARK RANGER RIFLE',
       objective: currentObjective ? `Clear ${{raptors:'Velociraptor',dilophosaurus:'Dilophosaurus',triceratops:'Triceratops',trex:'T-Rex'}[currentObjective]} pack · save the island` : game.won ? 'Island saved — keep roaming' : 'All marked packs clear',
    count: `Raptors ${packs.raptors.remaining} · Dilos ${packs.dilophosaurus.remaining} · Trikes ${packs.triceratops.remaining} · T-Rex ${packs.trex.remaining}`,
  });
  renderer.render(scene, camera);
}

// Pointer lock is a bonus: play works without it.
renderer.domElement.addEventListener('mousedown', () => {
  if (game.phase !== 'playing' || document.pointerLockElement) return;
  try { renderer.domElement.requestPointerLock()?.catch?.(() => {}); } catch { /* not available */ }
});
let locked = false;
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement) locked = true;
  else if (locked) { locked = false; setPaused(true); } // the browser takes Esc while locked
});

function snapshot() {
  const round = (n) => Math.round(n * 100) / 100;
  return {
    seed: currentSeed(), phase: game.phase,
    player: { x: round(body.x), y: round(body.y), z: round(body.z), hp: game.hp, maxHp: T.jeff.hp },
    ammo: { mag: game.mag, reserve: game.reserve, weapon: game.weapon },
    kills: game.kills, deaths: game.deaths,
    weapons: { rifle: { owned: true, mag: game.weapon === 'rifle' ? game.mag : game.rifleMag, reserve: game.weapon === 'rifle' ? game.reserve : game.rifleReserve }, shotgun: { owned: game.shotgunOwned, mag: game.weapon === 'shotgun' ? game.mag : game.shotgunMag, reserve: game.weapon === 'shotgun' ? game.reserve : game.shotgunReserve } },
     packs: dinos.packs(), freeRoamers: dinos.freeRoamers(), objectives: Object.entries(dinos.packs()).map(([name,p])=>({name,remaining:p.remaining,total:p.total})), camera:{yaw:round(orbit.yaw),pitch:round(orbit.pitch),firstPerson:game.firstPerson,mode:occupied?'car':'foot'},
     car:{x:round(car.x),y:0,z:round(car.y),heading:round(car.heading),speed:round(speedOf(car)),occupied,wrecked},
     jeeps: jeepFleet.map((j) => ({ x: round(j.car.x), z: round(j.car.y), heading: round(j.car.heading), wrecked: j.wrecked, active: j === activeJeep })),
     fences: { powered: world.fences.isPowered(), distance: round(game.fenceDist), climbing: !!climb, powerChanges: world.fences.changes, console: world.fences.console },
     gates: world.fences.gates.map((g) => ({ name: g.name, x: round(g.x), z: round(g.z), open: g.open, angle: round(g.angle) })),
     power: { online: world.power.online, x: world.power.x, z: world.power.z },
     view: { firstPerson: game.firstPerson },
     chase:{active:chase.active,escapeTime:round(chase.escapeTime),trexDistance:round(dinos.groups.trex.entities[0]?.alive?Math.hypot(dinos.groups.trex.entities[0].x-car.x,dinos.groups.trex.entities[0].z-car.y):0),survived:chase.survived,caught:chase.caught},
     quips:quips.last,
     won: !!game.won, victory:{shown: !document.querySelector('#victory').hidden},
    intro: { played: game.introPlayed },
     audio: { started: audio.started, laughPlayed: game.laughPlayed, cues: { ...cueCounts } },
      dinos: dinos.list.map((r) => ({ id: r.id, type: r.type, state: r.state, hp: r.hp, alive: r.alive, x: round(r.x), y: round(r.y), z: round(r.z) })),
  };
}

// Scenarios reposition Jeff only. The parked Jeep and every outcome remain live.
function scenario(name) {
  const valid = ['near-raptors','helipad','near-dilo','near-trike','near-trex','near-shotgun','near-hunters','raptors-off-axis','near-jeep','chase-start','chase-caught','near-fence','near-breaker'];
  if (!valid.includes(name)) return false;
  if (game.phase === 'title' || game.phase === 'intro') begin();
  if (game.phase === 'paused') setPaused(false);
  let x = T.jeff.start.x, z = T.jeff.start.z;
   if (name === 'near-jeep') {
     x=car.x + 1.8; z=car.y;
    } else if (name === 'chase-start' || name === 'chase-caught') {
      // Start beside the actual parked Jeep. The chase-start run drives north
      // into the Rex territory; chase-caught cannot be reached while parked.
      x=car.x+1.8; z=car.y;
      orbit.yaw=0;
  } else if (name === 'near-raptors') {
    const living = dinos.groups.raptors.entities.filter((r) => r.alive);
    const spots = living.length ? living : dinos.groups.raptors.entities;
    x = spots.reduce((s, r) => s + r.x, 0) / spots.length;
    z = spots.reduce((s, r) => s + r.z, 0) / spots.length + T.spots.nearRaptors;
     } else if (name === 'helipad') { x = 10; z = 50.5; }
   else if (name === 'near-dilo') { [x,z] = T.spots.nearDilo; orbit.yaw = 0; }
   else if (name === 'near-trike') [x,z] = T.spots.nearTrike;
   else if (name === 'near-trex') { [x,z] = T.spots.nearTrex; orbit.pitch=0; }
  else if (name === 'near-shotgun') [x,z] = T.spots.nearShotgun;
  else if (name === 'near-hunters') [x,z] = T.spots.nearHunters;
  else if (name === 'near-fence') { [x,z] = [8,-4.2]; orbit.yaw = 0; }
  else if (name === 'near-breaker') { [x,z] = [19.4,12.4]; orbit.yaw = Math.PI/2; }
    else if (name === 'raptors-off-axis') { [x,z] = [5.6,-8]; orbit.yaw=0; }
  Object.assign(body, { x, z, y: 0, vx: 0, vz: 0, vy: 0, heading: Math.PI });
  climb = null;
   if (name !== 'near-dilo' && name !== 'chase-start') orbit.yaw = 0;
  orbit.pitch = name === 'near-dilo' || name === 'near-trex' ? 0 : 0.1;
  physics.place(x, z);
  following = false;
  return true;
}

reset();
const loop = startLoop({ update, draw });
installHooks({ state: snapshot, scenario, loop, tuning: tuner, reset });
