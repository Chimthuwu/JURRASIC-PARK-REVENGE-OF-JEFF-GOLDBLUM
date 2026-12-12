extends "res://tests/test_case.gd"
## Rules under test: a failed path search is not repeated every frame (it backs
## off), no-route steering never aims at a solid cell, a reachable goal is
## actually walked to, and a missing grid still steers directly.

func run(tree: SceneTree) -> void:
	suite_name = "navigation"
	_test_failed_search_backs_off()
	_test_no_steering_into_geometry()
	_test_walks_a_route()
	_test_gridless_steering()
	await tree.process_frame


func _sealed_grid() -> ObstacleGrid:
	var grid := ObstacleGrid.new(Rect2(0.0, 0.0, 20.0, 20.0), 1.0)
	# A full-width wall: everything past z=9 is unreachable.
	grid.add_obstacle(Rect2(0.0, 9.0, 20.0, 2.0))
	return grid


func _test_failed_search_backs_off() -> void:
	var nav := CreatureNavigation.new()
	nav.set_grid(_sealed_grid())
	nav.set_goal(Vector3(18.0, 0.0, 18.0))
	nav.next_step(Vector3(2.0, 0.0, 2.0), 0.016)
	equal(nav.search_count, 1, "the first step searches")
	equal(nav.failed_searches, 1, "the destination is unreachable")
	check(nav.is_route_blocked(), "the navigator reports the blocked route")

	for i in range(30):
		nav.next_step(Vector3(2.0, 0.0, 2.0), 0.016)
	equal(nav.search_count, 1, "no A* search while the retry timer runs")

	nav.next_step(Vector3(2.0, 0.0, 2.0), 1.0)
	equal(nav.search_count, 2, "the search is retried after the backoff")
	greater(nav.retry_remaining(), 0.6, "the backoff grows after a second failure")

	for i in range(12):
		nav.next_step(Vector3(2.0, 0.0, 2.0), nav.retry_remaining() + 0.01)
	check(nav.retry_remaining() <= nav.max_retry_interval + 0.01, "the retry delay is capped")
	nav.free()


func _test_no_steering_into_geometry() -> void:
	var nav := CreatureNavigation.new()
	var grid := _sealed_grid()
	nav.set_grid(grid)
	nav.set_goal(Vector3(18.0, 0.0, 18.0))
	var origin := Vector3(2.0, 0.0, 2.0)
	for i in range(40):
		var direction := nav.next_step(origin, 0.1)
		if direction == Vector3.ZERO:
			continue
		check(grid.is_walkable(origin + direction), "the fallback step at %s stays walkable" % str(origin + direction))
	nav.free()


func _test_walks_a_route() -> void:
	var grid := ObstacleGrid.new(Rect2(0.0, 0.0, 24.0, 24.0), 1.0)
	grid.add_obstacle(Rect2(11.5, 8.0, 2.0, 10.0))
	var nav := CreatureNavigation.new()
	nav.set_grid(grid)
	var goal := Vector3(20.0, 0.0, 13.0)
	var position := Vector3(4.0, 0.0, 13.0)
	nav.set_goal(goal)

	for i in range(400):
		var direction := nav.next_step(position, 0.1)
		if direction != Vector3.ZERO:
			position += direction * 0.15
		if position.distance_to(goal) < 1.2:
			break
	check(position.distance_to(goal) < 1.5, "the navigator walks around the wall to the goal")
	greater(float(nav.search_count), 0.0, "routing used the obstacle grid")
	nav.free()


func _test_gridless_steering() -> void:
	var nav := CreatureNavigation.new()
	nav.set_goal(Vector3(5.0, 0.0, 5.0))
	var direction := nav.next_step(Vector3.ZERO, 0.016)
	near(direction.x, sqrt(0.5), 0.01, "without a grid it steers straight at the goal")
	near(direction.z, sqrt(0.5), 0.01, "without a grid it steers straight at the goal")
	nav.free()
