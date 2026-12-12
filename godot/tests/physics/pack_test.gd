extends "res://tests/test_case.gd"
## Rules under test: an encounter with four raptors gives every raptor a stable,
## distinct formation slot; the pack hunts together; and the bodies never
## collapse onto one point or grind against each other.
##
## Runs the real main scene with only the roster size changed.

func run(tree: SceneTree) -> void:
	suite_name = "pack"
	var scene := (load("res://scenes/main.tscn") as PackedScene).instantiate()
	tree.root.add_child(scene)
	await tree.physics_frame
	await tree.physics_frame

	var encounter := scene as Encounter
	var tuning := (encounter.tuning as GameplayTuning).duplicate() as GameplayTuning
	tuning.raptor_count = 4
	encounter.tuning = tuning
	# The default grace period keeps the pack idle for four seconds; the test
	# spends its frames on the hunt itself.
	encounter.grace_seconds = 0.2
	encounter.start_encounter()
	await tree.physics_frame
	await tree.physics_frame

	equal(encounter.roster().size(), 4, "four raptors spawned")
	equal(encounter.creature_node_count(), 4, "exactly four creature nodes exist")

	var slots := {}
	for creature in encounter.roster():
		slots[creature.formation_index] = true
	equal(slots.size(), 4, "every raptor has its own formation slot")

	var minimum := INF
	var crowded_frames := 0
	var sampled_frames := 0
	var nearest_to_player := INF

	for step in range(300):
		await tree.physics_frame
		sampled_frames += 1
		var alive: Array[Creature] = []
		var closest := INF
		for creature in encounter.roster():
			if not creature.is_alive():
				continue
			alive.append(creature)
			closest = minf(closest, _flat(creature.global_position, encounter.player.global_position))
		nearest_to_player = minf(nearest_to_player, closest)
		for i in range(alive.size()):
			for j in range(i + 1, alive.size()):
				var distance := _flat(alive[i].global_position, alive[j].global_position)
				minimum = minf(minimum, distance)
				if distance < 0.8:
					crowded_frames += 1

	equal(encounter.remaining_creatures(), 4, "all four raptors are still hunting")
	greater(minimum, 0.7, "no two raptors ever occupy the same space")
	less_than(float(crowded_frames) / float(maxi(sampled_frames, 1)), 0.1, "bodies are not sustained inside each other")
	less_than(nearest_to_player, 7.0, "the pack closes on the player")

	scene.queue_free()
	await tree.process_frame
	await tree.process_frame


func _flat(a: Vector3, b: Vector3) -> float:
	return Vector2(a.x - b.x, a.z - b.z).length()
