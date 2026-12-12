class_name PickupData
extends Resource
## What a world pickup gives the player. Ammo pickups name the weapon whose
## reserve they fill, so a new weapon needs no new pickup code.

enum Kind { AMMO, HEALTH }

@export var kind: Kind = Kind.AMMO
@export var display_name := "Ammo crate"
## Matches WeaponData.id for AMMO pickups.
@export var weapon_id: StringName = &"rifle"
@export var amount := 60
@export var tint := Color(0.95, 0.69, 0.2)
@export var respawn_seconds := 40.0
