extends "res://tests/test_case.gd"
## Rules under test: an unobstructed leap lands on the target and deals its
## damage; cover refuses an automatic leap; a forced leap stops at the wall
## instead of carrying the body through it and lands back on the ground.

var _physics: SceneTree
var _world: Node3D


func run(tree: SceneTree) -> void:
	suite_name = "leap"
	_physics = tree
	_build_ground(tree)
	await tree.physics_frame
	await _test_open_leap()
	await _test_blocked_leap()
	_world.queue_free()
	await tree.process_frame
	await tree.process_frame


func _build_ground(tree: SceneTree) -> void:
	_world = Node3D.new()
	tree.root.add_child(_world)
	var ground := StaticBody3D.new()
	ground.name = "Ground"
	var collision := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = Vector3(140.0, 2.0, 140.0)
	collision.shape = box
	collision.position.y = -1.0
	ground.add_child(collision)
	_world.add_child(ground)


func _make_raptor(at: Vector3) -> Creature:
	var raptor := (load("res://scenes/raptor.tscn") as PackedScene).instantiate() as Creature
	raptor.spawn_home = at + Vector3(0.1, 0.0, 0.1)
	_world.add_child(raptor)
	raptor.global_position = at
	return raptor


func _leap_of(creature: Creature) -> LeapAttack:
	for attack in creature.moveset():
		if attack is LeapAttack:
			return attack as LeapAttack
	return null


func _test_open_leap() -> void:
	var player := (load("res://scenes/player.tscn") as PackedScene).instantiate() as Player
	_world.add_child(player)
	player.global_position = Vector3(0.0, 0.0, 6.0)
	await _physics.physics_frame

	var raptor := _make_raptor(Vector3(0.0, 0.0, 0.0))
	var leap := _leap_of(raptor)
	check(leap != null, "the species defines a leap attack")
	if leap == null:
		return
	raptor.target = player
	var health_before := player.current_health()
	check(raptor.begin_attack(leap), "a clear 6 m gap allows a leap")

	for i in range(90):
		await _physics.physics_frame
		if raptor.active_attack() == null:
			break
	check(raptor.active_attack() == null, "the leap finishes")
	check(player.current_health() < health_before, "the landing strike hurts the target")
	near(raptor.global_position.y, 0.0, 0.2, "the raptor lands on the ground")
	less_than(raptor.global_position.distance_to(Vector3(0.0, 0.0, 6.0)), 1.5, "it lands on the target")


func _test_blocked_leap() -> void:
	var target := Node3D.new()
	target.name = "CoveredTarget"
	target.position = Vector3(20.0, 0.0, 6.0)
	var hp := Health.new()
	hp.name = "Health"
	hp.max_health = 100.0
	hp.reset()
	target.add_child(hp)
	_world.add_child(target)

	var wall := StaticBody3D.new()
	wall.name = "Wall"
	wall.position = Vector3(20.0, 1.5, 3.0)
	var collision := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = Vector3(8.0, 3.0, 0.6)
	collision.shape = box
	wall.add_child(collision)
	_world.add_child(wall)
	await _physics.physics_frame

	var raptor := _make_raptor(Vector3(20.0, 0.0, 0.0))
	var leap := _leap_of(raptor)
	raptor.target = target
	check(not raptor.try_attack(), "cover refuses an automatic leap")
	if leap == null:
		return
	check(raptor.begin_attack(leap), "a forced leap still starts")

	for i in range(90):
		await _physics.physics_frame
		if raptor.active_attack() == null:
			break
	check(raptor.active_attack() == null, "the blocked leap ends")
	less_than(raptor.global_position.z, 2.7, "the leap stops at the wall instead of passing through it")
	near(raptor.global_position.y, 0.0, 0.25, "the blocked leap lands on the ground")
	near(hp.current, 100.0, 0.01, "a target behind cover takes no landing damage")
