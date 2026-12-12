class_name GameplayTuning
extends Resource
## Every feel-defining number for the vertical slice.
##
## Owned by the level (see Encounter.tuning) and passed to the systems that need
## it. It is a Resource so a designer can duplicate and rebalance a run without
## touching code, and so tests can build a small deterministic variant.

@export_group("Player")
@export var player_max_health := 150.0
@export var walk_speed := 4.2
@export var sprint_speed := 7.5
@export var ground_acceleration := 40.0
@export var jump_velocity := 7.4
@export var gravity := 22.0
@export var coyote_time := 0.12
@export var jump_buffer := 0.14
@export var eye_height := 1.62
@export var respawn_delay := 2.5
@export var start_position := Vector3(0.0, 0.0, 16.0)
@export var start_yaw_degrees := 0.0

@export_group("Camera")
@export var camera_distance := 4.5
@export var aim_distance := 2.7
@export var shoulder_offset := 0.6
@export var camera_height := 1.72
@export var field_of_view := 60.0
@export var aim_field_of_view := 46.0
@export var look_sensitivity := 0.0026
@export var min_pitch := -0.6
@export var max_pitch := 0.7
@export var camera_follow := 18.0
## Rates for the keyboard-only camera alternative (arrow keys).
@export var key_yaw_rate := 2.2
@export var key_pitch_rate := 1.3

@export_group("Interaction")
@export var pickup_reach := 2.4
@export var pickup_respawn := 40.0

@export_group("Encounter")
@export var raptor_spawn := Vector3(-8.0, 0.0, -12.0)
@export var raptor_count := 1
