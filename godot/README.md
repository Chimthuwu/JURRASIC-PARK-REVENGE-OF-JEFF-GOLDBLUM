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

A self-contained Windows build can be produced (and is what the desktop
shortcut points at):

```bash
godot --headless --path godot --export-release "Windows Desktop" build/JurassicPark.exe
```

`godot/build/` is ignored by git; only the preset is committed.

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
| Creature | `scripts/creatures/creature.gd` | state machine, territory, pursuit, attack selection/cooldowns, separation, death | `take_damage`, `hear_noise`, `enter_combat`, `try_attack`, `begin_attack`, `is_alive`, `remaining_health`, `inside_territory`, signals `alerted`, `struck`, `died` |
| Attack behaviours | `scripts/creatures/attacks/*.gd` | one move each (`BiteAttack`, `LeapAttack`): gate, timing, strike, collision-checked arc | `can_start`, `begin`, `advance`, `cancel`, `phase` |
| Pack formation | `scripts/creatures/pack_formation.gd` | pure slot angles/positions and local separation | static `slot_angle`, `slot_position`, `separation_offset` |
| Velociraptor | `scripts/creatures/raptor.gd` | raptor-only pursuit: front-first approach, flanking slot, animation | overrides `_update_idle`, `_update_pursuit`, `_animate` |
| Senses | `scripts/creatures/creature_senses.gd` | range, cone, raycast line of sight, hearing radius | `can_see`, `has_line_of_sight`, `in_hearing_range` |
| Routing | `scripts/nav/obstacle_grid.gd` | solid-cell map, A*, path smoothing | `add_obstacle`, `find_path`, `has_clear_line`, `is_walkable` |
| Path following | `scripts/nav/creature_navigation.gd` | current path, throttled repathing, failure backoff, safe local steering | `set_grid`, `set_goal`, `next_step`, `is_route_blocked`, `retry_remaining` |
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
  cover by describing a rectangle. Every collidable body in the jungle is
  registered, including both palm rings; a test compares the two.
- **Attacks are components, not branches.** `CreatureSpecies.attacks` lists
  `CreatureAttack` resources. The shared body only asks "is this move legal,
  tick it, tell me when it is done"; bite and leap live in their own files. A
  projectile, charge or heavy attack is a new resource subclass, not an edit to
  `creature.gd`.
- **Stable formation slots.** The encounter assigns each spawned creature an
  index and a pack size. Slots are angular and come from that index, never from
  distance, so waiting packmates hold distinct positions instead of converging
  on one ring point. Local separation (`PackFormation.separation_offset`) keeps
  bodies apart; creatures still collide with world geometry only, so the pack
  cannot shove the player or itself around.
- **Territory has hysteresis.** A creature beyond its leash walks home and may
  only re-engage once it is back inside `leash_radius * leash_reenter_ratio`.
  Without the band, a visible target just outside the leash produced an endless
  return/chase flip-flop.
- **Navigation fails safely.** A failed A* search backs off exponentially and
  never becomes "steer through the wall"; the creature takes walkable local
  steps until a route exists again.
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
PASS  navigation          51 checks
PASS  pack_formation      33 checks
PASS  creature_senses      8 checks
PASS  territory            8 checks
PASS  leap                12 checks
PASS  jungle_nav           4 checks
PASS  pickup              22 checks
PASS  player_input         3 checks
PASS  pack                 7 checks
PASS  encounter           55 checks

RESULT: 13 suites, 310 checks, 0 failures
```

The same suite runs in CI via `.github/workflows/godot-tests.yml`
(`godot --headless --path godot --script res://tests/run_tests.gd`). The workflow
file has not been executed on GitHub from this machine.

What is covered:

- Fire rate, magazine depletion, empty trigger, reload accounting, reserve cap,
  partial reloads, shotgun pellet payload and per-weapon ammo isolation.
- Damage clamping, one death signal, heal cap, no healing the dead, reset.
- Straight lines blocked by geometry, A* detours, full-width walls producing no
  route, goal snapping, smoothed legs staying walkable.
- Vision range, field of view, wall occlusion, hearing radius.
- Territory: a creature outside its leash walks home, does not re-acquire a
target it can still see, and only fights again inside the re-entry band.
- Navigation: a failed search is not repeated per frame (exponential backoff,
capped), no-route steering only picks walkable steps, a blocked route is walked
to the goal, and a gridless navigator still steers directly.
- Pack: distinct slot angles and positions, a squeezed opening formation that
  keeps slots apart, separation direction/range, and four live raptors hunting
  without overlapping for five seconds (real `main.tscn`).
- Level coverage: every collidable body in the jungle occupies a solid cell of
the navigation grid and lies inside its region.
- Attacks: an open leap lands and damages the target; cover refuses an
  automatic leap; a forced leap stops at the wall and lands on the ground.
- Pickups: full reserve and full health refuse the crate and leave it in the
  world, a consumed crate is briefly unavailable, and a zero-second respawn
  restores it without leaving the crate stuck.
- Escape releases the pointer, including while dead; movement keys do not.
- The real `main.tscn` headlessly: spawn roster, start position, health, rifle
  and shotgun equipment, ammo pickup accept/refuse/reset, weapon switching,
  reload completing into the HUD without another shot, a point-blank shot
  hitting a raptor that is beside the camera axis, jump (rises and lands),
  first/third person toggle, hitscan damage, sustained fire killing the raptor,
  encounter clearing, three restart cycles leaving no corpses or orphaned
  creature nodes, death scheduling and completing a respawn.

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
- Multi-raptor pass: with the roster temporarily set to four, the live
  encounter showed four raptors surrounding Jeff at distinct positions (two
  visible in frame, two closing from behind), objective text "4 raptors", no
  overlapping bodies, health dropping and the death/respawn cycle restarting a
  four-raptor roster. Screenshots were captured during the run and deleted
  afterwards; the roster was returned to one afterwards.

## Known defects and limitations

- Live input injection was unreliable: the game window loses OS focus between
  CLI calls and Godot releases pressed actions, so the manual jump check could
  not be completed. Jump is verified in-engine by the automated physics test
  (y 0 → 1.18 m, then lands) rather than by hand.
- No aim assist, which the reference design lists. Shots converge from the
  player's shoulder on the crosshair, so a raptor beside the camera axis at
  contact range is hit, but nothing snaps the camera to a target.
- Concentrated fire is resolved as one ray per pellet against the first
  collider; there is no penetration, ricochet or damage falloff.
- Only the Velociraptor exists in Godot. Dilophosaurus, Triceratops, T-Rex, the
  Jeep, NPCs, the helicopter intro, the objective chain and the win state are
  still in the Three.js reference only.
- No audio in the Godot slice yet.
- Animation is procedural transform animation, not skeletal; death is a body
  roll plus a tucked pose.
- Art is code-built low-poly placeholder in the project's palette; it is not a
  final art pass.
- The nav grid is a flat 2D X/Z plane with no terrain height and no dynamic
  obstacles; only rectangles the level registers are known to it, so a bridge
  over a wall or a ramp is invisible to pathing. Creatures collide with world
  geometry, and separated by steering rather than physics, so two creatures can
  briefly interpenetrate when a route forces them together.
- Migration path for navigation: replace `ObstacleGrid` with a baked
  `NavigationRegion3D` and map `find_path`/`has_clear_line` onto
  `NavigationServer3D`. `CreatureNavigation`'s interface (`set_grid`, `set_goal`,
  `next_step`) and its retry policy are designed to survive that swap.
- Separation is a steering push with no creature-creature collision, and the
  player cannot be pushed by creatures.
- No pause menu, save/load, settings or key remapping.
- The GitHub Actions workflow is committed but was never executed here (no
  Actions runner); the same command was run locally and passed.

## Remaining integration work

1. Port the remaining species as new `.tres` data plus attack resources
   (`ProjectileAttack`, `ChargeAttack`, `HeavyAttack`) and, where pursuit truly
   differs, a small `Creature` subclass. No species numbers belong in
   `creature.gd`.
2. Add the Jeep as its own `Vehicle` system plus an enter/exit interaction, and
   let weapons mount to it.
3. Move the encounter's composition into data (an `EncounterDefinition`
   resource) so scenes are authored, not hardcoded.
4. Add audio buses and event-driven SFX (shots, bites, footsteps, UI stings).
5. Add a pause/restart menu and a scenario hook for scripted regression scenes.
6. Aim assist, as a toggleable camera-easing component (the reference has it).
