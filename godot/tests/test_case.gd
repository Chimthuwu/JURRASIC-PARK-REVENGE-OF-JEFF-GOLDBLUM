extends RefCounted
## Minimal assertion helper. Deliberately dependency-free: tests run through
## `gda script run res://tests/run_tests.gd` and report with a process status.

var suite_name := "suite"
var failures: Array[String] = []
var checks := 0


func check(condition: bool, message: String) -> void:
	checks += 1
	if not condition:
		failures.append(message)


func equal(actual: Variant, expected: Variant, message := "") -> void:
	check(actual == expected, "%s (expected %s, got %s)" % [message, str(expected), str(actual)])


func near(actual: float, expected: float, tolerance: float, message := "") -> void:
	check(absf(actual - expected) <= tolerance, "%s (expected %.3f +/- %.3f, got %.3f)" % [message, expected, tolerance, actual])


func greater(actual: float, threshold: float, message := "") -> void:
	check(actual > threshold, "%s (expected > %.3f, got %.3f)" % [message, threshold, actual])


func less_than(actual: float, threshold: float, message := "") -> void:
	check(actual < threshold, "%s (expected < %.3f, got %.3f)" % [message, threshold, actual])
