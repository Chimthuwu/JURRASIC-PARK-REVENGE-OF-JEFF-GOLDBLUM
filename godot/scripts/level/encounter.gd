class_name Encounter
extends Node3D
## The restartable jungle encounter. This is a level director, not a game
## controller: it spawns the cast, hands the player to the HUD, forwards noise
## to creatures, and owns the win/lose/restart cycle. Movement, combat and
## presentation stay in their own systems.
##
## Owns: encounter phase, spawn roster, respawn timer, objective text.
## Depends on: Player, Hud, JungleLevel, creature scenes and GameplayTuning.
## Failure cases: a missing raptor scene logs an error and still lets the player
## walk the level; restarting always rebuilds the roster from scratch.

## Read-only methods a live session may call for inspection.
const GDA_CALLABLE := ["snapshot"]

enum Phase { RUNNING, CLEARED, RESPAWNING }

signal phase_changed(phase: Phase)
signal objective_changed(text: String)

@export var tuning: GameplayTuning
@export var raptor_scene: PackedScene
@export var attacker_count := 1
@export var grace_seconds := 4.0

@onready var player: Player = $Player
@onready var hud: Hud = $Hud
@onready var jungle: JungleLevel = $Jungle
@onready var creatures: Node3D = $Creatures

var phase: Phase = Phase.RUNNING

var _roster: Array[Creature] = []
var _grace := 0.0
var _respawn_timer := 0.0


func _ready() -> void:
	if tuning == null:
		push_error("Encounter has no GameplayTuning resource")
		return
	if raptor_scene == null:
		push_error("Encounter has no raptor scene")
	player.died.connect(_on_player_died)
	if player.weapon_host != null:
		player.weapon_host.fired.connect(_on_gunshot)
	hud.bind(player)
	start_encounter()


func _physics_process(delta: float) -> void:
	if phase == Phase.RESPAWNING:
		_respawn_timer -= delta
		if _respawn_timer <= 0.0:
			start_encounter()
		return
	if phase != Phase.RUNNING:
		return

	if _grace > 0.0:
		_grace = maxf(0.0, _grace - delta)
		if _grace == 0.0:
			_begin_hunt()
	_assign_attackers()


func _unhandled_input(event: InputEvent) -> void:
	if phase == Phase.CLEARED and event.is_action_pressed("restart_encounter"):
		start_encounter()
		get_viewport().set_input_as_handled()


# --- Lifecycle ---------------------------------------------------------------

func start_encounter() -> void:
	for creature in _roster:
		if is_instance_valid(creature):
			# Detach before queueing so the replacement spawn keeps its scene name.
			if creature.get_parent() != null:
				creature.get_parent().remove_child(creature)
			creature.queue_free()
	_roster.clear()
	for node in get_tree().get_nodes_in_group("pickups"):
		var pickup := node as Pickup
		if pickup != null:
			pickup.reset()

	player.reset_for_encounter(tuning.start_position, tuning.start_yaw_degrees)
	_spawn_roster()
	hud.hide_card()
	_grace = grace_seconds
	phase = Phase.RUNNING
	phase_changed.emit(phase)
	_refresh_objective()


func restart() -> void:
	start_encounter()


func remaining_creatures() -> int:
	var count := 0
	for creature in _roster:
		if is_instance_valid(creature) and creature.is_alive():
			count += 1
	return count


func roster() -> Array[Creature]:
	return _roster


# --- Spawning ----------------------------------------------------------------

func _spawn_roster() -> void:
	if raptor_scene == null:
		return
	for index in range(maxi(1, tuning.raptor_count)):
		var raptor := raptor_scene.instantiate() as Creature
		if raptor == null:
			push_error("raptor_scene root is not a Creature")
			return
		var offset := Vector3(float(index) * 1.6 - float(tuning.raptor_count - 1) * 0.8, 0.0, 0.0)
		raptor.spawn_home = tuning.raptor_spawn + offset
		creatures.add_child(raptor)
		raptor.global_position = raptor.spawn_home
		raptor.rotation.y = 0.0
		if raptor.navigation != null:
			raptor.navigation.set_grid(jungle.get_grid())
		raptor.died.connect(_on_creature_died)
		raptor.alerted.connect(_on_creature_alerted)
		_roster.append(raptor)


func _begin_hunt() -> void:
	# The raptor has already been tracking; after the grace period it commits.
	for creature in _roster:
		if is_instance_valid(creature) and creature.is_alive() and creature.state in [Creature.State.IDLE, Creature.State.RETURN]:
			creature.enter_combat(player)


func _assign_attackers() -> void:
	var alive: Array[Creature] = []
	for creature in _roster:
		if is_instance_valid(creature) and creature.is_alive():
			alive.append(creature)
	alive.sort_custom(func(a: Creature, b: Creature) -> bool:
		return a.global_position.distance_squared_to(player.global_position) < b.global_position.distance_squared_to(player.global_position)
	)
	for i in range(alive.size()):
		alive[i].attacker_slot = i < attacker_count


# --- Signals -----------------------------------------------------------------

func _on_gunshot(_data: WeaponData, origin: Vector3, _direction: Vector3) -> void:
	# Gunfire carries through the foliage; this is how a hidden hunter joins in.
	for creature in _roster:
		if is_instance_valid(creature) and creature.is_alive():
			creature.hear_noise(origin, player)


func _on_creature_alerted(_creature: Creature) -> void:
	hud.say("...clever girl.", 2.5)


func _on_creature_died(creature: Creature) -> void:
	_roster.erase(creature)
	if remaining_creatures() == 0:
		_complete()


func _on_player_died() -> void:
	if phase != Phase.RUNNING:
		return
	phase = Phase.RESPAWNING
	_respawn_timer = tuning.respawn_delay
	phase_changed.emit(phase)
	hud.show_card("YOU'RE DEAD", "The raptor gets a turn.\nThat's the park business.", "Respawning...")
	hud.say("Life, uh, finds a way.", tuning.respawn_delay)


func _complete() -> void:
	if phase == Phase.CLEARED:
		return
	phase = Phase.CLEARED
	phase_changed.emit(phase)
	_refresh_objective()
	hud.show_card("THE CLEARING IS YOURS", "One raptor down.\nThe rest of Isla Sauna is still out there.", "Press Enter to run it again")
	hud.say("That's a big pile of... nope.", 4.0)


func _refresh_objective() -> void:
	if phase == Phase.CLEARED:
		_set_objective("Clearing secured — 0 raptors")
		return
	var remaining := remaining_creatures()
	var plural := "s" if remaining != 1 else ""
	_set_objective("Clear the jungle — %d raptor%s" % [remaining, plural])


func _set_objective(text: String) -> void:
	objective_changed.emit(text)
	hud.set_objective(text)


## Snapshot for the test harness and for debugging from a live session.
func snapshot() -> Dictionary:
	return {
		"phase": phase,
		"remaining": remaining_creatures(),
		"player_health": player.current_health(),
		"player_alive": player.is_alive(),
		"first_person": player.is_first_person(),
		"objective": _objective_text(),
	}


func _objective_text() -> String:
	if phase == Phase.CLEARED:
		return "Clearing secured — 0 raptors"
	var remaining := remaining_creatures()
	return "Clear the jungle — %d raptor%s" % [remaining, "" if remaining == 1 else "s"]
