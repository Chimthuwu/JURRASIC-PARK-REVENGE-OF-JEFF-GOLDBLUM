# Brain: JURRASIC PARK: REVENGE OF JEFF GOLDBLUM
<!-- volley-os:brain: updated when you accept a milestone. You can edit this file. Keep this line. -->

## How it’s built
- src/main.js: game flow, shooting, aim assist, camera, test hook
- src/raptors.js: pack AI, attacks, hit volumes
- src/nav.js: line of sight and routing round colliders
- src/world.js: scenery and the static `colliders` boxes; src/jungle.js: vegetation and cliffs
- src/physics.js: Rapier for Jeff, camera and bullets; pushOut for dinosaurs
- src/models/: code-built Jeff, raptor, helicopter
- src/tuning.js: tunable numbers; index.html and style.css: HUD and screens

## Decisions
- three.js static build instead of Godot, because only HTML/JavaScript can be previewed here
- Bites can reach over boxes 1.6 m or lower; taller ones block
- North is -z

## Don’t break
- Add static colliders before createPhysics() is called
- The nav graph is built once from `colliders`; moving things such as the Jeep need separate handling
- The gate opening between the open doors is about 6 m; large dinosaurs and vehicles must fit it
- The scenario hook only moves Jeff
- intro.played is true only for an unskipped intro
- Clearing the gate pack does not set won

## Known issues
- The helicopter laugh is a marked synth placeholder
- Raptor routing and wall-blocked attacks have no play test
- Jungle palms inside the walkable area have no colliders
- Jeff is a low-poly caricature, not a face likeness
- Library textures need a licence check in assets/ASSETS.md before public release
