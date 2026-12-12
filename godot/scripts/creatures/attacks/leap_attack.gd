class_name LeapAttack
extends CreatureAttack
## Gap-closing leap: the creature arcs to a collision-checked landing point,
## strikes once if the target is within landing reach, then settles back onto the
## ground height it launched from.
##
## The arc is scripted, so it is the one place where a creature moves without
## pathfinding; every step is validated against world geometry and a blocked arc
## lands where it stopped rather than passing through a wall.

@export var duration := 0.55
@export var arc_height := 1.1
## Reach used for the landing strike; usually shorter than a standing bite.
@export var landing_reach := 2.4


func can_start(creature: Creature, distance: float) -> bool:
	if not super.can_start(creature, distance):
		return false
	return creature.has_clear_leap_line(creature.target.global_position)


func begin(creature: Creature) -> Dictionary:
	return {
		"time": 0.0,
		"from": creature.global_position,
		"to": creature.arc_destination(creature.target.global_position),
		"struck": false,
		"blocked": false,
	}


func advance(creature: Creature, memory: Dictionary, delta: float) -> bool:
	var time := float(memory.get("time", 0.0)) + delta
	memory["time"] = time
	creature.hold_still()
	var from: Vector3 = memory.get("from", creature.global_position)
	var to: Vector3 = memory.get("to", creature.global_position)
	var t := clampf(time / maxf(duration, 0.01), 0.0, 1.0)
	var next := from.lerp(to, t) + Vector3.UP * sin(t * PI) * arc_height
	if not creature.move_along_arc(next):
		# Stop at the barrier and land from where the body actually is.
		memory["blocked"] = true
		_land(creature, memory, from.y)
		return true
	if t >= 1.0:
		_land(creature, memory, from.y)
		return true
	return false


func cancel(creature: Creature, memory: Dictionary) -> void:
	creature.settle_arc(_launch_height(memory))


func phase(memory: Dictionary) -> float:
	return clampf(float(memory.get("time", 0.0)) / maxf(duration, 0.01), 0.0, 1.0)


func _land(creature: Creature, memory: Dictionary, ground_height: float) -> void:
	creature.settle_arc(ground_height)
	if bool(memory.get("struck", false)):
		return
	memory["struck"] = true
	if creature.can_hit_target(landing_reach):
		creature.strike(damage)


func _launch_height(memory: Dictionary) -> float:
	var from: Variant = memory.get("from")
	return (from as Vector3).y if from is Vector3 else 0.0
