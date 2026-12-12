extends "res://tests/test_case.gd"
## Rules under test: a crate is only offered when the player can actually take
## it (reserve cap for ammo, missing health for medkits), a refused pickup stays
## in the world, and a zero-second respawn restores the crate on the next frame
## instead of leaving it hidden.

func run(tree: SceneTree) -> void:
	suite_name = "pickup"
	var scene := (load("res://scenes/main.tscn") as PackedScene).instantiate()
	tree.root.add_child(scene)
	await tree.physics_frame
	await tree.physics_frame

	var encounter := scene as Encounter
	var player: Player = encounter.player
	var ammo := encounter.get_node("Pickups/RifleAmmo") as Pickup
	var medkit := encounter.get_node("Pickups/Medkit") as Pickup
	var host := player.weapon_host

	# --- Ammo capacity -------------------------------------------------------
	greater(float(host.add_ammo(&"rifle", 1000)), 0.0, "the reserve took the top-up")
	equal(host.current_state().reserve, 240, "the reserve is at its cap")
	check(not host.can_accept_ammo(&"rifle", 60), "a full reserve accepts no more ammo")
	check(not ammo.can_take(player), "a full reserve makes the crate unavailable")
	check(not ammo.take(player), "taking from a full reserve is refused")
	check(ammo.visible, "the refused crate stays in the world")

	host.current_state().reserve -= 30
	check(host.can_accept_ammo(&"rifle", 60), "room in the reserve is detected")
	check(ammo.can_take(player), "the crate becomes available")
	check(ammo.take(player), "the crate is consumed")
	equal(host.current_state().reserve, 240, "the reserve fills up")
	check(not ammo.can_take(player), "and the crate is unavailable again at the cap")

	# --- Zero-second respawn -------------------------------------------------
	var instant := (ammo.data as PickupData).duplicate() as PickupData
	instant.respawn_seconds = 0.0
	instant.amount = 10
	ammo.data = instant
	ammo.reset()
	host.current_state().reserve -= 10
	check(ammo.take(player), "a zero-delay crate can be taken")
	check(not ammo.can_take(player), "it is unavailable immediately after being taken")
	check(not ammo.visible, "it is hidden while unavailable")
	# One frame to run Pickup._process, one to observe its result.
	await tree.process_frame
	await tree.process_frame
	check(ammo.visible, "a zero-delay crate reappears")
	check(not ammo.collected, "it is not left flagged as collected")
	host.current_state().reserve -= 10
	check(ammo.can_take(player), "and it can be taken again")

	# --- Health capacity -----------------------------------------------------
	equal(player.current_health(), 150.0, "Jeff starts at full health")
	check(not medkit.can_take(player), "a medkit is unavailable at full health")
	player.take_damage(40.0)
	check(medkit.can_take(player), "a wounded Jeff can take the medkit")
	check(medkit.take(player), "the medkit is consumed")
	equal(player.current_health(), 150.0, "health is restored")

	scene.queue_free()
	await tree.process_frame
	await tree.process_frame
