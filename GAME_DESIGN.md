# Game design

What this game is meant to be. Written from the approved plan. Edit it freely: once you do, Volley OS leaves it alone. Your newer notes in Volley OS override it.

## The request, in the user's own words
> Hes back, And he's pissed! Jeff Goldblum has as returns to the fucking what they call it, Isla Sauna, the fucking Jurassic Park Island. And he wants to make his own fucking theme park, except it's like... The dinosaurs escaped again, who would have thought? And so like fucking Now it is your job as Jeff Goldwroom to fucking save the fucking island again. Let's just like make it like a fucking 3D fucking art like It's like a sandbox fucking Jurassic Park where you can just like fucking see the dinosaurs and kill them and be killed by them and just like have like hell human NPCs as well and like fucking cars and shit and like fucking make the T-Rex chase the car and you gotta fucking do the Jeff Goldblum and like Like that laugh, He's on the helicopter. Yeah, I'm talking today like you're in the fast-dressing pot brewery. Yeah, we got a feature that as well (the one when hes on the helicopter) .. So essentially make it like a fucking like open world survival game with dinosaurs, you are Jeff Goldblum, Andrassic Park, there should be... every kind of dinosaur and they should be fucking trying to kill you. Make it the Godot engine. Try and get the dinosaurs and the island to look as accurate select the movies as you can.
> 
> ## Expanded brief, agreed by the writer and reviewer
> Build a complete first version now. Anything marked as later can wait for a later round.
> 
> # Jurassic Park: Revenge of Jeff Goldblum — build this
> 
> **The pitch:** He's back. And he's pissed. Jeff Goldblum returns to Isla Sauna — the Jurassic Park island — to open his own fucking theme park. His park, his rules. Then the dinosaurs escaped again. Who would have thought? Now it's your job as Jeff Goldblum to save the fucking island again.
> 
> Make it a 3D open-world survival sandbox: you can see the dinosaurs, kill them, and get killed by them. Human NPCs, cars and shit, and the T-Rex chasing the car. And you gotta do the Jeff Goldblum — that laugh on the helicopter, and his whole manner with it.
> 
> **Build target (read this first):** You asked for Godot. This Volley workflow previews and checks static HTML/JavaScript only, so it can't run or verify a Godot project. Default: build it as a static HTML/JavaScript game with WebGL 3D (three.js or similar) so it actually runs here. Tell me up front which engine you're using. If Godot is a hard requirement for you, say so before you start and we'll decide together — don't quietly switch engines on me, and don't build something that can't be previewed here.
> 
> **Goal and win condition:** A 3D open-world survival sandbox where you play Jeff Goldblum on a dinosaur-infested island. Explore on foot and by car, scavenge weapons and ammo, fight every kind of dinosaur from the films, cross paths with human NPCs, survive the T-Rex chasing the car, and save the island. The park is Jeff's — saving the island means saving his park.
> 
> **Proposed win condition (my choice, since you didn't specify one — change it if you want):** The island is saved when Jeff has done both of these:
> 1. **Cleared the three rampaging packs** — fixed spawns with fixed counts: the Velociraptor pack at the main gate (5), the Dilophosaurus pack in the jungle (4), and the Triceratops herd by the ruins (3). Each pack is listed on the HUD. "Dealt with" means killed: a pack is cleared when its last dinosaur is dead.
> 2. **Killed the T-Rex.** The T-Rex is a boss — it takes a lot of ammo and can be killed, and it's the one that chases the car. Surviving the chase means staying alive and keeping the car moving until you break away from it (outrun it for about 15 seconds); it gives up and returns to its territory. The chase is survived by escaping, not by killing it mid-chase — you can kill it on foot or from the car afterwards.
> 
> When all four objectives are done, show a clear "island saved" victory state. Progress survives death: dead dinosaurs stay dead and cleared packs stay cleared when you die and respawn. The free-roaming dinosaurs that hunt you constantly don't count toward the win — only the three marked packs and the T-Rex do. Free sandbox play stays open before and after the win.
> 
> **Core loop / main flow:**
> 1. Open on the helicopter: Jeff flying in, the laugh, then land on the island.
> 2. Explore on foot — jungle, roads, gates, the ruined park.
> 3. Dinosaurs hunt you constantly. Fight them, run, or hide. They can and will kill you.
> 4. Scavenge weapons and ammo, and keep Jeff alive.
> 5. Run into human NPCs — panicking, cowering, getting eaten. Rescue them or leave them. (I'm reading "hell human NPCs" as helpless people caught in the middle; tell me if you meant something else.)
> 6. Get in a car and drive — and when the T-Rex shows up, survive the chase.
> 7. Clear the packs and kill the T-Rex to save the island. Die and you respawn, with the island still a sandbox.
> 
> **Controls:** Standard third-person. WASD to move, mouse to look (pointer lock), Shift to sprint, left-click to shoot, right-click to aim, R to reload, 1/2 to switch weapons, E to interact (pick up, talk, enter/exit car), Esc to pause. Cars: E to get in and out, WASD to drive, Space for the handbrake.
> 
> **Look:** Real 3D models, not sprites. A lush tropical island that looks as close to the films as we can get: dense jungle, fog, rain and sun, the main gate, electric fences, the Visitor Center, labs, helipad, dirt roads, and the film's Jeeps/Explorers. Dinosaurs with the films' proportions, movement and colours. Humid, green, cinematic lighting.
> 
> **The island:** One island, called Isla Sauna as you called it, laid out like the Jurassic Park island: the main gate, the Visitor Center, the labs, the helipad, fences and dirt roads, with dense jungle around and between them. If you meant the Isla Sorna / Site B layout instead, say so — but build one coherent island, not a mash of both.
> 
> **Sound:** Jungle ambience, dinosaur roars and calls (the T-Rex roar especially), footsteps, gunshots, car engine, helico

## Player fantasy
You are Jeff Goldblum: back on Isla Sauna to open your own park, rifle in hand, saving the island from its escaped dinosaurs with dry wit and poor impulse control.

## Pillars and intended feelings
- Jeff Goldblum's voice: original, profane, hilarious quips in his cadence, never lifted from the films
- Jurassic Park texture: lush jungle, fog, electric fences, the main gate and the ruined park
- Visible danger: dinosaurs that hunt, chase, attack and kill, and stay dead when killed
- The signature moments: the helicopter laugh and the T-Rex chasing the Jeep

## Genre
Third-person 3D action-survival sandbox with driving and light rescue play.

## Camera and view
Third-person over-the-shoulder camera about 4.5m behind Jeff, 60-degree FOV, soft spring follow, pulled in by walls and never under the floor; tighter aim zoom; low wide car camera; cinematic helicopter crane in the intro. While firing, aim assist eases the camera toward the nearest live raptor within a 35-degree cone and 40m.

## Core loop and verbs
Land on the helipad, scavenge ammo, fight or flee the dinosaurs, clear the three marked packs, drive into T-Rex territory, survive the chase, kill the T-Rex and save the island; keep free-roaming before and after the win.

## Controls
WASD move; mouse look (pointer lock optional); Shift sprint; left-click shoot; right-click aim; R reload; 1/2 switch weapons; E interact (pick up, talk, enter/exit car); Space handbrake in the car; Esc pause. Enter starts the game and skips the intro; skipping hands over control immediately with no further landing animation. Arrow keys rotate the camera as a keyboard-only alternative to mouse look.

## The first 60 seconds
The helicopter intro plays with the laugh; Jeff lands at the helipad; short on-screen prompts teach move, sprint, aim, shoot, reload and interact; the HUD objective points at the Velociraptor pack at the main gate; the first raptors attack within about 30 seconds.

## Challenge, failure and recovery
Ammo is finite, packs swarm and circle, the Dilophosaurus spits and the Triceratops charges; the T-Rex is a bullet sponge that can end a run fast. Aim assist keeps sustained fire on target within a stated cone, but positioning and ammo still matter. Death costs position, not progress.

## Winning, losing, pause and restart
Win: clear the three packs and kill the T-Rex, then the island-saved victory card, free roam and restart. Lose: Jeff dies, a death card plays, and he respawns at the helipad after about 2.5 seconds with kills and cleared packs kept. Pause: Esc. Restart: from the pause menu.

## What makes it this game
- The helicopter approach with Jeff's laugh over the rotor
- The T-Rex chasing the Jeep and the 15-second escape
- Jeff's original quips triggered by dinosaurs, cars and NPCs

## Progression and content
Fixed objectives with fixed pack counts; dead dinosaurs stay dead; ammo, health and weapon pickups; no XP, levels or upgrades.

## Audio and feedback
Synthesised Web Audio throughout: jungle ambience, rain, dinosaur calls and roars, gunshots, reloads, footsteps, car engine, helicopter rotor, UI stings and an original heroic theme that evokes the films without copying them. The laugh is an original imitation: a clearly marked placeholder now, replaced before the game is done by a much better imitation made in code or an in-project generated audio file, or by a clip the user supplies. A code-synthesised laugh may not sound convincingly like him. No film audio.

## Technical assumptions
Static HTML/JavaScript with the three.js starter kit and Rapier physics; index.html at the root, plain ES modules, no build step, no npm, no CDN or external requests. Seeded randomness from the kit's src/rng.js with the seed from ?vosSeed=N. All tuning in src/tuning.js, including aim assist, raptor and rifle numbers, pack counts and the no-circle timer. Fixed 60Hz simulation with interpolation and a hidden-window watchdog. Test hook window.volleyGame = { state(), scenario(name) }; state() returns plain JSON from the live simulation; intro.played and audio.laughPlayed are set only when the sequence and laugh actually run; scenarios only reposition the player at named spots and never set results. Keyboard works without pointer lock; left-click fires with or without it. Clean console, no failed requests, p95 frame under 50ms.

## Out of scope
- Godot build, unless the user makes it a hard requirement before the build
- The rest of the film dinosaur roster (Brachiosaurus, Spinosaurus, Pteranodon, Ankylosaurus, Parasaurolophus, Compsognathus and the rest) - later round
- The full island map beyond the coherent slice - later round
- More vehicles, more NPC set pieces, day/night and weather cycles, save/load - later rounds
- Multiplayer, mobile/touch controls and remappable keys in this version
- Film models, film footage, film audio or lifted dialogue

## Build order
1. Landing on Isla Sauna: A complete thin slice: the helicopter intro with the laugh, third-person Jeff with quips, subtitles and an idle fidget, teaching prompts, a rifle with ammo and reload, a hunting pack of five Velociraptors that can kill him, death and respawn with progress kept, a HUD, and a gate-secured banner when the pack is cleared.
2. Every Dinosaur, Every Pack: Adds Dilophosaurus, Triceratops and the T-Rex boss with distinct models and hunting AI, the jungle and ruins packs alongside the gate raptors, free-roaming hunters that stalk Jeff and never count toward the win, a second weapon and ammo pickups, and the full island-saved victory once all three packs and the T-Rex are dead.
3. The Chase and the Jeep: Adds the drivable park Jeep (enter/exit, arcade physics, shooting from the car, Jeff's behind-the-wheel quips and reactions).
4. The Open Island: Expands the actual island across the full bounds with new jungle, roads, ruins and dinosaur territories, including the northern T-Rex territory and chase road, rebuilds the nav graph from the expanded colliders so it plays as one open world instead of a southern corridor, and finishes the Jeep's gate clearance with multi-probe collision, dinosaur footprint push-out and Jeff push-out.
5. First Person and Park Fixes: Fixes F8 first person to toggle both ways with visible hands or a weapon (checked by playing, since the harness cannot send F8), leashes each pack to its territory, keeps the T-Rex in the north, moves the hard-coded 27 m Dilophosaurus and Triceratops alert range into src/tuning.js, gives the shotgun its spread, pellets, rebalanced damage, shell crates and own icon, removes any remaining auto aim, and fixes the gate raptor 7 s hold and the near-Dilophosaurus no-damage bugs.
6. The People of Isla Sauna: Adds human NPCs who panic, cower, run and can be eaten, Jeff's quips about them, and the E-to-rescue flow that leads survivors to the helipad and counts them rescued.
7. Goldblum Polish: A full visual, audio and feel pass: finished dinosaur, Jeff, gate and ruins models; the final mix of the original heroic theme; a much better code-made laugh (or the user's clip) replacing the placeholder; HUD, subtitle and accessibility polish; and performance tuning.

## Known risks
- Code-built dinosaurs may read as crude; mitigate with strong silhouettes, colour, animation and a dedicated polish pass; if they cannot be made recognisable, tell the user before building
- The Jeff Goldblum caricature may not read as him; it is an original stylised likeness, not film footage, and the user is told up front
- The T-Rex chase may feel wrong; prototype the speed, gap and 15-second escape early and tune them
- Performance with many dinosaurs; use instancing, LOD, culling and spawn caps
- FBX library packs may not load in the kit; fall back to code-built fences, vehicles and NPCs
- Synthesised audio may sound thin; layer sounds in code and replace the placeholder laugh
- Aim assist could make combat too easy or too hard; keep the cone, range, damage, fire rate and the no-circle timer in tuning.js and tune against the checks

## Guesses that nobody has approved as requirements
- Engine: browser three.js, not Godot, because this workflow cannot preview or check Godot
- Win condition: clear the three fixed packs (5 raptors at the main gate, 4 dilophosaurus in the jungle, 3 triceratops at the ruins) and kill the T-Rex
- 'Hell human NPCs' means helpless survivors who panic, can be eaten and can be rescued
- Island: one coherent Isla Sauna with helipad, main gate, Visitor Center/lab ruins, fences, dirt roads and dense jungle; not a mash-up with Site B
- Tone: keep the profane, comedic voice of the pitch in Jeff's quips
- The laugh: a code-made imitation, clearly marked as a placeholder, replaced before the game is done by a better in-project imitation or a user-supplied clip; never film audio
- Jeff is an original low-poly caricature - glasses, curls, black clothes and manner - not a true face likeness
- Dinosaurs and vehicles are stylised approximations with the films' proportions and colours, not film-accurate replicas
- The car is a park Jeep/Explorer-style vehicle, resprayed, not a copied film vehicle
- Third-person camera; pointer lock optional; keyboard-only play supported
- Music: original and synthesised, evoking the films without copying them
- Difficulty: Jeff has 150 HP; a raptor bites for 15 every 1.1 seconds; ammo is scarce

## Questions still open (with what was assumed)
- You asked for Godot. Is that a hard requirement, or is a browser-playable three.js build fine? Assumed: A browser-playable three.js build, because this workflow can only preview and check static HTML/JavaScript.
- Jeff will be a low-poly caricature - glasses, curls, black shirt, his manner - and the dinosaurs and vehicles will be stylised rather than film-accurate. Is that acceptable? Assumed: Yes: original stylised assets with no film models, audio or dialogue; if a true likeness or film accuracy is required, say so before the build.
- Will you supply a laugh clip, or should the game use a code-made imitation that may not sound convincingly like him? Assumed: A code-made imitation for now, clearly marked as a placeholder, replaced before the game is done by a much better in-project imitation or your clip; never film audio.

<!-- volley-os:design thread=6d0a4412b479 sha=f72b45b02b4be4ca -->
