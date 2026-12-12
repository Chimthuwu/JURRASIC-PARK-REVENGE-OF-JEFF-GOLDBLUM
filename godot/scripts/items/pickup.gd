class_name Pickup
extends Node3D
## A crate the player takes with E. Data-driven: the PickupData resource says
## whether it restores health or reserve ammo, and which weapon that ammo fits.
##
## Owns: visibility and its respawn timer.
## Depends on: the player's WeaponHost/Health through take(player).
## Failure cases: a full reserve or full health refuses the pickup and leaves
## the crate in the world instead of wasting it.

signal taken(pickup: Pickup)

@export var data: PickupData
@export var collected := false

var _cooldown := 0.0
var _crate: Node3D
var _time := 0.0


func _ready() -> void:
	add_to_group("pickups")
	_build()


func can_take(_player: Player) -> bool:
	return data != null and _cooldown <= 0.0


func prompt_text() -> String:
	return "E   Pick up %s" % data.display_name if data != null else ""


## Returns true when the crate was consumed.
func take(player: Player) -> bool:
	if data == null or _cooldown > 0.0 or player == null:
		return false
	var accepted := 0
	match data.kind:
		PickupData.Kind.AMMO:
			if player.weapon_host == null:
				return false
			accepted = player.weapon_host.add_ammo(data.weapon_id, data.amount)
		PickupData.Kind.HEALTH:
			accepted = int(round(player.heal(float(data.amount))))
	if accepted <= 0:
		return false
	_cooldown = data.respawn_seconds
	visible = false
	collected = true
	taken.emit(self)
	return true


func _process(delta: float) -> void:
	_time += delta
	if _cooldown > 0.0:
		_cooldown = maxf(0.0, _cooldown - delta)
		if _cooldown == 0.0:
			collected = false
			visible = true
	if _crate != null and visible:
		_crate.position.y = 0.45 + sin(_time * 2.4) * 0.07
		_crate.rotation.y = _time * 0.8


func reset() -> void:
	_cooldown = 0.0
	collected = false
	visible = true


func _build() -> void:
	var tint := Color(0.95, 0.69, 0.2) if data == null else data.tint
	_crate = Node3D.new()
	_crate.position.y = 0.45
	add_child(_crate)
	MeshKit.box(_crate, Vector3(0.75, 0.42, 0.48), Color(0.3, 0.35, 0.18))
	MeshKit.box(_crate, Vector3(0.79, 0.09, 0.52), Color(0.18, 0.22, 0.11), Vector3(0, 0.17, 0))
	MeshKit.box(_crate, Vector3(0.2, 0.43, 0.5), tint)
	# A faint ground ring so the crate reads in the undergrowth.
	var ring := MeshKit.cylinder(self, 0.48, 0.48, 0.01, Color(0.84, 0.72, 0.46), Vector3(0, 0.02, 0), Vector3.ZERO, 20)
	ring.material_override = MeshKit.material(Color(0.84, 0.72, 0.46, 0.3))
	if data != null and data.kind == PickupData.Kind.HEALTH:
		MeshKit.box(_crate, Vector3(0.26, 0.06, 0.06), Color(0.95, 0.95, 0.92), Vector3(0, 0, -0.26))
		MeshKit.box(_crate, Vector3(0.06, 0.26, 0.06), Color(0.95, 0.95, 0.92), Vector3(0, 0, -0.26))
