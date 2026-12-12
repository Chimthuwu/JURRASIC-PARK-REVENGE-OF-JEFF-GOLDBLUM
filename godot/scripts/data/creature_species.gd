class_name CreatureSpecies
extends Resource
## Shared creature data. Every creature reads one of these, so adding a species
## is a new .tres (plus, when its pursuit truly differs, a small script that
## overrides the Creature hooks) rather than a new copy of the shared logic.
##
## Attacks are composed, not described here: `attacks` holds CreatureAttack
## resources (bite, leap, and later projectile/charge/heavy), each with its own
## cooldown, range and damage. Adding a move is data.

@export var id: StringName = &"velociraptor"
@export var display_name := "Velociraptor"

@export_group("Body")
@export var max_health := 60.0
@export var body_radius := 0.55
@export var body_height := 1.6
@export var move_speed := 6.8
@export var turn_speed := 9.0

@export_group("Senses")
## Furthest distance at which the creature can acquire a target it can see.
@export var sight_range := 30.0
## Total horizontal cone of vision, in degrees (half on each side of forward).
@export var field_of_view_degrees := 110.0
## Radius in which a loud noise (a gunshot) alerts the creature through walls.
@export var hearing_range := 72.0

@export_group("Hunt")
@export var alert_duration := 0.55
## Territory radius measured from the spawn point; beyond it the creature walks home.
@export var leash_radius := 38.0
## Fraction of the leash a returning creature must reach before it may fight
## again. The gap between this and 1.0 is the hysteresis that prevents a
## return/chase loop at the boundary.
@export var leash_reenter_ratio := 0.8
## Distance an attacker tries to hold while biting.
@export var stand_off := 2.1
## Distance a non-attacker holds while circling, before its turn to bite.
@export var wait_ring := 4.8
## Seconds of being hunted before the pack stops squeezing towards the front.
@export var no_circle_time := 8.0
@export var circle_speed_multiplier := 0.55
@export var flinch_speed_multiplier := 0.35
@export var flinch_duration := 0.12

@export_group("Separation")
## Packmates inside this radius push each other apart so bodies do not overlap.
@export var separation_radius := 1.9
## How strongly the push bends the creature's desired direction (0..1+).
@export var separation_weight := 0.8

@export_group("Attacks")
## Tried in order; the first attack whose gate passes is used. Entries are
## CreatureAttack resources; the array is kept loosely typed so the .tres stays
## readable, and Creature validates the entries when it spawns.
@export var attacks: Array[Resource] = []
