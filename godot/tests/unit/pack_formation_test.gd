extends "res://tests/test_case.gd"
## Rules under test: pack members get distinct, stable angular slots; slots keep
## their ring radius; the opening-beat fan squeezes the formation without
## collapsing slots onto one point; separation pushes close bodies apart and
## does nothing at range.

func run(tree: SceneTree) -> void:
	suite_name = "pack_formation"
	_test_slots_are_distinct()
	_test_slot_positions()
	_test_fan_keeps_slots_distinct()
	_test_separation()
	await tree.process_frame


func _test_slots_are_distinct() -> void:
	var seen := {}
	for index in range(4):
		seen[snappedf(PackFormation.slot_angle(index, 4), 0.001)] = true
	equal(seen.size(), 4, "four members get four distinct slot angles")
	near(PackFormation.slot_angle(0, 4), 0.0, 0.001, "the first slot faces the target")
	near(PackFormation.slot_angle(1, 4), PI * 0.5, 0.001, "the second slot is a quarter turn around")
	near(PackFormation.slot_angle(2, 4), PI, 0.001, "the third slot is behind")
	near(PackFormation.slot_angle(0, 1), 0.0, 0.001, "a lone creature takes the front slot")
	near(PackFormation.slot_angle(5, 4), PackFormation.slot_angle(1, 4), 0.001, "slot indices wrap")
	near(PackFormation.slot_angle(0, 0), 0.0, 0.001, "an empty pack size is treated as one")


func _test_slot_positions() -> void:
	var target := Vector3(3.0, 0.0, 4.0)
	var points: Array[Vector3] = []
	for index in range(4):
		points.append(PackFormation.slot_position(target, 0.0, 4.8, index, 4))
	for i in range(points.size()):
		near(points[i].distance_to(target), 4.8, 0.01, "slot %d keeps its ring radius" % i)
		for j in range(i + 1, points.size()):
			greater(points[i].distance_to(points[j]), 2.0, "slots %d and %d are apart" % [i, j])

	# The whole formation rotates with the target's facing.
	var rotated := PackFormation.slot_position(target, PI * 0.5, 4.8, 0, 4)
	near(rotated.x, target.x + 4.8, 0.01, "the front slot follows the target's facing")


func _test_fan_keeps_slots_distinct() -> void:
	# The opening beat squeezes the pack towards the front. Every slot must stay
	# separate, otherwise waiting raptors overlap each other.
	var points: Array[Vector3] = []
	for index in range(4):
		points.append(PackFormation.slot_position(Vector3.ZERO, 0.0, 2.1, index, 4, 0.35))
	for i in range(points.size()):
		near(points[i].length(), 2.1, 0.01, "squeezed slot %d keeps its radius" % i)
		for j in range(i + 1, points.size()):
			greater(points[i].distance_to(points[j]), 1.0, "squeezed slots %d and %d stay apart" % [i, j])


func _test_separation() -> void:
	var near_pair: Array[Vector3] = [Vector3(1.0, 0.0, 0.0), Vector3(0.0, 0.0, 10.0)]
	var push := PackFormation.separation_offset(Vector3.ZERO, near_pair, 1.9)
	near(push.length(), 1.0, 0.01, "separation is a unit direction")
	near(push.x, -1.0, 0.01, "the push points away from the neighbour")
	near(push.z, 0.0, 0.01, "a distant neighbour contributes nothing")

	var distant: Array[Vector3] = [Vector3(6.0, 0.0, 0.0)]
	check(PackFormation.separation_offset(Vector3.ZERO, distant, 1.9) == Vector3.ZERO, "no push at range")

	var stacked: Array[Vector3] = [Vector3.ZERO, Vector3.ZERO]
	var split := PackFormation.separation_offset(Vector3.ZERO, stacked, 1.9)
	greater(split.length(), 0.0, "exactly overlapping bodies split")
