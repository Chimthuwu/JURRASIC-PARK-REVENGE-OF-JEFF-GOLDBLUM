class_name WeaponState
extends RefCounted
## Runtime ammunition state for one weapon.
##
## Pure logic: no nodes, no scene tree, no input. WeaponHost drives it and
## tests exercise it directly. Owns the magazine, the reserve and the reload
## timer; the WeaponData resource stays shared and read-only.

## Emitted when a reload finishes and rounds have moved from reserve to
## magazine. The HUD needs this: without it it only learned about ammo changes
## on the next shot or weapon switch.
signal reload_finished(magazine: int, reserve: int)

var data: WeaponData
var magazine := 0
var reserve := 0

var _cooldown := 0.0
var _reload_remaining := 0.0


func _init(weapon_data: WeaponData, fill := true) -> void:
	data = weapon_data
	if fill:
		magazine = data.magazine_size
		reserve = data.starting_reserve


func tick(delta: float) -> void:
	_cooldown = maxf(0.0, _cooldown - delta)
	if _reload_remaining > 0.0:
		_reload_remaining = maxf(0.0, _reload_remaining - delta)
		if _reload_remaining == 0.0:
			_finish_reload()


func is_reloading() -> bool:
	return _reload_remaining > 0.0


func reload_progress() -> float:
	if _reload_remaining <= 0.0:
		return 1.0
	return 1.0 - (_reload_remaining / maxf(data.reload_seconds, 0.01))


func cooldown_remaining() -> float:
	return _cooldown


func can_fire() -> bool:
	return not is_reloading() and _cooldown <= 0.0 and magazine > 0


## Consumes one round and starts the fire-rate cooldown.
func try_fire() -> bool:
	if not can_fire():
		return false
	magazine -= 1
	_cooldown = data.fire_interval()
	return true


func can_reload() -> bool:
	return not is_reloading() and magazine < data.magazine_size and reserve > 0


func begin_reload() -> bool:
	if not can_reload():
		return false
	_reload_remaining = data.reload_seconds
	return true


## Adds ammo to the reserve, capped at max_reserve, and returns what was accepted.
func add_ammo(amount: int) -> int:
	if amount <= 0:
		return 0
	var accepted: int = clampi(amount, 0, data.max_reserve - reserve)
	reserve += accepted
	return accepted


## Called by add_ammo's owner after a pickup; also fills an empty magazine so a
## player who runs dry next to a crate is not stuck.
func refill_from_empty() -> void:
	if magazine == 0 and reserve > 0:
		begin_reload()


func _finish_reload() -> void:
	var needed: int = data.magazine_size - magazine
	var moved: int = mini(needed, reserve)
	magazine += moved
	reserve -= moved
	if moved > 0:
		reload_finished.emit(magazine, reserve)


## Test/support helper: run a reload to completion without waiting in real time.
func finish_reload_immediately() -> void:
	if is_reloading():
		_reload_remaining = 0.0
		_finish_reload()
