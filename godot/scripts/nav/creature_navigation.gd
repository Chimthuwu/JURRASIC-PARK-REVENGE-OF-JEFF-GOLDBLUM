class_name CreatureNavigation
extends Node
## Turns a destination into a walking direction, using the level's obstacle grid
## when one is available and straight-line steering otherwise.
##
## Owns: the current path, its goal and the repath timer.
## Depends on: an ObstacleGrid supplied by the level (optional).
## Failure cases: no route falls back to steering straight at the goal, so a
## creature pushes against geometry instead of standing still; a missing grid
## keeps simple scenes and tests working.

@export var repath_interval := 0.6
@export var waypoint_reach := 0.7

var grid: ObstacleGrid

var _goal := Vector3.ZERO
var _path := PackedVector3Array()
var _has_goal := false
var _timer := 0.0


func set_grid(value: ObstacleGrid) -> void:
	grid = value
	_path.clear()
	_timer = 0.0


func set_goal(point: Vector3) -> void:
	# Repath when the goal has moved meaningfully, or when there is no path yet.
	if _has_goal and _goal.distance_squared_to(point) < 1.5 * 1.5 and not _path.is_empty():
		_goal = point
		return
	_goal = point
	_has_goal = true
	_path.clear()
	_timer = 0.0


func stop() -> void:
	_has_goal = false
	_path.clear()


## Horizontal unit direction to walk. Returns Vector3.ZERO when there is no goal.
func next_step(origin: Vector3, delta: float) -> Vector3:
	if not _has_goal:
		return Vector3.ZERO
	_timer -= delta
	var direct := Vector3(_goal.x - origin.x, 0.0, _goal.z - origin.z)
	if direct.length() < 0.15:
		return Vector3.ZERO

	if grid == null or grid.has_clear_line(origin, _goal):
		return direct.normalized()

	if _path.is_empty() or _timer <= 0.0:
		_repath(origin)

	while not _path.is_empty():
		var waypoint := _path[0]
		var flat := Vector3(waypoint.x - origin.x, 0.0, waypoint.z - origin.z)
		if flat.length() <= waypoint_reach:
			_path.remove_at(0)
			continue
		return flat.normalized()
	return direct.normalized()


func current_path() -> PackedVector3Array:
	return _path


func has_goal() -> bool:
	return _has_goal


func _repath(origin: Vector3) -> void:
	_timer = repath_interval
	_path = grid.find_path(origin, _goal)
