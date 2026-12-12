class_name Creature
extends CharacterBody3D
## Shared creature body: health, senses, territory, pursuit, attacks and death.
##
## Owns: state machine, movement, attack timing, hit points, death.
## Depends on: CreatureSpecies data, Health, CreatureSenses, CreatureNavigation,
## and a model exposing animate(). No system outside needs to know its states —
## it exposes signals (alerted, struck, died) and take_damage().
## Failure cases: no species aborts setup with an error; no target returns home;
## a missing navigation node falls back to direct steering.
##
## Species-specific behaviour overrides _update_pursuit(), _update_idle(),
## _animate() and _on_state_entered(); everything else is shared.

enum State { IDLE, ALERT, CHASE, CIRCLE, ATTACK, RETURN, DEAD }

signal died(creature: Creature)
signal alerted(creature: Creature)
signal struck(creature: Creature, amount: float, target: Node3D)

@export var species: CreatureSpecies
@export var spawn_home := Vector3.ZERO
@export var gravity := 22.0

# Node contract for every creature scene: these children may be absent, in
# which case the shared systems degrade (no nav grid, direct sight lines).
@onready var model_root: Node3D = get_node_or_null("Model")
@onready var senses: CreatureSenses = get_node_or_null("Senses") as CreatureSenses
@onready var navigation: CreatureNavigation = get_node_or_null("Navigation") as CreatureNavigation
@onready var health: Health = get_node_or_null("Health") as Health

var state: State = State.IDLE
var target: Node3D
var home := Vector3.ZERO
var facing := 0.0
## Set by the encounter: only the nearest pack members are allowed to bite,
## so a pack circles instead of all piling on at once.
var attacker_slot := true
## Seconds spent in chase/circle/attack since combat began.
var combat_time := 0.0

var _state_time := 0.0
var _hunt_time := 0.0
var _bite_clock := 0.0
var _leap_clock := 0.0
var _flinch := 0.0
var _desired_dir := Vector3.ZERO
var _desired_speed := 0.0
var _attack: Dictionary = {}
var _death_time := 0.0


func _ready() -> void:
	add_to_group("creatures")
	if species == null:
		push_error("Creature %s has no CreatureSpecies" % name)
		set_physics_process(false)
		return
	home = spawn_home if spawn_home != Vector3.ZERO else global_position
	if health != null:
		health.max_health = species.max_health
		health.reset()
		health.died.connect(_on_health_died)
	if senses != null:
		senses.species = species
	_enter_state(State.IDLE)


func get_species_id() -> StringName:
	return species.id if species != null else &""


func is_alive() -> bool:
	return state != State.DEAD


func remaining_health() -> float:
	return health.current if health != null else 0.0


## Interface used by weapons: anything hittable takes damage this way.
func take_damage(amount: float, source: Node = null) -> void:
	if state == State.DEAD or species == null:
		return
	_flinch = species.flinch_duration
	var applied := health.take_damage(amount) if health != null else 0.0
	if applied <= 0.0:
		return
	if source is Node3D:
		target = source
		if state in [State.IDLE, State.RETURN, State.ALERT]:
			enter_combat(source)
	alert_self()


## Called by the level when a loud noise happens nearby.
func hear_noise(origin: Vector3, listener: Node3D = null) -> void:
	if state == State.DEAD or senses == null:
		return
	if not senses.in_hearing_range(origin):
		return
	if listener != null:
		target = listener
	alert_self()


func alert_self() -> void:
	if state in [State.IDLE, State.RETURN]:
		_enter_state(State.ALERT)
		alerted.emit(self)


func enter_combat(node: Node3D) -> void:
	if state == State.DEAD:
		return
	if state in [State.IDLE, State.RETURN]:
		combat_time = 0.0
	target = node
	_enter_state(State.CHASE)
	alerted.emit(self)


func _physics_process(delta: float) -> void:
	if species == null:
		return
	_bite_clock = maxf(0.0, _bite_clock - delta)
	_leap_clock = maxf(0.0, _leap_clock - delta)
	_flinch = maxf(0.0, _flinch - delta)
	_state_time += delta

	if state == State.DEAD:
		_tick_dead(delta)
		return

	if target != null and not _target_is_alive():
		target = null
		if state != State.RETURN:
			_enter_state(State.RETURN)

	if state in [State.CHASE, State.CIRCLE, State.ATTACK]:
		combat_time += delta
	elif state == State.RETURN:
		combat_time = 0.0

	_update_leash()
	_desired_dir = Vector3.ZERO
	_desired_speed = 0.0

	match state:
		State.IDLE:
			_update_idle(delta)
			_maybe_engage()
		State.ALERT:
			_update_alert(delta)
		State.CHASE, State.CIRCLE:
			_update_pursuit(delta)
		State.ATTACK:
			_update_attack(delta)
		State.RETURN:
			_update_return(delta)

	_apply_motion(delta)
	_animate(delta)


# --- State hooks (override in species scripts) -------------------------------

## Where the creature idles. Default wanders slightly around its den.
func _update_idle(_delta: float) -> void:
	_desired_speed = 0.0


## How the creature closes on and circles its target.
func _update_pursuit(delta: float) -> void:
	if target == null:
		_enter_state(State.RETURN)
		return
	var distance := flat_distance_to(target)
	var stand_off := species.stand_off
	if distance > stand_off:
		_move_towards(target.global_position, species.move_speed, delta)
		_face_towards(target.global_position, delta)
	else:
		_face_towards(target.global_position, delta)
		if _bite_clock <= 0.0 and _has_clear_attack_line():
			_begin_bite()


func _animate(_delta: float) -> void:
	pass


func _on_state_entered(_new_state: State) -> void:
	pass


# --- Shared state updates ----------------------------------------------------

func _update_alert(delta: float) -> void:
	_desired_speed = 0.0
	if target != null:
		_face_towards(target.global_position, delta, 7.0)
	if _state_time >= species.alert_duration:
		_enter_state(State.CHASE)


func _update_return(delta: float) -> void:
	if flat_distance_to_point(home) <= 0.5:
		_enter_state(State.IDLE)
		_desired_speed = 0.0
		return
	_move_towards(home, species.move_speed * 0.7, delta)
	if target != null and _has_clear_attack_line() and flat_distance_to(target) < species.sight_range:
		_enter_state(State.CHASE)


func _update_attack(delta: float) -> void:
	if _attack.is_empty():
		_enter_state(State.CHASE)
		return
	var elapsed: float = _attack.get("time", 0.0) + delta
	_attack["time"] = elapsed
	_desired_speed = 0.0

	if target != null:
		_face_towards(target.global_position, delta, 8.0)

	if _attack.get("kind", &"") == &"leap":
		var duration: float = species.leap_duration
		var t: float = minf(1.0, elapsed / maxf(duration, 0.01))
		var from: Vector3 = _attack.get("from", global_position)
		var to: Vector3 = _attack.get("to", global_position)
		global_position = from.lerp(to, t) + Vector3(0.0, sin(t * PI) * 1.1, 0.0)
		if t >= 1.0:
			global_position.y = from.y
			if _can_bite_target():
				_strike(species.leap_damage)
			_bite_clock = maxf(_bite_clock, 0.7)
			_enter_state(State.CHASE)
		return

	if not _attack.get("landed", false) and elapsed >= species.bite_windup:
		_attack["landed"] = true
		if _can_bite_target():
			_strike(species.bite_damage)
	if elapsed >= species.bite_windup * 2.0:
		_enter_state(State.CHASE)


func _tick_dead(delta: float) -> void:
	_death_time = minf(1.0, _death_time + delta * 1.4)
	if model_root != null:
		model_root.rotation.x = lerp_angle(0.0, -1.45, _death_time)
	_animate(delta)


func _death_state() -> float:
	return _death_time


# --- Attacks -----------------------------------------------------------------

func _begin_bite() -> void:
	_attack = {"kind": &"bite", "time": 0.0, "landed": false}
	_bite_clock = species.bite_interval
	_enter_state(State.ATTACK)


func _begin_leap(destination: Vector3) -> void:
	_attack = {
		"kind": &"leap",
		"time": 0.0,
		"landed": false,
		"from": global_position,
		"to": Vector3(destination.x, global_position.y, destination.z),
	}
	_leap_clock = species.leap_interval
	_enter_state(State.ATTACK)


func _strike(amount: float) -> void:
	if target == null:
		return
	if target.has_method("take_damage"):
		target.call("take_damage", amount, self)
		struck.emit(self, amount, target)


func _can_bite_target() -> bool:
	if target == null or not _target_is_alive():
		return false
	if flat_distance_to(target) > species.bite_reach:
		return false
	return _has_clear_attack_line()


func _has_clear_attack_line() -> bool:
	if target == null or senses == null:
		return true
	return senses.has_line_of_sight(target)


# --- Movement ----------------------------------------------------------------

func _move_towards(point: Vector3, speed: float, _delta: float) -> void:
	var direction := Vector3.ZERO
	if navigation != null:
		navigation.set_goal(point)
		direction = navigation.next_step(global_position, _delta)
	else:
		direction = Vector3(point.x - global_position.x, 0.0, point.z - global_position.z)
		if direction.length() > 0.01:
			direction = direction.normalized()
	_desired_dir = direction
	_desired_speed = speed * (species.flinch_speed_multiplier if _flinch > 0.0 else 1.0)
	if direction.length() > 0.01:
		_turn_towards(atan2(-direction.x, -direction.z), _delta)


func _face_towards(point: Vector3, delta: float, speed_multiplier := 1.0) -> void:
	var to_point := Vector3(point.x - global_position.x, 0.0, point.z - global_position.z)
	if to_point.length() < 0.05:
		return
	_turn_towards(atan2(-to_point.x, -to_point.z), delta, speed_multiplier)


func _turn_towards(desired_yaw: float, delta: float, speed_multiplier := 1.0) -> void:
	var difference := wrapf(desired_yaw - facing, -PI, PI)
	var max_step := species.turn_speed * speed_multiplier * delta
	facing += clampf(difference, -max_step, max_step)
	rotation.y = facing


func _apply_motion(delta: float) -> void:
	var horizontal := _desired_dir * _desired_speed
	velocity.x = horizontal.x
	velocity.z = horizontal.z
	if is_on_floor():
		velocity.y = -0.1
	else:
		velocity.y -= gravity * delta
	move_and_slide()
	if model_root != null:
		model_root.rotation.y = 0.0


func _maybe_engage() -> void:
	if target != null and _target_is_alive() and senses != null and senses.can_see(target):
		_enter_state(State.CHASE)


func _update_leash() -> void:
	if state == State.DEAD or state == State.RETURN:
		return
	if flat_distance_to_point(home) > species.leash_radius:
		_enter_state(State.RETURN)


func _enter_state(new_state: State) -> void:
	if state == new_state and new_state != State.ATTACK:
		return
	state = new_state
	_state_time = 0.0
	if new_state != State.ATTACK:
		_attack.clear()
	if new_state == State.CHASE:
		_hunt_time = 0.0
	_on_state_entered(new_state)


func _target_is_alive() -> bool:
	if target == null or not is_instance_valid(target):
		return false
	if target.has_method("is_alive"):
		return bool(target.call("is_alive"))
	var hp := target.get_node_or_null("Health")
	if hp is Health:
		return not (hp as Health).is_dead
	return true


func _on_health_died() -> void:
	if state == State.DEAD:
		return
	state = State.DEAD
	target = null
	_attack.clear()
	_desired_speed = 0.0
	velocity = Vector3.ZERO
	_death_time = 0.0
	collision_layer = 0
	set_physics_process(true)
	died.emit(self)


func flat_distance_to(node: Node3D) -> float:
	return flat_distance_to_point(node.global_position)


func flat_distance_to_point(point: Vector3) -> float:
	var flat := Vector2(point.x - global_position.x, point.z - global_position.z)
	return flat.length()
