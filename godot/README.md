# Jurassic Park: Revenge of Jeff Goldblum — Godot 4 port

This directory is the Godot 4 project. The Three.js build at the repository root
(`../index.html`, `../src/`) is the gameplay and design reference and is left
untouched.

Milestone 1 is a playable vertical slice, not a full port:

- Jeff on foot in a small jungle clearing, third and first person.
- Rifle and shotgun with magazines, reserve ammo, reloads and pickups.
- Health, damage, death and a restartable encounter.
- One Velociraptor with vision cones, line-of-sight, hearing, A* routing around
  cover, bite/leap attacks and death.

## Run it

```bash
godot --path godot            # or open godot/project.godot in Godot 4.7+
```

Controls: WASD move, Shift sprint, Space jump, left mouse fire, right mouse aim,
R reload, 1/2 rifle/shotgun, E interact, V or F8 first person, arrow keys look,
Enter restart after a clear. Esc releases the pointer.

## Architecture

No monolithic controller. Each node owns one concern and exposes either signals
or a small method interface; nothing reads another system's internals.

| System | Script | Owns | Public interface |
| --- | --- | --- | --- |
| Player | `scripts/player/player.gd` | locomotion, jump, interaction, view mode, health wiring | `take_damage`, `heal`, `try_interact`, `set_first_person`, `reset_for_encounter`, signals `died`, `damaged`, `prompt_changed`, `view_changed`, `ammo_changed` |
| Camera rig | `scripts/player/player_camera.gd` | yaw/pitch, boom length, camera collision, FOV | `setup`, `update_camera`, `look_at_yaw`, `look_pitch`, `set_first_person` |
| Weapons | `scripts/player/weapon_host.gd` | weapon selection, hitscan, spread, reload/ammo plumbing | `try_fire`, `reload`, `switch_by_id`, `add_ammo`, `reset_weapons`, signals `ammo_changed`, `weapon_changed`, `fired`, `recoil` |
| Ammo rules | `scripts/core/weapon_state.gd` | magazine, reserve, cooldown, reload timer | pure logic, no nodes |
| Health | `scripts/core/health.gd` | hit points, death edge | `take_damage`, `heal`, `reset`, signals `damaged`, `healed`, `died` |
| Creature | `scripts/creatures/creature.gd` | state machine, territory, pursuit, attacks, death, animation hook | `take_damage`, `hear_noise`, `enter_combat`, `is_alive`, `remaining_health`, signals `alerted`, `struck`, `died` |
| Velociraptor | `scripts/creatures/raptor.gd` | raptor-only decisions: front-first approach, flanking ring, leap | overrides `_update_idle`, `_update_pursuit`, `_animate` |
| Senses | `scripts/creatures/creature_senses.gd` | range, cone, raycast line of sight, hearing radius | `can_see`, `has_line_of_sight`, `in_hearing_range` |
| Routing | `scripts/nav/obstacle_grid.gd` | solid-cell map, A*, path smoothing | `add_obstacle`, `find_path`, `has_clear_line`, `is_walkable` |
| Path following | `scripts/nav/creature_navigation.gd` | current path, repathing, direct-line shortcut | `set_grid`, `set_goal`, `next_step` |
| Pickups | `scripts/items/pickup.gd` | crate visibility, respawn timer | `can_take`, `take`, `reset`, signal `taken` |
| Level | `scripts/level/jungle_level.gd` | ground, ruins, rocks, palms, light, fog, obstacle grid | `get_grid` |
| Encounter | `scripts/level/encounter.gd` | spawn roster, phase, objective text, respawn/restart | `start_encounter`, `restart`, `remaining_creatures`, `roster`, `snapshot`, signals `phase_changed`, `objective_changed` |
| HUD | `scripts/ui/hud.gd` | presentation only | `bind`, `set_objective`, `set_prompt`, `say`, `show_card`, `hide_card` |

Data is resource-driven; adding content does not mean editing gameplay code:

- `data/species/velociraptor.tres` → `scripts/data/creature_species.gd`
- `data/weapons/rifle.tres`, `shotgun.tres` → `scripts/data/weapon_data.gd`
- `data/pickups/*.tres` → `scripts/data/pickup_data.gd`
- `data/tuning/gameplay.tres` → `scripts/data/gameplay_tuning.gd`

Scenes are small and script-built: `scenes/main.tscn` holds the encounter, the
jungle, three pickups, the player instance and the HUD. Models
(`scripts/models/*.gd`) are code-built low-poly primitives, so the project has no
imported art and no external dependencies.

Design choices worth knowing:

- **Grid navigation instead of a baked navmesh.** The level registers obstacle
  rectangles in `ObstacleGrid`; creatures A* around them and smooth the path.
  This keeps routing deterministic and unit-testable, and the level can add
  cover by describing a rectangle.
- **Attacker slots.** Encounter assigns the nearest N creatures as attackers;
  the rest circle at a wider ring. A pack therefore surrounds instead of piling
  on one point.
- **Encounter as director, not controller.** It only spawns, forwards noise,
  tracks phase and restarts. Movement, combat and UI stay in their own systems.
- **Fixed child-node contracts.** Player and creature scripts resolve their
  parts by child name/path (`Health`, `Senses`, `Navigation`, `Model`, camera
  pivot) instead of serialized node references. Serialized node refs did not
  survive scene instantiation in testing and silently produced null cameras.

## Tests

Automated, headless, no addons:

```bash
gda script run res://tests/run_tests.gd --project godot
# or: godot --headless --path godot --script res://tests/run_tests.gd
```

Current result on Godot 4.7.2:

```
PASS  weapon_state        68 checks
PASS  health              18 checks
PASS  obstacle_grid       21 checks
PASS  creature_senses      8 checks
PASS  encounter           36 checks

RESULT: 5 suites, 151 checks, 0 failures
```

What is covered:

- Fire rate, magazine depletion, empty trigger, reload accounting, reserve cap,
  partial reloads, shotgun pellet payload and per-weapon ammo isolation.
- Damage clamping, one death signal, heal cap, no healing the dead, reset.
- Straight lines blocked by geometry, A* detours, full-width walls producing no
  route, goal snapping, smoothed legs staying walkable.
- Vision range, field of view, wall occlusion, hearing radius.
- The real `main.tscn` headlessly: spawn roster, start position, health, rifle
  and shotgun equipment, ammo pickup accept/refuse/reset, weapon switching,
  jump (rises and lands), first/third person toggle, hitscan damage, sustained
  fire killing the raptor, encounter clearing, restart rebuilding the roster and
  restoring health/ammo, death scheduling and completing a respawn.

## Manual verification performed

Live session on Godot 4.7.2 with `gda-daemon` (windowed):

- Scene starts clean: `scene preflight` → `started: true`, no diagnostics.
- Third-person spawn, jungle, HUD, fog, palms and ruins render (screenshots).
- Movement: `move_forward` held moved Jeff from z=16 to z≈24.
- Rifle: holding fire drained the magazine 30 → 18 in one burst.
- First person: V toggled the view and the rifle viewmodel; V toggled back.
- AI: the raptor pathed around the ruined wall and took Jeff from 150 to
  30/15 health with bites; death and automatic respawn were observed.
- Camera: keyboard look rotated yaw 0 → 2.97 rad; pitch and camera collision
  took effect after fixing the node contract.

## Known defects and limitations

- Live input injection was unreliable: the game window loses OS focus between
  CLI calls and Godot releases pressed actions, so the manual jump check could
  not be completed. Jump is verified in-engine by the automated physics test
  (y 0 → 1.18 m, then lands) rather than by hand.
- No aim assist, which the reference design lists. Shots fire from the camera
  centre, so at very close range they can skim over a raptor's back.
- Only the Velociraptor exists in Godot. Dilophosaurus, Triceratops, T-Rex, the
  Jeep, NPCs, the helicopter intro, the objective chain and the win state are
  still in the Three.js reference only.
- No audio in the Godot slice yet.
- Animation is procedural transform animation, not skeletal; death is a body
  roll plus a tucked pose.
- Art is code-built low-poly placeholder in the project's palette; it is not a
  final art pass.
- The nav grid is a 2D X/Z plane with no terrain height, and only the level's
  rectangles are known to it.
- No pause menu, save/load, settings or key remapping.
- Creature-vs-creature and creature-vs-player push-out are not implemented;
  creatures collide with world geometry only.

## Remaining integration work

1. Port the remaining species by adding `.tres` data and small behaviour
   subclasses of `Creature` (spit, charge, stomp); the shared infrastructure
   already supports them.
2. Add the Jeep as its own `Vehicle` system plus an enter/exit interaction, and
   let weapons mount to it.
3. Move the encounter's composition into data (an `EncounterDefinition`
   resource) so scenes are authored, not hardcoded.
4. Add audio buses and event-driven SFX (shots, bites, footsteps, UI stings).
5. Add a pause/restart menu and a scenario hook for scripted regression scenes.
6. Aim assist, as a toggleable camera-easing component (the reference has it).
