extends "res://tests/test_case.gd"
## Rules under test: a creature that is outside its territory heads home and
## does not re-acquire a target it can see until it is back inside the leash
## band; once inside, it fights again. This is the regression test for the old
## return/chase loop, where the return state re-acquired the target immediately
## and the creature never actually went home.
##
## Runs the real raptor scene: only the species numbers are shrunk so the walk
## home fits in a test.

var _physics: SceneTree
var _world: Node3D
var _raptor: Creature
var _target: Node3D


func run(tree: SceneTree) -> void:
	suite_name = "territory"
	_physics = tree
	_build(tree)
	await tree.physics_frame
	await tree.physics_frame
	await _test_returns_home_before_fighting()
	await _test_reacquires_inside_the_territory()
	_world.queue_free()
	await tree.process_frame
	await tree.process_frame


func _build(tree: SceneTree) -> void:
	_world = Node3D.new()
	tree.root.add_child(_world)

	_target = Node3D.new()
	_target.name = "Target"
	_target.position = Vector3(0.0, 0.0, 22.0)
	var hp := Health.new()
	hp.name = "Health"
	hp.max_health = 100.0
	hp.reset()
	_target.add_child(hp)
	_world.add_child(_target)

	var species := (load("res://data/species/velociraptor.tres") as CreatureSpecies).duplicate() as CreatureSpecies
	species.leash_radius = 6.0
	species.leash_reenter_ratio = 0.8

	_raptor = (load("res://scenes/raptor.tscn") as PackedScene).instantiate() as Creature
	_raptor.species = species
	# Non-zero, so home is explicit rather than "wherever it spawned".
	_raptor.spawn_home = Vector3(0.5, 0.0, 0.5)
	_world.add_child(_raptor)
	_raptor.global_position = Vector3(0.0, 0.0, 20.0)


func _test_returns_home_before_fighting() -> void:
	check(not _raptor.inside_territory(), "the test starts outside the territory")
	# Shot from behind by the target: the old code would chase from here.
	_raptor.take_damage(5.0, _target)
	check(_raptor.target == _target, "the creature remembers who shot it")
	check(_raptor.state == Creature.State.RETURN, "outside its territory it heads home")

	var chased := false
	for i in range(45):
		await _physics.physics_frame
		if _raptor.state == Creature.State.CHASE or _raptor.state == Creature.State.ATTACK:
			chased = true
	check(not chased, "no re-acquisition while the creature is still outside its territory")
	check(not _raptor.inside_territory(), "it is still outside after the walk")
	greater(_raptor.flat_distance_to_point(_raptor.home), 1.0, "it has not reached home yet")


func _test_reacquires_inside_the_territory() -> void:
	# Back inside the re-entry band with the target in front of it.
	_raptor.global_position = Vector3(0.5, 0.0, 3.0)
	_target.global_position = Vector3(0.5, 0.0, -2.0)
	check(_raptor.inside_territory(), "the creature is back inside its territory")

	var reacquired := false
	for i in range(30):
		await _physics.physics_frame
		if _raptor.state == Creature.State.CHASE or _raptor.state == Creature.State.ATTACK:
			reacquired = true
			break
	check(reacquired, "inside its territory the creature picks the fight back up")
