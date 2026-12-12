class_name WeaponData
extends Resource
## Data-driven weapon definition. WeaponHost owns the runtime state
## (WeaponState); this resource only describes the weapon.

enum Kind { RIFLE, SHOTGUN }

@export var id: StringName = &"rifle"
@export var display_name := "Rifle"
@export var kind: Kind = Kind.RIFLE

@export_group("Ballistics")
@export var damage := 15.0
## Pellets per trigger pull; 1 for a single-projectile weapon.
@export var pellets := 1
## Half-angle of the pellet cone, in degrees.
@export var spread_degrees := 0.0
@export var shots_per_second := 9.0
@export var range_meters := 90.0
@export var recoil := 0.006

@export_group("Ammunition")
@export var magazine_size := 30
@export var starting_reserve := 90
@export var max_reserve := 240
@export var reload_seconds := 1.4
@export var pickup_amount := 60

@export_group("Presentation")
@export var muzzle_color := Color(1.0, 0.82, 0.45)
@export var body_color := Color(0.16, 0.17, 0.15)

func fire_interval() -> float:
	return 1.0 / maxf(shots_per_second, 0.01)
