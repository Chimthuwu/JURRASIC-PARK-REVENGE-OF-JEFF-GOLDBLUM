class_name Velociraptor
extends Creature
## The pack hunter: approaches from the front early, then circles and flanks,
## bites with a short windup and leaps across the gap when the path is clear.
##
## Only the raptor-specific decisions live here; health, senses, territory,
## damage and death come from Creature.

@export var stance_index := 0
@export var frontal_approach_time := 8.0


func _update_idle(delta: float) -> void:
	# Idle raptors shift their weight and sweep their head; no wandering needed
	# in this encounter, which keeps the opening beat readable.
	_desired_speed = 0.0
	if target != null and senses != null and senses.can_see(target):
		_face_towards(target.global_position, delta, 4.0)


func _update_pursuit(delta: float) -> void:
	if target == null:
		_enter_state(State.RETURN)
		return
	# A cold trail in an empty stretch sends the hunter home instead of
	# letting it orbit a target it cannot find.
	if combat_time > 3.0 and not _has_clear_attack_line() and flat_distance_to(target) > species.sight_range:
		_enter_state(State.RETURN)
		return

	var distance := flat_distance_to(target)
	var attacking := attacker_slot
	var ring := species.stand_off if attacking else species.wait_ring + float(stance_index % 3) * 0.8
	var goal := _ring_point(ring, distance, attacking)
	var sees := _has_clear_attack_line()
	if not sees:
		goal = target.global_position

	_move_towards(goal, _pursuit_speed(ring, distance, attacking), delta)

	if attacking and sees and distance < 9.0:
		_face_towards(target.global_position, delta, 1.4)

	if not attacking:
		if distance < ring + 3.0 and state == State.CHASE:
			_enter_state(State.CIRCLE)
		return

	if not sees or distance > species.stand_off + 0.6:
		return

	if _bite_clock <= 0.0:
		_begin_bite()
	elif _leap_clock <= 0.0:
		_try_leap(distance)


func _pursuit_speed(ring: float, distance: float, attacking: bool) -> float:
	if not attacking:
		if distance > ring + 5.0:
			return species.move_speed
		return species.move_speed * species.circle_speed_multiplier
	return species.move_speed


## The point this raptor wants to occupy relative to its target: an attacker
## closes head-on, a waiting pack member takes a flanking slot.
func _ring_point(ring: float, distance: float, attacking: bool) -> Vector3:
	var target_position := target.global_position
	var dx := global_position.x - target_position.x
	var dz := global_position.z - target_position.z
	var angle := atan2(dx, dz)
	if distance > ring + 5.0:
		# Still far out: run at the target, not at a slot around it.
		return target_position

	var player_facing := _target_facing()
	var relative := wrapf(angle - player_facing, -PI, PI)
	# For the opening seconds of a hunt the pack stays in front of the player;
	# after that it is allowed to slip behind and flank.
	var early := combat_time < species.no_circle_time and not attacking
	if early and absf(relative) < PI * 0.6:
		var spread := deg_to_rad(species.front_spread_degrees)
		angle = player_facing + clampf(relative, -spread, spread)
	elif not attacking:
		angle += 0.7 if stance_index % 2 == 0 else -0.7

	return target_position + Vector3(sin(angle), 0.0, cos(angle)) * ring


func _target_facing() -> float:
	if target.has_method("get_aim_yaw"):
		return float(target.call("get_aim_yaw"))
	var forward := -target.global_transform.basis.z
	return atan2(forward.x, forward.z)





func _try_leap(distance: float) -> void:
	if distance < species.leap_min_range or distance > species.leap_max_range:
		return
	var destination := target.global_position
	if senses != null and not senses.has_clear_line_for_leap(global_position, destination):
		return
	_begin_leap(destination)


func _on_state_entered(_new_state: State) -> void:
	pass


func _animate(delta: float) -> void:
	if model_root == null:
		return
	var moving := _desired_speed > 0.1
	model_root.call("animate", delta, {
		"speed": _desired_speed,
		"attacking": _attack.get("kind", &"") == &"bite",
		"attack_time": float(_attack.get("time", 0.0)) / maxf(species.bite_windup * 2.0, 0.01),
		"leaping": _attack.get("kind", &"") == &"leap",
		"dead": state == State.DEAD,
		"death": _death_time,
		"moving": moving,
	})
