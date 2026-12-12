class_name Player
extends CharacterBody3D
## Jeff: movement, jumping, view modes, weapons and interaction.
##
## Owns: locomotion, jump state, health, view mode, the interaction prompt.
## Depends on: GameplayTuning, Health, PlayerCamera, WeaponHost, JeffModel.
## Failure cases: input is ignored while dead; interaction does nothing when no
## pickup is in reach; every signal is safe to emit when nothing is listening.

signal health_changed(current: float, maximum: float)
signal damaged(amount: float)
signal died
signal prompt_changed(text: String)
signal view_changed(first_person: bool)
signal pointer_released
signal made_noise(origin: Vector3)
signal ammo_changed(weapon_id: StringName, magazine: int, reserve: int)
signal weapon_changed(data: WeaponData, magazine: int, reserve: int)

@export var tuning: GameplayTuning

# Node contract for player.tscn. Fixed child names keep the scene and script in
# step without relying on serialized node references.
@onready var health: Health = $Health
@onready var camera_rig: PlayerCamera = $Head/CameraRig
@onready var head: Node3D = $Head
@onready var model: JeffModel = $Model
@onready var weapon_host: WeaponHost = $Head/CameraRig/Pitch/Camera/WeaponHost

var is_dead := false

var _coyote := 0.0
var _jump_buffer := 0.0
var _jump_held := false
var _prompt := ""


func _ready() -> void:
	add_to_group("player")
	if tuning == null:
		push_error("Player has no GameplayTuning resource")
		return
	if health != null:
		health.max_health = tuning.player_max_health
		health.reset()
		health.damaged.connect(_on_health_damaged)
		health.died.connect(_on_health_died)
		health_changed.emit(health.current, health.max_health)
	if camera_rig != null:
		camera_rig.setup(tuning, tuning.start_yaw_degrees)
	if weapon_host != null:
		weapon_host.ammo_changed.connect(_on_ammo_changed)
		weapon_host.weapon_changed.connect(_on_weapon_changed)
		weapon_host.recoil.connect(_on_recoil)
	global_position = tuning.start_position
	rotation.y = deg_to_rad(tuning.start_yaw_degrees)


func _physics_process(delta: float) -> void:
	if tuning == null:
		return
	if is_dead:
		velocity.y -= tuning.gravity * delta
		velocity.x = 0.0
		velocity.z = 0.0
		move_and_slide()
		camera_rig.update_camera(delta)
		return

	_update_head()
	_update_movement(delta)
	_update_weapons(delta)
	_update_interaction()
	_update_model(delta)
	camera_rig.update_camera(delta)


func _unhandled_input(event: InputEvent) -> void:
	# Releasing the pointer works even while dead: the death card asks for Enter,
	# not for the player to stay trapped in the mouse grab.
	if _is_pointer_release(event):
		release_pointer()
		return
	if is_dead:
		return
	if event is InputEventMouseButton and (event as InputEventMouseButton).pressed:
		if Input.mouse_mode != Input.MOUSE_MODE_CAPTURED:
			Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	if event.is_action_pressed("toggle_view"):
		set_first_person(not camera_rig.first_person)
		get_viewport().set_input_as_handled()
	elif event.is_action_pressed("reload"):
		weapon_host.reload()
	elif event.is_action_pressed("weapon_rifle"):
		weapon_host.switch_by_id(&"rifle")
	elif event.is_action_pressed("weapon_shotgun"):
		weapon_host.switch_by_id(&"shotgun")
	elif event.is_action_pressed("interact"):
		try_interact()


# --- Movement ----------------------------------------------------------------

func _update_head() -> void:
	if head != null:
		head.global_position = global_position + Vector3(0.0, tuning.eye_height, 0.0)


func _update_movement(delta: float) -> void:
	var input := Input.get_vector("move_left", "move_right", "move_forward", "move_back")
	var basis := camera_rig.global_transform.basis
	var forward := -basis.z
	forward.y = 0.0
	var right := basis.x
	right.y = 0.0
	forward = forward.normalized()
	right = right.normalized()
	var direction := right * input.x + forward * -input.y
	if direction.length() > 1.0:
		direction = direction.normalized()

	var sprinting := Input.is_action_pressed("sprint") and direction.length() > 0.1
	var target_speed := tuning.sprint_speed if sprinting else tuning.walk_speed
	var target := direction * target_speed
	var accel := tuning.ground_acceleration * delta
	velocity.x = move_toward(velocity.x, target.x, accel)
	velocity.z = move_toward(velocity.z, target.z, accel)

	if is_on_floor():
		_coyote = tuning.coyote_time
	else:
		_coyote = maxf(0.0, _coyote - delta)

	# Edge-track the jump action ourselves rather than relying on
	# is_action_just_pressed: a buffered press and an injected action state
	# both have to reach the same jump path.
	var jump_pressed := Input.is_action_pressed("jump")
	if jump_pressed and not _jump_held:
		_jump_buffer = tuning.jump_buffer
	else:
		_jump_buffer = maxf(0.0, _jump_buffer - delta)
	_jump_held = jump_pressed

	if _jump_buffer > 0.0 and _coyote > 0.0:
		velocity.y = tuning.jump_velocity
		_jump_buffer = 0.0
		_coyote = 0.0

	velocity.y -= tuning.gravity * delta
	move_and_slide()

	if direction.length() > 0.15:
		var target_yaw := atan2(-direction.x, -direction.z)
		rotation.y = lerp_angle(rotation.y, target_yaw, clampf(delta * 12.0, 0.0, 1.0))


func _update_weapons(delta: float) -> void:
	if weapon_host == null:
		return
	weapon_host.tick(delta)
	if Input.is_action_pressed("fire"):
		weapon_host.try_fire()


func _update_model(delta: float) -> void:
	if model == null:
		return
	var speed := Vector2(velocity.x, velocity.z).length()
	model.animate(delta, clampf(speed / tuning.sprint_speed, 0.0, 1.0), camera_rig.aiming, camera_rig.first_person)


func _update_interaction() -> void:
	var pickup := _nearest_pickup()
	if pickup != null and pickup.can_take(self):
		set_prompt("E   Pick up %s" % pickup.data.display_name)
	else:
		set_prompt("")


func _nearest_pickup() -> Pickup:
	if tuning == null:
		return null
	var best: Pickup = null
	var best_distance := tuning.pickup_reach
	for node in get_tree().get_nodes_in_group("pickups"):
		var pickup := node as Pickup
		if pickup == null or not pickup.can_take(self):
			continue
		var distance := global_position.distance_to(pickup.global_position)
		if distance <= best_distance:
			best = pickup
			best_distance = distance
	return best


func try_interact() -> bool:
	var pickup := _nearest_pickup()
	if pickup == null:
		return false
	return pickup.take(self)


func set_prompt(text: String) -> void:
	_emit_prompt(text)


func _emit_prompt(text: String) -> void:
	if text == _prompt:
		return
	_prompt = text
	prompt_changed.emit(text)


# --- View --------------------------------------------------------------------

func set_first_person(enabled: bool) -> void:
	if camera_rig == null:
		return
	camera_rig.set_first_person(enabled)
	if model != null:
		model.visible = not enabled
	if weapon_host != null:
		weapon_host.visible = enabled
	view_changed.emit(enabled)


func is_first_person() -> bool:
	return camera_rig != null and camera_rig.first_person


# --- Pointer ----------------------------------------------------------------

## Escape releases the cursor so the player can leave the window; a click
## captures it again (see _unhandled_input).
func release_pointer() -> void:
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	pointer_released.emit()


func _is_pointer_release(event: InputEvent) -> bool:
	if event.is_action_pressed("ui_cancel"):
		return true
	# Injected/scripted events may not be in the action map yet.
	var key := event as InputEventKey
	return key != null and key.pressed and key.keycode == KEY_ESCAPE


# --- Health ------------------------------------------------------------------

func take_damage(amount: float, _source: Node = null) -> float:
	if is_dead or health == null:
		return 0.0
	var applied := health.take_damage(amount)
	if applied > 0.0:
		damaged.emit(applied)
	return applied


func heal(amount: float) -> float:
	return health.heal(amount) if health != null else 0.0


func is_alive() -> bool:
	return not is_dead


func current_health() -> float:
	return health.current if health != null else 0.0


func max_health() -> float:
	return health.max_health if health != null else 0.0


func _on_health_damaged(_amount: float, remaining: float) -> void:
	health_changed.emit(remaining, health.max_health)


func _on_health_died() -> void:
	is_dead = true
	velocity = Vector3.ZERO
	died.emit()


func _on_ammo_changed(weapon_id: StringName, magazine: int, reserve: int) -> void:
	ammo_changed.emit(weapon_id, magazine, reserve)


func _on_weapon_changed(data: WeaponData, magazine: int, reserve: int) -> void:
	weapon_changed.emit(data, magazine, reserve)


func _on_recoil(amount: float) -> void:
	if camera_rig != null:
		camera_rig.kick(amount * 4.0)


# --- Encounter support -------------------------------------------------------

func reset_for_encounter(position: Vector3, yaw_degrees: float) -> void:
	is_dead = false
	_jump_held = false
	_jump_buffer = 0.0
	_coyote = 0.0
	global_position = position
	rotation.y = deg_to_rad(yaw_degrees)
	velocity = Vector3.ZERO
	_prompt = ""
	if health != null:
		health.reset()
		health_changed.emit(health.current, health.max_health)
	if weapon_host != null:
		weapon_host.reset_weapons()
	_update_head()
	if camera_rig != null:
		camera_rig.setup(tuning, yaw_degrees)
	set_first_person(false)
	prompt_changed.emit("")


func get_aim_yaw() -> float:
	return camera_rig.yaw() if camera_rig != null else rotation.y
