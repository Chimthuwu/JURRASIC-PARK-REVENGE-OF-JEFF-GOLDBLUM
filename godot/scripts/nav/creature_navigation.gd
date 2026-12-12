class_name CreatureNavigation
extends Node
## Turns a destination into a walking direction, using the level's obstacle grid
## when one is available and straight-line steering otherwise.
##
## Owns: the current path, its goal, the repath timer and failure backoff.
## Depends on: an ObstacleGrid supplied by the level (optional).
##
## Failure policy: an unreachable destination is not retried every physics
## frame, and it never becomes "walk straight at the goal through the wall".
##   1. A* runs at most once per repath_interval, and after a failed search the
##      interval doubles (repath_interval → max_retry_interval). A sealed goal
##      therefore costs one search every few seconds, not one per frame.
##   2. While there is no path the creature takes the best *walkable* local step
##      that reduces its distance to the goal, or stands still when no step
##      does. Solid geometry is never a valid heading.
##
## Known limitation: the grid is flat (X/Z) and only knows the rectangles the
## level registers; there is no terrain height, no dynamic obstacles and no 3D
## volumes (a bridge above a wall is invisible to it). It also cannot represent
## links between disconnected regions (ladders, drops).
##
## Migration path: replace ObstacleGrid with a baked NavigationRegion3D and map
## find_path()/has_clear_line() onto NavigationServer3D.map_get_path() and a
## navmesh raycast. This class's interface (set_grid/set_goal/next_step) and its
## retry policy stay as they are, so callers do not change.

@export var repath_interval := 0.6
@export var max_retry_interval := 4.0
@export var waypoint_reach := 0.7
## Goal movement below this distance keeps the current path and its backoff.
@export var goal_tolerance := 1.5

var grid: ObstacleGrid

## Diagnostics for tests and debugging.
var search_count := 0
var failed_searches := 0

var _goal := Vector3.ZERO
var _path := PackedVector3Array()
var _has_goal := false
var _timer := 0.0
var _failures := 0


func set_grid(value: ObstacleGrid) -> void:
	grid = value
	_path.clear()
	_timer = 0.0
	_failures = 0


func set_goal(point: Vector3) -> void:
	# A goal that only drifts a little keeps the path and, importantly, any
	# failure backoff: otherwise a moving target re-triggers a search every tick.
	if _has_goal and _goal.distance_squared_to(point) < goal_tolerance * goal_tolerance:
		_goal = point
		return
	_goal = point
	_has_goal = true
	_path.clear()
	_timer = 0.0


func stop() -> void:
	_has_goal = false
	_path.clear()
	_failures = 0


func has_goal() -> bool:
	return _has_goal


func current_path() -> PackedVector3Array:
	return _path


## True when the last search found no route to the goal.
func is_route_blocked() -> bool:
	return _failures > 0


func retry_remaining() -> float:
	return _timer


## Horizontal unit direction to walk. Returns Vector3.ZERO when there is nothing
## safe to do this tick.
func next_step(origin: Vector3, delta: float) -> Vector3:
	if not _has_goal:
		return Vector3.ZERO
	_timer = maxf(0.0, _timer - delta)

	var direct := Vector3(_goal.x - origin.x, 0.0, _goal.z - origin.z)
	if direct.length() < 0.15:
		return Vector3.ZERO

	if grid == null:
		# No navigation data (simple scenes, unit tests): closest-point steering
		# is the only thing available.
		return direct.normalized()

	if grid.has_clear_line(origin, _goal):
		_path.clear()
		_failures = 0
		return direct.normalized()

	if _path.is_empty() and _timer <= 0.0:
		_search(origin)

	while not _path.is_empty():
		var waypoint := _path[0]
		var flat := Vector3(waypoint.x - origin.x, 0.0, waypoint.z - origin.z)
		if flat.length() <= waypoint_reach:
			_path.remove_at(0)
			continue
		return flat.normalized()

	# No route right now: keep moving, but only onto walkable ground.
	return _progress_direction(origin)


func _search(origin: Vector3) -> void:
	search_count += 1
	_path = grid.find_path(origin, _goal)
	if not _path.is_empty():
		_failures = 0
		_timer = repath_interval
		return
	failed_searches += 1
	_failures += 1
	_timer = minf(max_retry_interval, repath_interval * pow(2.0, float(_failures - 1)))


## The walkable step that gets closest to the goal, sampled around the compass.
## Cheap local steering used when no route is available; it cannot push the
## creature into a solid cell because every candidate is checked first.
func _progress_direction(origin: Vector3) -> Vector3:
	var best := Vector3.ZERO
	var best_distance := _flat_distance(origin, _goal)
	var step := maxf(grid.cell_size, 0.5)
	for i in range(12):
		var angle := TAU * float(i) / 12.0
		var direction := Vector3(sin(angle), 0.0, cos(angle))
		if not grid.is_walkable(origin + direction * step):
			continue
		var distance := _flat_distance(origin + direction * step, _goal)
		if distance >= best_distance:
			continue
		best_distance = distance
		best = direction
	return best


func _flat_distance(a: Vector3, b: Vector3) -> float:
	return Vector2(a.x - b.x, a.z - b.z).length()
