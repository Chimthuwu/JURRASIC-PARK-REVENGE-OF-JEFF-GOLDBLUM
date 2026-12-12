extends "res://tests/test_case.gd"
## Rule under test: Escape releases the mouse capture, and keeps doing so while
## the player is dead. Ordinary input must not release it.
##
## The handler is called directly: a headless run has no window to deliver real
## escaped-key events to, and this is the same entry point Godot uses.

func run(tree: SceneTree) -> void:
	suite_name = "player_input"
	var scene := (load("res://scenes/main.tscn") as PackedScene).instantiate()
	tree.root.add_child(scene)
	await tree.physics_frame

	var player: Player = (scene as Encounter).player
	var releases := [0]
	player.pointer_released.connect(func() -> void: releases[0] += 1)

	var has_mouse := DisplayServer.has_feature(DisplayServer.FEATURE_MOUSE)
	if has_mouse:
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED

	var escape := InputEventKey.new()
	escape.keycode = KEY_ESCAPE
	escape.physical_keycode = KEY_ESCAPE
	escape.pressed = true
	player._unhandled_input(escape)
	equal(releases[0], 1, "Escape releases the pointer")
	if has_mouse:
		check(Input.mouse_mode != Input.MOUSE_MODE_CAPTURED, "the mouse is no longer captured")

	var walk := InputEventKey.new()
	walk.keycode = KEY_W
	walk.physical_keycode = KEY_W
	walk.pressed = true
	player._unhandled_input(walk)
	equal(releases[0], 1, "movement keys do not release the pointer")

	# The death card must not trap the player in the grab.
	player.take_damage(1000.0)
	player._unhandled_input(escape)
	equal(releases[0], 2, "Escape still releases the pointer while dead")

	scene.queue_free()
	await tree.process_frame
	await tree.process_frame
