extends SceneTree
## Headless test entry point:
##   gda script run res://tests/run_tests.gd --project godot
## Exits 0 only when every suite passes.

const SUITES := [
	"res://tests/unit/weapon_state_test.gd",
	"res://tests/unit/health_test.gd",
	"res://tests/unit/obstacle_grid_test.gd",
	"res://tests/unit/navigation_test.gd",
	"res://tests/unit/pack_formation_test.gd",
	"res://tests/physics/senses_test.gd",
	"res://tests/physics/territory_test.gd",
	"res://tests/physics/leap_test.gd",
	"res://tests/physics/jungle_nav_test.gd",
	"res://tests/physics/pickup_test.gd",
	"res://tests/physics/player_input_test.gd",
	"res://tests/physics/pack_test.gd",
	"res://tests/encounter_test.gd",
]


func _initialize() -> void:
	_run.call_deferred()


func _run() -> void:
	await process_frame
	var total_checks := 0
	var total_failures := 0
	var suites_run := 0

	for path in SUITES:
		var script := load(path) as GDScript
		# A suite with a parse error loads as a script that cannot be
		# instantiated; without this guard the run dies mid-suite and never
		# reaches quit(), which turns a failure into a timeout.
		if script == null or not script.can_instantiate():
			print("SUITE FAILED TO LOAD: %s" % path)
			total_failures += 1
			continue
		var test: RefCounted = script.new()
		await test.run(self)
		suites_run += 1
		total_checks += test.checks
		total_failures += test.failures.size()
		if test.failures.is_empty():
			print("PASS  %-18s %3d checks" % [test.suite_name, test.checks])
		else:
			print("FAIL  %-18s %3d checks, %d failed" % [test.suite_name, test.checks, test.failures.size()])
			for failure in test.failures:
				print("        - %s" % failure)

	print("")
	print("RESULT: %d suites, %d checks, %d failures" % [suites_run, total_checks, total_failures])
	if total_failures > 0:
		print("TESTS FAILED")
		quit(1)
		return
	print("TESTS PASSED")
	quit(0)
