extends "res://tests/test_case.gd"
## Rules under test: obstacle cells block straight lines, A* routes around them,
## a sealed goal returns no route, and world/cell conversion round-trips.


func run(_tree: SceneTree) -> void:
	suite_name = "obstacle_grid"
	_test_conversion()
	_test_blocked_line()
	_test_route_around_wall()
	_test_sealed_goal()
	_test_smoothed_path_stays_walkable()
	await _tree.process_frame


func _make_grid() -> ObstacleGrid:
	var grid := ObstacleGrid.new(Rect2(0.0, 0.0, 24.0, 24.0), 1.0)
	# Vertical wall from z=8 to z=18 at x=12, leaving gaps north and south.
	grid.add_obstacle(Rect2(11.5, 8.0, 2.0, 10.0))
	return grid


func _test_conversion() -> void:
	var grid := ObstacleGrid.new(Rect2(-10.0, -10.0, 20.0, 20.0), 1.0)
	var cell := grid.world_to_cell(Vector3(-9.5, 0.0, -9.5))
	equal(cell, Vector2i(0, 0), "corner maps to the first cell")
	var world := grid.cell_to_world(Vector2i(0, 0))
	near(world.x, -9.5, 0.01, "cell centre x")
	near(world.z, -9.5, 0.01, "cell centre z")
	check(grid.is_walkable(Vector3(0.0, 0.0, 0.0)), "open ground is walkable")
	check(not grid.is_walkable(Vector3(200.0, 0.0, 0.0)), "outside bounds is not walkable")


func _test_blocked_line() -> void:
	var grid := _make_grid()
	check(not grid.has_clear_line(Vector3(4.0, 0.0, 13.0), Vector3(20.0, 0.0, 13.0)), "wall blocks the straight line")
	check(grid.has_clear_line(Vector3(4.0, 0.0, 4.0), Vector3(20.0, 0.0, 4.0)), "line north of the wall is clear")


func _test_route_around_wall() -> void:
	var grid := _make_grid()
	var path := grid.find_path(Vector3(4.0, 0.0, 13.0), Vector3(20.0, 0.0, 13.0))
	greater(float(path.size()), 0.0, "a route exists")
	check(path.size() >= 2, "route has intermediate waypoints")
	for point in path:
		check(grid.is_walkable(point), "waypoint at %s stays off geometry" % str(point))
	var last: Vector3 = path[path.size() - 1]
	near(last.x, 20.0, 1.0, "route ends at the goal x")
	near(last.z, 13.0, 1.0, "route ends at the goal z")
	# It has to pass through a gap, so the route must leave the straight line.
	var detoured := false
	for point in path:
		if point.z < 8.5 or point.z > 17.5:
			detoured = true
	check(detoured, "route goes around the wall")


func _test_sealed_goal() -> void:
	var grid := ObstacleGrid.new(Rect2(0.0, 0.0, 20.0, 20.0), 1.0)
	# A full-width wall splits the grid: the far side cannot be reached.
	grid.add_obstacle(Rect2(0.0, 9.0, 20.0, 2.0))
	var path := grid.find_path(Vector3(2.0, 0.0, 2.0), Vector3(18.0, 0.0, 18.0))
	check(path.is_empty(), "a full-width wall leaves no route")

	# A goal inside geometry snaps to nearby walkable ground instead of freezing.
	grid.add_obstacle(Rect2(14.0, 2.0, 3.0, 3.0))
	check(not grid.is_walkable(Vector3(15.0, 0.0, 3.0)), "obstacle interior is solid")
	var snapped := grid.nearest_open_cell(grid.world_to_cell(Vector3(15.0, 0.0, 3.0)))
	check(grid.is_cell_walkable(snapped), "nearest open cell search finds walkable ground")


func _test_smoothed_path_stays_walkable() -> void:
	var grid := _make_grid()
	var path := grid.find_path(Vector3(4.0, 0.0, 13.0), Vector3(20.0, 0.0, 13.0))
	# Every leg must be walkable; smoothing may not cut a corner through a wall.
	var previous := Vector3(4.0, 0.0, 13.0)
	for point in path:
		check(grid.has_clear_line(previous, point), "smoothed leg to %s is clear" % str(point))
		previous = point
