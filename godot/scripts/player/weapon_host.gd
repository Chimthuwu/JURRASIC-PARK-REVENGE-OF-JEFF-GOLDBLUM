class_name WeaponHost
extends Node3D
## Owns the player's weapons: two WeaponStates, hitscan resolution, reloads,
## switching and ammo pickups.
##
## Depends on: WeaponData resources, a Camera3D for the aim ray, and any
## collider that implements take_damage().
## Failure cases: firing with an empty magazine or mid-reload is refused;
## a pickup for a weapon the player does not carry is refused.

signal ammo_changed(weapon_id: StringName, magazine: int, reserve: int)
signal weapon_changed(data: WeaponData, magazine: int, reserve: int)
signal fired(data: WeaponData, origin: Vector3, direction: Vector3)
signal recoil(amount: float)

@export var primary: WeaponData
@export var secondary: WeaponData
## Physics layers a bullet can hit: world plus creatures.
@export_flags_3d_physics var hit_mask := 1 | 4

# weapon_host.gd is mounted on the camera, so the parent is the aim source.
@onready var camera: Camera3D = get_parent() as Camera3D

var _states: Array[WeaponState] = []
var _models: Array[WeaponModel] = []
var _index := 0


func _ready() -> void:
	setup()


func setup() -> void:
	if primary == null or camera == null:
		return
	_states.clear()
	for old in _models:
		old.queue_free()
	_models.clear()
	for data in _available_data():
		_states.append(WeaponState.new(data))
		var model := WeaponModel.new()
		add_child(model)
		model.build(data)
		model.visible = false
		_models.append(model)
	_index = 0
	_apply_selection()


func _available_data() -> Array[WeaponData]:
	var list: Array[WeaponData] = []
	if primary != null:
		list.append(primary)
	if secondary != null:
		list.append(secondary)
	return list


func tick(delta: float) -> void:
	for state in _states:
		state.tick(delta)
	for model in _models:
		model.tick(delta)
	if _states.is_empty():
		return
	var state := current_state()
	if state.reserve > 0 and state.magazine == 0 and not state.is_reloading():
		# Running dry with spare ammo reloads automatically; it keeps the
		# encounter moving without hiding the reload cadence from the player.
		state.begin_reload()


func current_data() -> WeaponData:
	if _states.is_empty():
		return null
	return _states[_index].data


func current_state() -> WeaponState:
	return _states[_index]


func is_reloading() -> bool:
	return not _states.is_empty() and current_state().is_reloading()


func reload_progress() -> float:
	return 0.0 if _states.is_empty() else current_state().reload_progress()


func try_fire() -> bool:
	if _states.is_empty() or camera == null:
		return false
	var state := current_state()
	if not state.try_fire():
		return false
	var data := state.data
	_emit_shots(data)
	if _index < _models.size():
		_models[_index].flash()
	recoil.emit(data.recoil)
	ammo_changed.emit(data.id, state.magazine, state.reserve)
	fired.emit(data, camera.global_position, -camera.global_transform.basis.z)
	return true


func reload() -> bool:
	if _states.is_empty():
		return false
	var state := current_state()
	var started := state.begin_reload()
	if started:
		ammo_changed.emit(state.data.id, state.magazine, state.reserve)
	return started


func switch_to(index: int) -> bool:
	if index < 0 or index >= _states.size() or index == _index:
		return false
	_index = index
	_apply_selection()
	return true


func switch_by_id(weapon_id: StringName) -> bool:
	for i in range(_states.size()):
		if _states[i].data.id == weapon_id:
			return switch_to(i)
	return false


## Adds reserve ammo to the matching weapon and returns what was accepted.
func add_ammo(weapon_id: StringName, amount: int) -> int:
	for state in _states:
		if state.data.id == weapon_id:
			var accepted := state.add_ammo(amount)
			if accepted > 0:
				state.refill_from_empty()
				ammo_changed.emit(state.data.id, state.magazine, state.reserve)
			return accepted
	return 0


func reset_weapons() -> void:
	for i in range(_states.size()):
		_states[i] = WeaponState.new(_states[i].data)
	_index = 0
	_apply_selection()


func _apply_selection() -> void:
	for i in range(_models.size()):
		_models[i].visible = i == _index
	if _states.is_empty():
		return
	var state := current_state()
	weapon_changed.emit(state.data, state.magazine, state.reserve)
	ammo_changed.emit(state.data.id, state.magazine, state.reserve)


func _emit_shots(data: WeaponData) -> void:
	var origin := camera.global_position
	var forward := -camera.global_transform.basis.z
	var right := camera.global_transform.basis.x
	var up := camera.global_transform.basis.y
	var spread := deg_to_rad(data.spread_degrees)
	for pellet in range(maxi(1, data.pellets)):
		var direction := forward
		if spread > 0.0:
			var angle := randf() * TAU
			var radius := sqrt(randf()) * spread
			direction = (forward + right * sin(angle) * radius + up * cos(angle) * radius).normalized()
		_resolve_hit(origin, direction, data.damage, data.range_meters)


func _resolve_hit(origin: Vector3, direction: Vector3, damage: float, distance: float) -> void:
	var space := get_world_3d().direct_space_state
	if space == null:
		return
	var query := PhysicsRayQueryParameters3D.create(origin, origin + direction * distance, hit_mask)
	var owner_body := _owner_body()
	if owner_body != null:
		query.exclude = [owner_body.get_rid()]
	var hit := space.intersect_ray(query)
	if hit.is_empty():
		return
	var collider: Object = hit.get("collider")
	if collider != null and collider.has_method("take_damage"):
		collider.call("take_damage", damage, owner_body)


func _owner_body() -> CollisionObject3D:
	var node := get_parent()
	while node != null:
		if node is CollisionObject3D:
			return node as CollisionObject3D
		node = node.get_parent()
	return null
