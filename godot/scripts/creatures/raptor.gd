class_name Velociraptor
extends Creature
## The pack hunter: approaches from the front early, then circles and flanks,
## and lets its attack resources (bite, leap) do the fighting.
##
## Only raptor-specific decisions live here; health, senses, territory, damage,
## attacks and death come from Creature.

@export var stance_index := 0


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
	if combat_time > 3.0 and not has_clear_attack_line() and flat_distance_to(target) > species.sight_range:
		_enter_state(State.RETURN)
		return

	var distance := flat_distance_to(target)
	var attacking := attacker_slot
	var ring := species.stand_off if attacking else species.wait_ring
	var goal := _ring_point(ring, distance, attacking)
	var sees := has_clear_attack_line()
	if not sees:
		goal = target.global_position

	_move_towards(goal, _pursuit_speed(ring, distance, attacking), delta)

	if attacking and sees and distance < 9.0:
		_face_towards(target.global_position, delta, 1.4)

	if not attacking:
		if distance < ring + 3.0 and state == State.CHASE:
			_enter_state(State.CIRCLE)
		return

	# The attack resources decide what is legal: bite needs contact, leap needs
	# a clear gap. Nothing about either lives in this file.
	if sees and distance <= species.stand_off + 0.6:
		try_attack()


func _pursuit_speed(ring: float, distance: float, attacking: bool) -> float:
	if not attacking:
		if distance > ring + 5.0:
			return species.move_speed
		return species.move_speed * species.circle_speed_multiplier
	return species.move_speed


## The point this raptor wants to occupy relative to its target. Every pack
## member has its own angular slot from its spawn order, so waiting raptors hold
## distinct positions instead of converging on one ring point.
func _ring_point(ring: float, distance: float, attacking: bool) -> Vector3:
	var target_position := target.global_position
	if distance > ring + 5.0:
		# Still far out: run at the target, not at a slot around it.
		return target_position
	var player_facing := _target_facing()
	# For the opening seconds of a hunt the pack stays in front of the player;
	# the slots are squeezed towards the facing but never collapse together.
	var fan := 1.0
	if combat_time < species.no_circle_time:
		fan = 0.35
	var slot := PackFormation.slot_angle(formation_index + stance_index, pack_size)
	var angle := player_facing + slot * fan
	return target_position + Vector3(sin(angle), 0.0, cos(angle)) * ring


func _target_facing() -> float:
	if target.has_method("get_aim_yaw"):
		return float(target.call("get_aim_yaw"))
	var forward := -target.global_transform.basis.z
	return atan2(forward.x, forward.z)


func _animate(delta: float) -> void:
	if model_root == null:
		return
	var kind := active_attack_kind()
	model_root.call("animate", delta, {
		"speed": _desired_speed,
		"attacking": kind == &"bite",
		"attack_time": attack_phase(),
		"leaping": kind == &"leap",
		"dead": state == State.DEAD,
		"death": _death_time,
		"moving": _desired_speed > 0.1,
	})
