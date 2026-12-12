class_name Pickup
extends Node3D
## A crate the player takes with E. Data-driven: the PickupData resource says
## whether it restores health or reserve ammo, and which weapon that ammo fits.
##
## Owns: availability, visibility and the respawn timer.
## Depends on: the player's WeaponHost/Health through can_take(player)/take(player).
## Failure cases: a full reserve or full health refuses the pickup, and the
## prompt disappears instead of offering something that cannot be taken; a
## respawn delay of zero or less restores the crate on the next frame rather
## than leaving it hidden until something else wakes the timer.

signal taken(pickup: Pickup)

@export var data: PickupData
@export var collected := false

var _cooldown := 0.0
## True from the moment a crate is consumed until it is restored. Separate from
## the timer so a zero-second respawn still passes through one frame of
## "unavailable" instead of being immediately takeable again.
var _respawn_pending := false
var _crate: Node3D
var _time := 0.0


func _ready() -> void:
	add_to_group("pickups")
	_build()


## Whether this crate can be picked up right now, including whether the player
## has room for its contents.
func can_take(player: Player) -> bool:
	return data != null and not _respawn_pending and _would_accept(player)


## Dry run of take(): the same capacity rules, without side effects.
func _would_accept(player: Player) -> bool:
	if player == null:
		return false
	match data.kind:
		PickupData.Kind.AMMO:
			if player.weapon_host == null:
				return false
			return player.weapon_host.can_accept_ammo(data.weapon_id, data.amount)
		PickupData.Kind.HEALTH:
			return player.current_health() < player.max_health()
	return false


func prompt_text() -> String:
	return "E   Pick up %s" % data.display_name if data != null else ""


## Returns true when the crate was consumed.
func take(player: Player) -> bool:
	if not can_take(player):
		return false
	var accepted := 0
	match data.kind:
		PickupData.Kind.AMMO:
			accepted = player.weapon_host.add_ammo(data.weapon_id, data.amount)
		PickupData.Kind.HEALTH:
			accepted = int(round(player.heal(float(data.amount))))
	if accepted <= 0:
		return false
	_cooldown = maxf(0.0, data.respawn_seconds)
	_respawn_pending = true
	visible = false
	collected = true
	taken.emit(self)
	return true


func _process(delta: float) -> void:
	_time += delta
	if _respawn_pending:
		_cooldown = maxf(0.0, _cooldown - delta)
		if _cooldown == 0.0:
			_respawn_pending = false
			collected = false
			visible = true
	if _crate != null and visible:
		_crate.position.y = 0.45 + sin(_time * 2.4) * 0.07
		_crate.rotation.y = _time * 0.8


func reset() -> void:
	_cooldown = 0.0
	_respawn_pending = false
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
