class_name PlayerCamera
extends Node3D
## Third-person shoulder camera that collapses into first person.
##
## Owns: yaw, pitch, boom length, field of view, pointer capture.
## Depends on: GameplayTuning data, a pitch pivot and a Camera3D in the scene,
## and the physics world for camera collision.
## Failure cases: a wall behind the player shortens the boom instead of letting
## the camera clip through it; without a mouse the view can still be driven by
## look_at_yaw()/look_pitch() (tests and scripted scenes use those).

@export_flags_3d_physics var collision_mask := 1

# Node contract for player.tscn: the rig owns a pitch pivot with the camera under it.
@onready var pitch_pivot: Node3D = get_node_or_null("Pitch")
@onready var camera: Camera3D = get_node_or_null("Pitch/Camera")

var tuning: GameplayTuning
var first_person := false
var aiming := false

var _yaw := 0.0
var _pitch := 0.12
var _distance := 4.5
var _fov := 60.0
var _kick := 0.0


func setup(config: GameplayTuning, start_yaw_degrees := 0.0) -> void:
	tuning = config
	_pitch = 0.12
	_distance = tuning.camera_distance if tuning != null else 4.5
	_fov = tuning.field_of_view if tuning != null else 60.0
	look_at_yaw(deg_to_rad(start_yaw_degrees))
	if camera != null:
		camera.fov = _fov
		camera.current = true
	_update_camera_position()


func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED and tuning != null:
		var motion := event as InputEventMouseMotion
		look_at_yaw(_yaw - motion.relative.x * tuning.look_sensitivity)
		look_pitch(_pitch + motion.relative.y * tuning.look_sensitivity)


func look_at_yaw(value: float) -> void:
	_yaw = wrapf(value, -PI, PI)
	rotation = Vector3(0.0, _yaw, 0.0)


func look_pitch(value: float) -> void:
	if tuning == null:
		_pitch = clampf(value, -0.7, 0.6)
	else:
		# Positive pitch looks down; the tuning values use that convention.
		_pitch = clampf(value, -tuning.max_pitch, -tuning.min_pitch)
	if pitch_pivot != null:
		pitch_pivot.rotation = Vector3(-_pitch - _kick, 0.0, 0.0)


func add_pitch(delta: float) -> void:
	look_pitch(_pitch + delta)


func yaw() -> float:
	return _yaw


func pitch() -> float:
	return _pitch


func kick(amount: float) -> void:
	_kick = clampf(_kick + amount, 0.0, 0.09)
	look_pitch(_pitch)


func set_first_person(enabled: bool) -> void:
	first_person = enabled


func toggle_first_person() -> bool:
	first_person = not first_person
	return first_person


func update_camera(delta: float) -> void:
	if tuning == null or camera == null:
		return
	# Keyboard-only look, an alternative to pointer capture.
	var yaw_input := Input.get_axis("look_right", "look_left")
	var pitch_input := Input.get_axis("look_up", "look_down")
	if yaw_input != 0.0 or pitch_input != 0.0:
		look_at_yaw(_yaw + yaw_input * tuning.key_yaw_rate * delta)
		look_pitch(_pitch + pitch_input * tuning.key_pitch_rate * delta)
	aiming = Input.is_action_pressed("aim")
	var target_distance := 0.12 if first_person else (tuning.aim_distance if aiming else tuning.camera_distance)
	var follow := 14.0 if first_person else tuning.camera_follow
	_distance = lerpf(_distance, target_distance, clampf(follow * delta, 0.0, 1.0))
	var target_fov := tuning.aim_field_of_view if aiming else tuning.field_of_view
	_fov = lerpf(_fov, target_fov, clampf(8.0 * delta, 0.0, 1.0))
	camera.fov = _fov
	rotation.y = _yaw
	_kick = maxf(0.0, _kick - delta * 1.2)
	if pitch_pivot != null:
		pitch_pivot.rotation.x = -_pitch - _kick
	_update_camera_position()


## Boom length after collision, so walls pull the camera in.
func resolved_distance() -> float:
	if first_person or _distance <= 0.2 or pitch_pivot == null:
		return maxf(_distance, 0.05)
	var from := pitch_pivot.global_position
	var to := from + pitch_pivot.global_transform.basis.z * _distance
	var space := get_world_3d().direct_space_state if is_inside_tree() else null
	if space == null:
		return _distance
	var query := PhysicsRayQueryParameters3D.create(from, to, collision_mask)
	query.exclude = [_parent_rid()]
	var hit := space.intersect_ray(query)
	if hit.is_empty():
		return _distance
	var distance := from.distance_to(hit.get("position", to)) - 0.25
	return clampf(distance, 0.35, _distance)


func _update_camera_position() -> void:
	if camera == null or pitch_pivot == null:
		return
	var shoulder := 0.0 if first_person else (tuning.shoulder_offset if tuning != null else 0.6)
	camera.position = Vector3(shoulder, 0.0, resolved_distance())


func _parent_rid() -> RID:
	var node := get_parent()
	while node != null:
		if node is CollisionObject3D:
			return (node as CollisionObject3D).get_rid()
		node = node.get_parent()
	return RID()
