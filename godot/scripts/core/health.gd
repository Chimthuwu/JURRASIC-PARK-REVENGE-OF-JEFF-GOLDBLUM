class_name Health
extends Node
## Hit points for anything that can be hurt.
##
## Owns: current and maximum hit points, dead flag.
## Depends on: nothing but its owner setting max_health before _ready.
## Failure cases: damage while dead is ignored; healing a dead body is refused.
## Notifies listeners with signals so no system has to poll.

signal damaged(amount: float, remaining: float)
signal healed(amount: float, remaining: float)
signal died

@export var max_health := 100.0

var current := 0.0
var is_dead := false


func _ready() -> void:
	reset()


func reset() -> void:
	is_dead = false
	current = max_health


func set_max_health(value: float, refill := true) -> void:
	max_health = maxf(value, 1.0)
	current = max_health if refill else minf(current, max_health)
	is_dead = current <= 0.0


## Applies damage and returns the amount actually taken.
func take_damage(amount: float) -> float:
	if is_dead or amount <= 0.0:
		return 0.0
	var applied := minf(amount, current)
	current -= applied
	if current <= 0.0001:
		current = 0.0
		is_dead = true
		died.emit()
		damaged.emit(applied, current)
		return applied
	damaged.emit(applied, current)
	return applied


## Restores hit points and returns the amount actually healed.
func heal(amount: float) -> float:
	if is_dead or amount <= 0.0:
		return 0.0
	var applied := minf(amount, max_health - current)
	if applied <= 0.0:
		return 0.0
	current += applied
	healed.emit(applied, current)
	return applied
