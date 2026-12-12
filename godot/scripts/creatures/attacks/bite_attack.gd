class_name BiteAttack
extends CreatureAttack
## Close-range bite: turn to the target, wind up, strike once, recover.
## The creature holds its ground, which is what makes a pack read as surrounding
## the player rather than sweeping through them.

@export var strike_at := 0.32
@export var recover := 0.34


func can_start(creature: Creature, distance: float) -> bool:
	if not super.can_start(creature, distance):
		return false
	# Biting through a wall is not a bite.
	return creature.has_clear_attack_line()


func begin(_creature: Creature) -> Dictionary:
	return {"time": 0.0, "struck": false}


func advance(creature: Creature, memory: Dictionary, delta: float) -> bool:
	var time := float(memory.get("time", 0.0)) + delta
	memory["time"] = time
	creature.hold_still()
	creature.face_target(delta, 8.0)
	if not bool(memory.get("struck", false)) and time >= strike_at:
		memory["struck"] = true
		if creature.can_hit_target(max_range):
			creature.strike(damage)
	return time >= strike_at + recover


func phase(memory: Dictionary) -> float:
	return clampf(float(memory.get("time", 0.0)) / maxf(strike_at + recover, 0.01), 0.0, 1.0)
