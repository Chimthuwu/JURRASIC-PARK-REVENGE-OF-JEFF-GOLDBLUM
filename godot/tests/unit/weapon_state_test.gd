extends "res://tests/test_case.gd"
## Rules under test: fire rate, magazine depletion, reload accounting, reserve
## cap and the shotgun's pellet payload. No scene tree needed.

var rifle: WeaponData
var shotgun: WeaponData


func run(_tree: SceneTree) -> void:
	suite_name = "weapon_state"
	rifle = load("res://data/weapons/rifle.tres") as WeaponData
	shotgun = load("res://data/weapons/shotgun.tres") as WeaponData
	_test_initial_state()
	_test_fire_rate()
	_test_magazine_and_reload()
	_test_reserve_cap()
	_test_empty_and_dry_reload()
	_test_shotgun_payload()
	await _tree.process_frame


func _test_initial_state() -> void:
	equal(rifle.display_name, "Park Rifle", "rifle name")
	equal(rifle.magazine_size, 30, "rifle magazine size")
	var state := WeaponState.new(rifle)
	equal(state.magazine, 30, "starts loaded")
	equal(state.reserve, 90, "starts with reserve")
	equal(state.data, rifle, "shares the data resource")


func _test_fire_rate() -> void:
	var state := WeaponState.new(rifle)
	check(state.can_fire(), "can fire when loaded")
	check(state.try_fire(), "first shot fires")
	equal(state.magazine, 29, "shot consumed")
	check(not state.try_fire(), "rate limit blocks an instant second shot")
	near(state.cooldown_remaining(), rifle.fire_interval(), 0.001, "cooldown set to fire interval")
	state.tick(rifle.fire_interval() + 0.001)
	check(state.can_fire(), "cooldown expires")
	check(state.try_fire(), "fires again after cooldown")


func _test_magazine_and_reload() -> void:
	var state := WeaponState.new(rifle)
	for i in range(rifle.magazine_size):
		state.tick(1.0)
		check(state.try_fire(), "shot %d fires" % i)
	equal(state.magazine, 0, "magazine empties")
	check(not state.can_fire(), "cannot fire an empty magazine")
	check(not state.try_fire(), "empty trigger pull is refused")

	check(state.begin_reload(), "reload starts with reserve ammo")
	check(state.is_reloading(), "reload flag set")
	check(not state.try_fire(), "cannot fire mid-reload")
	state.tick(rifle.reload_seconds * 0.5)
	near(state.reload_progress(), 0.5, 0.05, "reload progress at half")
	check(state.is_reloading(), "still reloading halfway")
	state.tick(rifle.reload_seconds * 0.5 + 0.01)
	equal(state.magazine, 30, "magazine refilled")
	equal(state.reserve, 60, "reserve reduced by the rounds loaded")
	check(not state.is_reloading(), "reload finishes")

	check(not state.begin_reload(), "a full magazine needs no reload")


func _test_reserve_cap() -> void:
	var state := WeaponState.new(rifle)
	var accepted := state.add_ammo(1000)
	equal(accepted, 150, "only the missing reserve is accepted")
	equal(state.reserve, 240, "reserve capped at maximum")
	equal(state.add_ammo(10), 0, "full reserve refuses more")


func _test_empty_and_dry_reload() -> void:
	var state := WeaponState.new(shotgun)
	state.magazine = 0
	state.reserve = 0
	check(not state.begin_reload(), "no reload with no reserve")
	state.reserve = 3
	check(state.begin_reload(), "reload with a partial reserve")
	state.finish_reload_immediately()
	equal(state.magazine, 3, "loads what is available")
	equal(state.reserve, 0, "reserve emptied")
	check(not state.begin_reload(), "cannot reload again")


func _test_shotgun_payload() -> void:
	equal(shotgun.pellets, 8, "eight pellets")
	near(shotgun.damage * shotgun.pellets, 19.2, 0.01, "close-range total")
	greater(shotgun.spread_degrees, 0.0, "shotgun has spread")
	near(shotgun.shots_per_second, 0.8, 0.001, "pump cadence preserved")
	equal(rifle.pellets, 1, "rifle is a single projectile")
	near(rifle.spread_degrees, 0.0, 0.001, "rifle has no spread")
