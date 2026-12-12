class_name CreatureSenses
extends Node3D
## Vision and hearing for a creature.
##
## Owns: nothing but the species reference and its own transform.
## Depends on: a CreatureSpecies resource and the physics world for line of sight.
## Failure cases: no species returns false rather than defaulting to a blind
## "always sees" answer; a missing target returns false.
##
## The node must be a child of the creature body so its basis is the creature's
## facing (model forward is -Z, Godot's convention).

@export var species: CreatureSpecies
## Height above the creature's origin that sight rays start from.
@export var eye_height := 1.1
## Physics layers that block sight (world geometry by default).
@export_flags_3d_physics var sight_blockers := 1

var target: Node3D


func forward() -> Vector3:
	var dir := -global_transform.basis.z
	dir.y = 0.0
	return dir.normalized()


func in_sight_range(point: Vector3) -> bool:
	if species == null:
		return false
	return _flat_distance(point) <= species.sight_range


func in_hearing_range(point: Vector3) -> bool:
	if species == null:
		return false
	return _flat_distance(point) <= species.hearing_range


## Full acquisition check: range, horizontal field of view, and an unobstructed ray.
func can_see(node: Node3D) -> bool:
	if species == null or node == null or not is_instance_valid(node):
		return false
	var point := aim_point(node)
	if _flat_distance(point) > species.sight_range:
		return false
	if not _within_field_of_view(point):
		return false
	return has_line_of_sight(node)


func _within_field_of_view(point: Vector3) -> bool:
	var to_point := Vector2(point.x - global_position.x, point.z - global_position.z)
	if to_point.length() < 0.05:
		return true
	var fwd := Vector2(forward().x, forward().z)
	if fwd.length() < 0.001:
		return true
	var angle := absf(rad_to_deg(fwd.angle_to(to_point.normalized())))
	return angle <= species.field_of_view_degrees * 0.5


func has_line_of_sight(node: Node3D) -> bool:
	var space := get_world_3d().direct_space_state
	if space == null:
		return true
	var from := global_position + Vector3(0.0, eye_height, 0.0)
	var to := aim_point(node)
	var query := PhysicsRayQueryParameters3D.create(from, to, sight_blockers)
	var exclude: Array[RID] = []
	var self_body := get_parent() as CollisionObject3D
	if self_body != null:
		exclude.append(self_body.get_rid())
	if node is CollisionObject3D:
		exclude.append((node as CollisionObject3D).get_rid())
	query.exclude = exclude
	return space.intersect_ray(query).is_empty()


## Ground-level clearance check for a leap arc: no world geometry on the way.
func has_clear_line_for_leap(from: Vector3, to: Vector3) -> bool:
	var space := get_world_3d().direct_space_state
	if space == null:
		return true
	var query := PhysicsRayQueryParameters3D.create(
		from + Vector3(0.0, eye_height, 0.0),
		to + Vector3(0.0, eye_height, 0.0),
		sight_blockers
	)
	var self_body := get_parent() as CollisionObject3D
	if self_body != null:
		query.exclude = [self_body.get_rid()]
	return space.intersect_ray(query).is_empty()


## Where a creature aims: a dedicated AimTarget marker when the target has one,
## otherwise chest height on the target's origin.
static func aim_point(node: Node3D) -> Vector3:
	var marker := node.get_node_or_null("AimTarget") as Node3D
	if marker != null:
		return marker.global_position
	return node.global_position + Vector3(0.0, 1.0, 0.0)


func _flat_distance(point: Vector3) -> float:
	var flat := Vector2(point.x - global_position.x, point.z - global_position.z)
	return flat.length()
