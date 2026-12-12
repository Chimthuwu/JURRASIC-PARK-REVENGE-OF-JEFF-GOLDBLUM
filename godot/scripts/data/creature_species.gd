class_name CreatureSpecies
extends Resource
## Shared creature data. Every creature reads one of these, so adding a species
## is a new .tres (plus, when its behaviour truly differs, a small script that
## overrides the Creature hooks) rather than a new copy of the shared logic.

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
## Territory radius measured from the spawn point; beyond it the creature returns home.
@export var leash_radius := 38.0
## Distance an attacker tries to hold while biting.
@export var stand_off := 2.1
## Distance a non-attacker holds while circling, before its turn to bite.
@export var wait_ring := 4.8
## Seconds of being hunted before creatures stop approachng only from the front.
@export var no_circle_time := 8.0
@export var front_spread_degrees := 15.0
@export var circle_speed_multiplier := 0.55
@export var flinch_speed_multiplier := 0.35
@export var flinch_duration := 0.12

@export_group("Attack")
@export var bite_damage := 15.0
@export var bite_interval := 1.1
@export var bite_windup := 0.32
@export var bite_reach := 2.9
@export var leap_damage := 20.0
@export var leap_interval := 3.0
@export var leap_min_range := 3.6
@export var leap_max_range := 7.0
@export var leap_duration := 0.55
