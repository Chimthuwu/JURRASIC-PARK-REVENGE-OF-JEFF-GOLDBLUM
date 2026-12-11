# 3D kit: three.js r170 and Rapier 0.14 (local copies)

Do not edit anything in `vendor/`, and do not load libraries from the network.
The import map in `index.html` provides:

- `import * as THREE from 'three'`
- `import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'` (also OBJLoader, MTLLoader, FBXLoader,
  controls/OrbitControls, controls/PointerLockControls, utils/SkeletonUtils, objects/Sky,
  geometries/RoundedBoxGeometry, postprocessing/EffectComposer, RenderPass, UnrealBloomPass, OutputPass)
- `import RAPIER from 'rapier'; await RAPIER.init();` for physics

Starter modules in `src/`: `loop.js` (fixed step), `input.js` (keyboard, mouse, gamepad),
`sound.js` (effects made in code and sound files, M mutes), `tuning.js` (feel numbers).
Checks must work without pointer lock.

These vendor files are large. Never read them; use your knowledge of the libraries.
