extends "res://tests/test_case.gd"
## Rules under test: damage accounting, clamping, one death signal, heal cap,
## no healing the dead, reset restores the full pool.


var _created: Array[Health] = []


func run(tree: SceneTree) -> void:
	suite_name = "health"
	_test_damage_accounting()
	_test_death_once()
	_test_heal_rules()
	_test_reset()
	for health in _created:
		health.free()
	_created.clear()
	await tree.process_frame


func _make(max_hp: float) -> Health:
	var health := Health.new()
	health.max_health = max_hp
	health.reset()
	_created.append(health)
	return health


func _test_damage_accounting() -> void:
	var health := _make(150.0)
	equal(health.take_damage(40.0), 40.0, "damage applied")
	equal(health.current, 110.0, "hit points reduced")
	equal(health.take_damage(0.0), 0.0, "zero damage ignored")
	equal(health.take_damage(-5.0), 0.0, "negative damage ignored")
	equal(health.take_damage(500.0), 110.0, "overkill reports only what was left")
	equal(health.current, 0.0, "hit points clamp at zero")


func _test_death_once() -> void:
	var health := _make(60.0)
	var deaths := [0]
	health.died.connect(func() -> void: deaths[0] += 1)
	health.take_damage(30.0)
	check(not health.is_dead, "survives a non-lethal hit")
	health.take_damage(30.0)
	check(health.is_dead, "dies at zero")
	health.take_damage(30.0)
	equal(deaths[0], 1, "death signal fires once")
	equal(health.take_damage(1.0), 0.0, "dead bodies take no damage")


func _test_heal_rules() -> void:
	var health := _make(150.0)
	health.take_damage(100.0)
	equal(health.heal(30.0), 30.0, "heals what was missing")
	equal(health.current, 80.0, "heal applied")
	equal(health.heal(500.0), 70.0, "heal stops at maximum")
	equal(health.current, 150.0, "capped at maximum")
	health.take_damage(200.0)
	equal(health.heal(50.0), 0.0, "cannot heal the dead")


func _test_reset() -> void:
	var health := _make(150.0)
	health.take_damage(150.0)
	check(health.is_dead, "dead before reset")
	health.reset()
	check(not health.is_dead, "reset revives")
	equal(health.current, 150.0, "reset restores the pool")
