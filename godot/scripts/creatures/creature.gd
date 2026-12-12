class_name Creature
extends CharacterBody3D
## Shared creature body: health, senses, territory, navigation, attacks and death.
##
## Owns: state machine, movement, territory, attack selection and cooldowns,
## separation from packmates, death.
## Depends on: CreatureSpecies (data plus attack resources), Health,
## CreatureSenses, CreatureNavigation, PackFormation, and a model exposing
## animate(). No system outside needs to know its states — it exposes signals
## (alerted, struck, died) and take_damage().
## Failure cases: no species disables the body with an error; no target returns
## home; a missing navigation node falls back to direct steering; an unreachable
## destination is reported by CreatureNavigation and the creature stops pushing
## into geometry instead of grinding against it.
##
## Species scripts override presentation and pursuit decisions only
## (_update_idle, _update_pursuit, _animate, _on_state_entered). Attacks are
## resources named by the species, so a new move never becomes a new branch here.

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
## Set by the encounter: only the nearest pack members are allowed to bite, so a
## pack surrounds the target instead of all piling on at once.
var attacker_slot := true
## Stable pack identity, assigned once per spawn by the Encounter. Formation
## geometry comes from these two numbers and never from distance.
var formation_index := 0
var pack_size := 1
## Seconds spent in chase/circle/attack since combat began.
var combat_time := 0.0

var _state_time := 0.0
var _hunt_time := 0.0
var _flinch := 0.0
var _desired_dir := Vector3.ZERO
var _desired_speed := 0.0
var _death_time := 0.0
var _active_attack: CreatureAttack
var _attack_memory: Dictionary = {}
var _attack_cooldowns: Dictionary = {}
## Validated, typed copy of the species' moveset.
var _attacks: Array[CreatureAttack] = []
## Capsule used for arc/landing clearance checks, built once from the species.
var _probe_shape: CapsuleShape3D
var _probe_lift := 0.9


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
	_build_moveset()
	_probe_shape = CapsuleShape3D.new()
	_probe_shape.radius = maxf(species.body_radius * 0.75, 0.1)
	_probe_shape.height = 1.4
	_enter_state(State.IDLE)


func get_species_id() -> StringName:
	return species.id if species != null else &""


## The species lists attack resources; anything else in the array is a data
## mistake, reported once instead of failing at the moment of a bite.
func _build_moveset() -> void:
	_attacks.clear()
	for entry in species.attacks:
		var attack := entry as CreatureAttack
		if attack == null:
			push_error("CreatureSpecies %s has a non-attack entry in attacks" % species.id)
			continue
		_attacks.append(attack)
	if _attacks.is_empty():
		push_warning("CreatureSpecies %s has no attacks" % species.id)


func moveset() -> Array[CreatureAttack]:
	return _attacks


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
	# A creature walking home from outside its territory does not stop to growl:
	# it would only flip back to RETURN on the next tick.
	if state == State.IDLE or (state == State.RETURN and inside_territory()):
		_enter_state(State.ALERT)
		alerted.emit(self)


func enter_combat(node: Node3D) -> void:
	if state == State.DEAD:
		return
	combat_time = 0.0
	target = node
	# A creature outside its territory keeps walking home even if it was just
	# shot; it picks the fight up again once it is back inside the leash.
	if not inside_territory():
		if state != State.RETURN:
			_enter_state(State.RETURN)
		return
	_enter_state(State.CHASE)
	alerted.emit(self)


func _physics_process(delta: float) -> void:
	if species == null:
		return
	for key in _attack_cooldowns.keys():
		_attack_cooldowns[key] = maxf(0.0, float(_attack_cooldowns[key]) - delta)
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

## Where the creature idles. Default stands its ground.
func _update_idle(_delta: float) -> void:
	_desired_speed = 0.0


## How the creature closes on and circles its target.
func _update_pursuit(delta: float) -> void:
	if target == null:
		_enter_state(State.RETURN)
		return
	var distance := flat_distance_to(target)
	if distance > species.stand_off:
		_move_towards(target.global_position, species.move_speed, delta)
		_face_towards(target.global_position, delta)
	else:
		_face_towards(target.global_position, delta)
		try_attack()


func _animate(_delta: float) -> void:
	pass


func _on_state_entered(_new_state: State) -> void:
	pass


# --- Shared state updates ----------------------------------------------------

func _update_alert(delta: float) -> void:
	_desired_speed = 0.0
	# An alert that happens outside the territory still ends in a trip home.
	if not inside_territory():
		_enter_state(State.RETURN)
		return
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
	# Re-acquisition is only legal once the creature is back inside its
	# territory. Chasing from beyond the leash is what produced the old
	# return/chase loop.
	if not _home_within_reenter():
		return
	if target != null and _target_is_alive() and senses != null and senses.can_see(target):
		_enter_state(State.CHASE)


func _update_attack(delta: float) -> void:
	if _active_attack == null:
		_enter_state(State.CHASE)
		return
	_desired_speed = 0.0
	var finished := _active_attack.advance(self, _attack_memory, delta)
	if finished:
		_active_attack = null
		_attack_memory = {}
		_enter_state(State.CHASE)


func _tick_dead(delta: float) -> void:
	_death_time = minf(1.0, _death_time + delta * 1.4)
	if model_root != null:
		model_root.rotation.x = lerp_angle(0.0, -1.45, _death_time)
	_animate(delta)


# --- Attacks -----------------------------------------------------------------

## Picks the first ready attack in species order. Species compose their moveset
## as resources, so this never grows a per-species branch.
func try_attack() -> bool:
	if target == null or not _target_is_alive() or _active_attack != null:
		return false
	var distance := flat_distance_to(target)
	for attack in _attacks:
		if attack == null:
			continue
		if attack_cooldown(attack) > 0.0:
			continue
		if not attack.can_start(self, distance):
			continue
		return begin_attack(attack)
	return false


## Starts a specific attack; used by try_attack() and by scripted encounters.
func begin_attack(attack: CreatureAttack) -> bool:
	if state == State.DEAD or attack == null:
		return false
	_active_attack = attack
	_attack_memory = attack.begin(self)
	_attack_cooldowns[attack] = maxf(attack.interval, 0.0)
	_enter_state(State.ATTACK)
	return true


func attack_cooldown(attack: CreatureAttack) -> float:
	return float(_attack_cooldowns.get(attack, 0.0))


func active_attack() -> CreatureAttack:
	return _active_attack


func active_attack_kind() -> StringName:
	return _active_attack.id if _active_attack != null else &""


func attack_phase() -> float:
	return _active_attack.phase(_attack_memory) if _active_attack != null else 0.0


func has_clear_attack_line() -> bool:
	if target == null or senses == null:
		return true
	return senses.has_line_of_sight(target)


## True when the target is alive, inside `reach` and not behind cover.
func can_hit_target(reach: float) -> bool:
	if target == null or not _target_is_alive():
		return false
	if flat_distance_to(target) > reach:
		return false
	return has_clear_attack_line()


func strike(amount: float) -> void:
	if target == null:
		return
	if target.has_method("take_damage"):
		target.call("take_damage", amount, self)
		struck.emit(self, amount, target)


## Attacks call this while they play out; the shared motion still applies
## gravity and collision, it just stops pushing forward.
func hold_still() -> void:
	_desired_dir = Vector3.ZERO
	_desired_speed = 0.0


func face_target(delta: float, speed_multiplier := 1.0) -> void:
	if target == null:
		return
	_face_towards(target.global_position, delta, speed_multiplier)


func has_clear_leap_line(point: Vector3) -> bool:
	if senses == null:
		return true
	return senses.has_clear_line_for_leap(global_position, point)


## Collision-checked landing point: the last clear step towards `point`.
func arc_destination(point: Vector3) -> Vector3:
	var flat := Vector3(point.x, global_position.y, point.z)
	var offset := flat - global_position
	var distance := offset.length()
	if distance < 0.01:
		return global_position
	var steps := maxi(1, ceili(distance / 0.4))
	var last := global_position
	for i in range(1, steps + 1):
		var probe := global_position + offset * (float(i) / float(steps))
		if not is_point_clear(probe):
			return last
		last = probe
	return flat


## Scripted arc movement. Refuses any step that would put the body inside world
## geometry; the arc is fixed-step, so a shape query per step cannot tunnel.
func move_along_arc(next_position: Vector3) -> bool:
	if not is_point_clear(next_position):
		return false
	global_position = next_position
	return true


func settle_arc(ground_height: float) -> void:
	global_position.y = ground_height
	velocity.y = 0.0


## Whether a creature-shaped body fits at `point` without touching world geometry.
func is_point_clear(point: Vector3) -> bool:
	if not is_inside_tree() or _probe_shape == null:
		return true
	var space := get_world_3d().direct_space_state
	if space == null:
		return true
	var query := PhysicsShapeQueryParameters3D.new()
	query.shape = _probe_shape
	query.transform = Transform3D(Basis.IDENTITY, point + Vector3(0.0, _probe_lift, 0.0))
	query.collision_mask = collision_mask
	query.exclude = [get_rid()]
	return space.intersect_shape(query, 1).is_empty()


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
	var direction := _desired_dir
	if direction.length() > 0.01:
		var push := _separation_from_pack()
		if push != Vector3.ZERO:
			direction = (direction + push * species.separation_weight).normalized()
	var horizontal := direction * _desired_speed
	velocity.x = horizontal.x
	velocity.z = horizontal.z
	if is_on_floor():
		velocity.y = -0.1
	else:
		velocity.y -= gravity * delta
	move_and_slide()
	if model_root != null:
		model_root.rotation.y = 0.0


## Local avoidance: creatures are solid to each other only through this steering
## push (they still collide with world geometry via move_and_slide).
func _separation_from_pack() -> Vector3:
	if species.separation_radius <= 0.0 or not is_inside_tree():
		return Vector3.ZERO
	var others: Array[Vector3] = []
	for node in get_tree().get_nodes_in_group("creatures"):
		var other := node as Creature
		if other == null or other == self or not other.is_alive():
			continue
		if other.global_position.distance_squared_to(global_position) > 36.0:
			continue
		others.append(other.global_position)
	return PackFormation.separation_offset(global_position, others, species.separation_radius)


func _maybe_engage() -> void:
	if target != null and _target_is_alive() and senses != null and senses.can_see(target):
		_enter_state(State.CHASE)


# --- Territory ---------------------------------------------------------------

func inside_territory() -> bool:
	if species == null:
		return true
	return flat_distance_to_point(home) <= species.leash_radius


## Inside the re-entry band: the creature has come back far enough to be allowed
## to fight again. The gap between this and leash_radius is the hysteresis that
## stops the return/re-acquire loop.
func _home_within_reenter() -> bool:
	return flat_distance_to_point(home) <= species.leash_radius * clampf(species.leash_reenter_ratio, 0.1, 1.0)


func _update_leash() -> void:
	if state == State.DEAD or state == State.RETURN:
		return
	if not inside_territory():
		_enter_state(State.RETURN)


# --- State plumbing ----------------------------------------------------------

func _enter_state(new_state: State) -> void:
	if state == new_state and new_state != State.ATTACK:
		return
	if new_state != State.ATTACK and _active_attack != null:
		_active_attack.cancel(self, _attack_memory)
		_active_attack = null
		_attack_memory = {}
	state = new_state
	_state_time = 0.0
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
	_active_attack = null
	_attack_memory = {}
	_attack_cooldowns.clear()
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
