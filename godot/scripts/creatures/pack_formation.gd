class_name PackFormation
extends RefCounted
## Pure geometry for a hunting pack: angular slots around the target and a
## separation push for creatures that get too close.
##
## No nodes and no physics, so the formation rules are unit-testable and the
## same numbers drive the game.

## Even angular slot around the target. Angles follow the world-space helpers
## used elsewhere (0 = +Z, a quarter turn = +X), so a slot angle of 0 is in
## front of a target facing angle 0.
static func slot_angle(index: int, count: int) -> float:
	var size := maxi(count, 1)
	return TAU * float(posmod(index, size)) / float(size)


## The point a pack member wants to occupy near its target. `fan` squeezes the
## whole formation towards the target's facing for an opening frontal beat while
## keeping every slot distinct (they never collapse onto one point).
static func slot_position(
	target_position: Vector3,
	target_facing: float,
	radius: float,
	index: int,
	count: int,
	fan := 1.0
) -> Vector3:
	var angle := target_facing + slot_angle(index, count) * clampf(fan, 0.05, 1.0)
	return target_position + Vector3(sin(angle), 0.0, cos(angle)) * radius


## Unit vector pushing `origin` away from nearby `others`, or ZERO when nobody is
## inside `radius`. Overlapping bodies get a deterministic sideways push so a
## pair always splits in the same direction.
static func separation_offset(origin: Vector3, others: Array[Vector3], radius: float) -> Vector3:
	if radius <= 0.0:
		return Vector3.ZERO
	var push := Vector3.ZERO
	for other in others:
		var away := origin - other
		away.y = 0.0
		var distance := away.length()
		if distance < 0.001:
			push += Vector3(1.0, 0.0, 0.0) * 0.5
			continue
		if distance >= radius:
			continue
		push += (away / distance) * (1.0 - distance / radius)
	if push.length() < 0.001:
		return Vector3.ZERO
	return push.normalized()
