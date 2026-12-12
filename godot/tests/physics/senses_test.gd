extends "res://tests/test_case.gd"
## Rules under test: a creature sees within range, inside its cone and with a
## clear ray; walls block sight; hearing ignores walls but respects radius.

var _world: Node3D
var _senses: CreatureSenses
var _target: Node3D
var _wall: StaticBody3D


func run(tree: SceneTree) -> void:
	suite_name = "creature_senses"
	_build_world(tree)
	await tree.physics_frame
	await tree.physics_frame

	check(_senses.can_see(_target), "sees a target 10 m ahead")
	check(_senses.has_line_of_sight(_target), "clear ray")

	_target.position = Vector3(0.0, 0.0, 10.0)
	check(not _senses.can_see(_target), "does not see behind itself")

	_target.position = Vector3(0.0, 0.0, -40.0)
	check(not _senses.can_see(_target), "does not see past sight range")

	_target.position = Vector3(0.0, 0.0, -10.0)
	_add_wall()
	await tree.physics_frame
	await tree.physics_frame
	check(not _senses.can_see(_target), "wall blocks line of sight")
	check(not _senses.has_line_of_sight(_target), "ray reports the wall")

	check(_senses.in_hearing_range(Vector3(50.0, 0.0, 0.0)), "hears a shot at 50 m")
	check(not _senses.in_hearing_range(Vector3(100.0, 0.0, 0.0)), "does not hear 100 m away")

	_world.queue_free()
	await tree.process_frame


func _build_world(tree: SceneTree) -> void:
	_world = Node3D.new()
	tree.root.add_child(_world)

	var species := CreatureSpecies.new()
	species.sight_range = 30.0
	species.field_of_view_degrees = 110.0
	species.hearing_range = 72.0

	var body := Node3D.new()
	_world.add_child(body)
	_senses = CreatureSenses.new()
	_senses.species = species
	_senses.eye_height = 0.5
	body.add_child(_senses)

	_target = Node3D.new()
	_target.position = Vector3(0.0, 0.0, -10.0)
	_world.add_child(_target)


func _add_wall() -> void:
	_wall = StaticBody3D.new()
	_wall.position = Vector3(0.0, 1.5, -5.0)
	var collision := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = Vector3(6.0, 3.0, 0.4)
	collision.shape = box
	_wall.add_child(collision)
	_world.add_child(_wall)
