extends "res://tests/test_case.gd"
## Rule under test: every collidable piece of level geometry has a solid cell in
## the navigation grid, and the grid region covers the planted jungle. This is
## the regression test for the collidable palm ring that navigation did not know
## about, so creatures used to walk straight through the outer trunks.

func run(tree: SceneTree) -> void:
	suite_name = "jungle_nav"
	var level := JungleLevel.new()
	tree.root.add_child(level)
	await tree.process_frame

	var grid := level.get_grid()
	check(grid != null, "the level publishes a grid")

	var colliders := 0
	var outside_region := 0
	var walkable := 0
	var samples: Array[String] = []
	for child in level.get_children():
		var body := child as StaticBody3D
		if body == null or body.name == "Ground":
			continue
		colliders += 1
		var cell := grid.world_to_cell(body.global_position)
		if not grid.is_inside(cell):
			outside_region += 1
			if samples.size() < 4:
				samples.append("%s @ %s" % [body.name, str(body.global_position)])
			continue
		if grid.is_walkable(body.global_position):
			walkable += 1
			if samples.size() < 4:
				samples.append("%s @ %s" % [body.name, str(body.global_position)])

	greater(float(colliders), 50.0, "the scan covers ruins, rocks and both palm rings")
	equal(outside_region, 0, "every obstacle lies inside the navigation region %s" % str(samples))
	equal(walkable, 0, "every obstacle occupies a solid cell %s" % str(samples))

	level.queue_free()
	await tree.process_frame
