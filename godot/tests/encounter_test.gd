extends "res://tests/test_case.gd"
## End-to-end rules under test: the encounter spawns its roster, the player is
## at the start and fully equipped, killing the raptor clears the encounter,
## restarting rebuilds it, death schedules a respawn, and ammo pickups move
## reserve ammo without exceeding the cap.
##
## This runs the real main scene headlessly — no stand-ins for gameplay code.

var _scene: Node


func run(tree: SceneTree) -> void:
	suite_name = "encounter"
	var packed := load("res://scenes/main.tscn") as PackedScene
	if packed == null:
		check(false, "main scene loads")
		return
	_scene = packed.instantiate()
	tree.root.add_child(_scene)
	await tree.physics_frame
	await tree.physics_frame

	var encounter := _scene as Encounter
	var player: Player = encounter.player
	check(encounter != null, "encounter is the scene root")
	equal(encounter.roster().size(), 1, "one raptor spawned")
	equal(encounter.remaining_creatures(), 1, "raptor is alive")
	equal(encounter.phase, Encounter.Phase.RUNNING, "encounter running")
	equal(player.global_position, Vector3(0.0, 0.0, 16.0), "player at start position")
	equal(player.current_health(), 150.0, "player at full health")
	equal(player.weapon_host.current_data().id, &"rifle", "rifle equipped")
	check(player.weapon_host.secondary != null, "shotgun carried as secondary")
	equal(player.weapon_host.secondary.id, &"shotgun", "secondary is the shotgun")

	# Ammo pickup: accepted once, then the crate is spent.
	var pickup := encounter.get_node("Pickups/RifleAmmo") as Pickup
	check(pickup != null, "ammo crate exists")
	var reserve_before: int = player.weapon_host.current_state().reserve
	check(pickup.take(player), "crate accepted")
	equal(player.weapon_host.current_state().reserve, reserve_before + 60, "reserve increased by the pickup")
	check(not pickup.take(player), "spent crate refuses a second take")
	pickup.reset()
	check(pickup.can_take(player), "reset makes the crate available again")

	# Weapon switching keeps each weapon's own ammo.
	player.weapon_host.switch_by_id(&"shotgun")
	equal(player.weapon_host.current_data().id, &"shotgun", "switched to shotgun")
	equal(player.weapon_host.current_state().magazine, 8, "shotgun has its own magazine")
	player.weapon_host.switch_by_id(&"rifle")

	# Jump: the same action-state path keyboard input takes.
	Input.action_press("jump")
	await tree.physics_frame
	await tree.physics_frame
	check(player.global_position.y > 0.2, "jump lifts Jeff off the ground")
	Input.action_release("jump")
	for i in range(180):
		await tree.physics_frame
		if player.is_on_floor():
			break
	near(player.global_position.y, 0.0, 0.05, "Jeff lands again")

	# First person toggles without disturbing gameplay state.
	player.set_first_person(true)
	check(player.is_first_person(), "first person enabled")
	player.set_first_person(false)
	check(not player.is_first_person(), "third person restored")

	# Killing the only raptor clears the clearing.
	var raptor: Creature = encounter.roster()[0]
	raptor.take_damage(1000.0)
	await tree.physics_frame
	check(not raptor.is_alive(), "raptor dies")
	equal(encounter.remaining_creatures(), 0, "no raptors left")
	equal(encounter.phase, Encounter.Phase.CLEARED, "encounter cleared")

	# Restarting rebuilds the encounter from data.
	encounter.start_encounter()
	await tree.physics_frame
	await tree.physics_frame
	equal(encounter.remaining_creatures(), 1, "restart respawns the roster")
	equal(encounter.phase, Encounter.Phase.RUNNING, "restart returns to running")
	equal(player.current_health(), 150.0, "restart heals Jeff")
	equal(player.global_position, Vector3(0.0, 0.0, 16.0), "restart returns Jeff to the start")
	equal(player.weapon_host.current_state().magazine, 30, "restart refills the rifle")

	# Reload completion has to reach the HUD on its own: no follow-up shot and
	# no weapon switch.
	var rifle_state := player.weapon_host.current_state()
	rifle_state.magazine = 12
	check(player.weapon_host.reload(), "reload starts")
	equal(encounter.hud.weapon_label.text, "RELOADING", "the HUD shows the reload")
	player.weapon_host.tick(2.0)
	equal(rifle_state.magazine, 30, "the magazine refills")
	equal(encounter.hud.weapon_label.text, "PARK RIFLE", "the HUD clears the reload by itself")

	# Close range: the shot converges on the crosshair rather than running
	# parallel to it from the camera, so a raptor at 2 m takes the hit.
	var close_raptor: Creature = encounter.roster()[0]
	close_raptor.set_physics_process(false)
	close_raptor.global_position = Vector3(0.0, 0.0, 14.0)
	close_raptor.rotation.y = 0.0
	await tree.physics_frame
	var muzzle := player.get_node("AimTarget") as Node3D
	var shot_line := player.weapon_host.aim_direction()
	var to_target := close_raptor.global_position + Vector3(0.0, 1.0, 0.0) - muzzle.global_position
	check(to_target.cross(shot_line).length() < 0.6, "the shot line passes through the raptor beside the camera axis")
	var close_health := close_raptor.remaining_health()
	player.weapon_host.current_state().tick(1.0)
	check(player.weapon_host.try_fire(), "a point-blank shot fires")
	await tree.physics_frame
	check(close_raptor.remaining_health() < close_health, "a 2 m shot damages the raptor")
	close_raptor.take_damage(1000.0)
	await tree.physics_frame
	# Killing the only raptor clears the encounter, so the next check needs a
	# fresh roster.
	encounter.start_encounter()
	await tree.physics_frame
	await tree.physics_frame

	# Hitscan pipeline: a shot in front of the camera damages the raptor, and
	# sustained fire kills it, which clears the encounter.
	var target_raptor: Creature = encounter.roster()[0]
	target_raptor.set_physics_process(false)
	# Line the raptor up with the over-the-shoulder camera offset (0.6 m).
	target_raptor.global_position = Vector3(0.6, 0.0, 8.0)
	await tree.physics_frame
	var hp_before := target_raptor.remaining_health()
	check(player.weapon_host.try_fire(), "the rifle fires")
	await tree.physics_frame
	check(target_raptor.remaining_health() < hp_before, "a shot damages the raptor")
	for i in range(10):
		player.weapon_host.current_state().tick(1.0)
		player.weapon_host.try_fire()
		if not target_raptor.is_alive():
			break
		await tree.physics_frame
	check(not target_raptor.is_alive(), "sustained fire kills the raptor")
	await tree.physics_frame
	equal(encounter.phase, Encounter.Phase.CLEARED, "killing the raptor clears the encounter")

	encounter.start_encounter()
	await tree.physics_frame
	await tree.physics_frame

	# Repeated restarts must not accumulate corpses or orphaned creature nodes.
	for round_index in range(3):
		var victim: Creature = encounter.roster()[0]
		victim.take_damage(1000.0)
		await tree.physics_frame
		equal(encounter.body_count(), 1, "round %d: the corpse is tracked" % round_index)
		encounter.start_encounter()
		await tree.physics_frame
		await tree.physics_frame
		equal(encounter.creature_node_count(), 1, "round %d: restart leaves one creature node" % round_index)
		equal(encounter.body_count(), 0, "round %d: restart clears the corpses" % round_index)
		equal(encounter.roster().size(), 1, "round %d: restart rebuilds the roster" % round_index)

	# Death schedules a respawn and the respawn restarts the encounter.
	player.take_damage(1000.0)
	await tree.physics_frame
	equal(encounter.phase, Encounter.Phase.RESPAWNING, "death starts the respawn timer")
	encounter._respawn_timer = 0.001
	await tree.physics_frame
	await tree.physics_frame
	equal(encounter.phase, Encounter.Phase.RUNNING, "respawn restarts the encounter")
	equal(player.current_health(), 150.0, "respawn restores health")
	check(player.is_alive(), "player can play again")

	_scene.queue_free()
	await tree.process_frame
	await tree.process_frame
