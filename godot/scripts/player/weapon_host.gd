class_name WeaponHost
extends Node3D
## Owns the player's weapons: two WeaponStates, hitscan resolution, reloads,
## switching and ammo pickups.
##
## Depends on: WeaponData resources, a Camera3D for the aim ray, and any
## collider that implements take_damage().
## Failure cases: firing with an empty magazine or mid-reload is refused;
## a pickup for a weapon the player does not carry is refused; a shot that
## cannot resolve an aim point falls back to the camera forward axis.
##
## Aiming: the crosshair points down the camera's centre ray, and shots leave
## the player's shoulder and converge on what that ray hits. Close range is the
## hard case: the shoulder camera sits ~0.6 m to the side and 4.5 m back, so a
## raptor directly in front of Jeff is not on the camera ray at all. Shots are
## therefore fired from the player towards a focus point 40 m along the camera
## ray when nothing is under the crosshair, which removes the parallax error at
## contact range without changing long-range aiming (a target under the
## crosshair is aimed at directly).

signal ammo_changed(weapon_id: StringName, magazine: int, reserve: int)
signal weapon_changed(data: WeaponData, magazine: int, reserve: int)
signal fired(data: WeaponData, origin: Vector3, direction: Vector3)
signal recoil(amount: float)
signal reload_finished(weapon_id: StringName, magazine: int, reserve: int)

## How far the aim probe looks before falling back to a focus point.
const AIM_PROBE_DISTANCE := 120.0
## Focus distance used when the crosshair is on empty air. Short enough that the
## shoulder offset contributes almost no error over a bite's reach.
const AIM_FOCUS_DISTANCE := 40.0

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
		_states.append(_make_state(data))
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


## Creates a runtime state and wires its notifications to this host, so a reload
## that finishes between shots still reaches the HUD.
func _make_state(data: WeaponData) -> WeaponState:
	var state := WeaponState.new(data)
	state.reload_finished.connect(_on_state_reload_finished.bind(state))
	return state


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


## Whether the reserve has room for at least some of `amount`. Pickups ask this
## so availability matches what take() would actually do.
func can_accept_ammo(weapon_id: StringName, amount: int) -> bool:
	if amount <= 0:
		return false
	for state in _states:
		if state.data.id == weapon_id:
			return state.reserve < state.data.max_reserve
	return false


func reset_weapons() -> void:
	for i in range(_states.size()):
		_states[i] = _make_state(_states[i].data)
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


func _on_state_reload_finished(_magazine: int, _reserve: int, state: WeaponState) -> void:
	# One event per completed reload: the HUD clears "RELOADING" and the shot
	# count is current even if the player never pulls the trigger again.
	ammo_changed.emit(state.data.id, state.magazine, state.reserve)
	reload_finished.emit(state.data.id, state.magazine, state.reserve)


## The point shots are aimed at: whatever the crosshair is on, or a focus point
## 40 m out when it is on nothing.
func aim_point() -> Vector3:
	if camera == null:
		return global_position - global_transform.basis.z * AIM_FOCUS_DISTANCE
	var origin := camera.global_position
	var forward := -camera.global_transform.basis.z
	var fallback := origin + forward * AIM_FOCUS_DISTANCE
	if not is_inside_tree():
		return fallback
	var space := get_world_3d().direct_space_state
	if space == null:
		return fallback
	var query := PhysicsRayQueryParameters3D.create(origin, origin + forward * AIM_PROBE_DISTANCE, hit_mask)
	var owner_body := _owner_body()
	if owner_body != null:
		query.exclude = [owner_body.get_rid()]
	var hit := space.intersect_ray(query)
	if hit.is_empty():
		return fallback
	return hit.get("position", fallback)


## Direction the next shot will travel, from the player's shoulder to the focus.
func aim_direction() -> Vector3:
	var origin := muzzle_position()
	var focus := aim_point()
	var direction := focus - origin
	if direction.length() < 0.5:
		return -camera.global_transform.basis.z if camera != null else Vector3.FORWARD
	return direction.normalized()


## Where bullets leave the body: the owner's aim marker, so the ray starts at
## Jeff rather than behind him at the camera.
func muzzle_position() -> Vector3:
	var owner_body := _owner_body()
	if owner_body == null:
		return global_position
	var marker := owner_body.get_node_or_null("AimTarget") as Node3D
	if marker != null:
		return marker.global_position
	return owner_body.global_position + Vector3(0.0, 1.3, 0.0)


func _emit_shots(data: WeaponData) -> void:
	var origin := muzzle_position()
	var forward := aim_direction()
	var right := forward.cross(Vector3.UP)
	if right.length() < 0.001:
		right = camera.global_transform.basis.x
	right = right.normalized()
	var up := right.cross(forward).normalized()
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
