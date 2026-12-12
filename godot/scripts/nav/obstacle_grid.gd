class_name ObstacleGrid
extends RefCounted
## Walkability grid and A* routing in world space (X/Z plane).
##
## Owns: the solid-cell map and the A* solver.
## Depends on: level geometry described as rectangles (see JungleLevel).
## Failure cases: a goal inside geometry snaps to the nearest open cell; a fully
## walled-off goal returns an empty path, and callers fall back to direct
## steering rather than freezing.
##
## Deliberately node-free so routing rules are unit-testable.

var cell_size: float
var world_bounds: Rect2
var region_size: Vector2i

var _grid: AStarGrid2D


func _init(bounds: Rect2, p_cell_size := 1.0) -> void:
	world_bounds = bounds
	cell_size = maxf(p_cell_size, 0.1)
	region_size = Vector2i(
		maxi(1, ceili(bounds.size.x / cell_size)),
		maxi(1, ceili(bounds.size.y / cell_size))
	)
	_grid = AStarGrid2D.new()
	_grid.region = Rect2i(Vector2i.ZERO, region_size)
	_grid.cell_size = Vector2(cell_size, cell_size)
	_grid.diagonal_mode = AStarGrid2D.DIAGONAL_MODE_ONLY_IF_NO_OBSTACLES
	_grid.update()


## Marks every cell touched by a world-space rectangle (X/Z) as solid.
func add_obstacle(rect: Rect2, inflate := 0.0) -> void:
	var grown := rect.grow(inflate)
	var from := world_to_cell(Vector3(grown.position.x, 0.0, grown.position.y))
	var to := world_to_cell(Vector3(grown.end.x, 0.0, grown.end.y))
	for x in range(mini(from.x, to.x), maxi(from.x, to.x) + 1):
		for y in range(mini(from.y, to.y), maxi(from.y, to.y) + 1):
			var cell := Vector2i(x, y)
			if is_inside(cell):
				_grid.set_point_solid(cell, true)


func is_inside(cell: Vector2i) -> bool:
	return cell.x >= 0 and cell.y >= 0 and cell.x < region_size.x and cell.y < region_size.y


func world_to_cell(point: Vector3) -> Vector2i:
	return Vector2i(
		floori((point.x - world_bounds.position.x) / cell_size),
		floori((point.z - world_bounds.position.y) / cell_size)
	)


func cell_to_world(cell: Vector2i, y := 0.0) -> Vector3:
	return Vector3(
		world_bounds.position.x + (cell.x + 0.5) * cell_size,
		y,
		world_bounds.position.y + (cell.y + 0.5) * cell_size
	)


func is_walkable(point: Vector3) -> bool:
	var cell := world_to_cell(point)
	return is_inside(cell) and not _grid.is_point_solid(cell)


func is_cell_walkable(cell: Vector2i) -> bool:
	return is_inside(cell) and not _grid.is_point_solid(cell)


## Nearest walkable cell, searched in rings. Returns `cell` itself when open.
func nearest_open_cell(cell: Vector2i, max_radius := 8) -> Vector2i:
	if is_cell_walkable(cell):
		return cell
	for radius in range(1, max_radius + 1):
		for x in range(-radius, radius + 1):
			for y in range(-radius, radius + 1):
				if abs(x) != radius and abs(y) != radius:
					continue
				var candidate := cell + Vector2i(x, y)
				if is_cell_walkable(candidate):
					return candidate
	return cell


## True when a walker can travel in a straight world-space line without
## crossing a blocked cell. Used to skip unnecessary corner-following.
func has_clear_line(from: Vector3, to: Vector3, max_probes := 128) -> bool:
	var flat := Vector2(to.x - from.x, to.z - from.z)
	var distance := flat.length()
	if distance <= cell_size * 0.5:
		return is_walkable(to)
	var steps := mini(max_probes, maxi(2, ceili(distance / (cell_size * 0.5))))
	for i in range(1, steps):
		var t := float(i) / float(steps)
		var probe := Vector3(from.x + flat.x * t, from.y, from.z + flat.y * t)
		if not is_walkable(probe):
			return false
	return true


## Returns a smoothed list of world-space waypoints, empty when no route exists.
func find_path(from: Vector3, to: Vector3) -> PackedVector3Array:
	var path := PackedVector3Array()
	var start := nearest_open_cell(world_to_cell(from))
	var goal := nearest_open_cell(world_to_cell(to))
	if not is_cell_walkable(start) or not is_cell_walkable(goal):
		return path
	if start == goal:
		path.append(to)
		return path

	var cells := _grid.get_id_path(start, goal)
	if cells.is_empty():
		return path

	# Simplify: keep only the cells needed to stay off geometry.
	var points := PackedVector3Array()
	for cell in cells:
		points.append(cell_to_world(cell, from.y))
	if points.size() > 1:
		points[points.size() - 1] = Vector3(to.x, from.y, to.z)

	var simplified := PackedVector3Array([points[0]])
	var anchor := 0
	for i in range(2, points.size()):
		if not has_clear_line(points[anchor], points[i]):
			simplified.append(points[i - 1])
			anchor = i - 1
	simplified.append(points[points.size() - 1])
	path = simplified
	path.remove_at(0)  # the creature already stands on the first point
	return path
