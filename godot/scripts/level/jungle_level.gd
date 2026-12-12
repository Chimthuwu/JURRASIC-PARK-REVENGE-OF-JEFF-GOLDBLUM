class_name JungleLevel
extends Node3D
## The vertical-slice island clearing: ground, a ruined wall, boulders, a fallen
## log, palm jungle and fog. It also publishes the ObstacleGrid that creatures
## route with — geometry and navigation come from the same builder so they
## cannot drift apart.
##
## Owns: scenery, colliders, the obstacle grid.
## Depends on: nothing outside MeshKit and ObstacleGrid.
## Failure cases: seeded generation is deterministic; obstacles large enough to
## seal the clearing are avoided by keeping them apart from spawn points.

const GRASS := Color(0.13, 0.31, 0.18)
const GRASS_DARK := Color(0.09, 0.22, 0.13)
const DIRT := Color(0.48, 0.4, 0.28)
const STONE := Color(0.44, 0.43, 0.39)
const STONE_DARK := Color(0.3, 0.31, 0.28)
const TRUNK := Color(0.34, 0.26, 0.17)
const LEAF := Color(0.22, 0.48, 0.26)
const LEAF_LIGHT := Color(0.42, 0.63, 0.34)

@export var world_seed := 1993
@export var jungle_radius := 19.0

var grid: ObstacleGrid

var _rng := RandomNumberGenerator.new()


func _ready() -> void:
	_rng.seed = world_seed
	# The region covers the whole planted jungle (palms reach ~46 m out), so every
	# collidable trunk has a cell of its own; anything outside is not walkable.
	grid = ObstacleGrid.new(Rect2(-50.0, -50.0, 100.0, 100.0), 1.0)
	_build_lighting()
	_build_ground()
	_build_ruins()
	_build_rocks()
	_build_jungle()
	_build_understory()


func get_grid() -> ObstacleGrid:
	return grid


func _build_lighting() -> void:
	var environment := Environment.new()
	environment.background_mode = Environment.BG_SKY
	var sky := Sky.new()
	var sky_material := ProceduralSkyMaterial.new()
	sky_material.sky_top_color = Color(0.2, 0.38, 0.5)
	sky_material.sky_horizon_color = Color(0.72, 0.74, 0.63)
	sky_material.ground_bottom_color = Color(0.08, 0.14, 0.09)
	sky_material.ground_horizon_color = Color(0.5, 0.52, 0.4)
	sky.sky_material = sky_material
	environment.sky = sky
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	environment.ambient_light_energy = 0.6
	environment.fog_enabled = true
	environment.fog_light_color = Color(0.42, 0.55, 0.44)
	environment.fog_density = 0.008
	environment.fog_sky_affect = 0.35
	environment.tonemap_mode = Environment.TONE_MAPPER_FILMIC

	var world_environment := WorldEnvironment.new()
	world_environment.name = "WorldEnvironment"
	world_environment.environment = environment
	add_child(world_environment)

	var sun := DirectionalLight3D.new()
	sun.name = "Sun"
	sun.rotation_degrees = Vector3(-46.0, -38.0, 0.0)
	sun.light_color = Color(1.0, 0.9, 0.72)
	sun.light_energy = 1.35
	sun.shadow_enabled = true
	sun.directional_shadow_max_distance = 70.0
	add_child(sun)


func _build_ground() -> void:
	var ground := StaticBody3D.new()
	ground.name = "Ground"
	var collision := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = Vector3(160.0, 2.0, 160.0)
	collision.shape = box
	collision.position.y = -1.0
	ground.add_child(collision)
	add_child(ground)

	var grass := MeshInstance3D.new()
	var plane := PlaneMesh.new()
	plane.size = Vector2(160.0, 160.0)
	grass.mesh = plane
	var grass_material := MeshKit.material(GRASS, 0.95)
	grass.material_override = grass_material
	ground.add_child(grass)

	# The overgrown service road running north through the clearing.
	var road := MeshInstance3D.new()
	var road_plane := PlaneMesh.new()
	road_plane.size = Vector2(8.5, 92.0)
	road.mesh = road_plane
	road.position = Vector3(1.5, 0.02, 0.0)
	road.material_override = MeshKit.material(DIRT, 0.95)
	ground.add_child(road)

	# Mottled grass patches so the ground is not one flat colour.
	for i in range(26):
		var patch := MeshInstance3D.new()
		var patch_plane := PlaneMesh.new()
		var patch_size := _rng.randf_range(3.0, 9.0)
		patch_plane.size = Vector2(patch_size, patch_size)
		patch.mesh = patch_plane
		patch.position = Vector3(_rng.randf_range(-34.0, 34.0), 0.03, _rng.randf_range(-30.0, 30.0))
		patch.material_override = MeshKit.material(GRASS_DARK if i % 2 == 0 else LEAF, 1.0)
		ground.add_child(patch)


func _build_ruins() -> void:
	# The fallen paddock wall: the reason a raptor has to route around to reach Jeff.
	_add_obstacle_box(Vector3(6.0, 2.8, 0.7), Vector3(-5.0, 0.0, -7.0), STONE)
	_add_obstacle_box(Vector3(1.0, 3.2, 1.0), Vector3(-8.4, 0.0, -7.0), STONE_DARK)
	_add_obstacle_box(Vector3(2.2, 0.7, 1.3), Vector3(-1.6, 0.0, -7.2), STONE_DARK)
	_add_obstacle_box(Vector3(1.4, 1.6, 1.4), Vector3(5.0, 0.0, -6.2), STONE)
	# Moss on the wall cap.
	MeshKit.box(self, Vector3(6.0, 0.12, 0.75), Color(0.24, 0.36, 0.2), Vector3(-5.0, 2.84, -7.0))

	# A rusted park sign by the road — identity, not gameplay.
	var post := Vector3(4.2, 0.0, 9.5)
	MeshKit.box(self, Vector3(0.14, 2.2, 0.14), TRUNK, post + Vector3(0, 1.1, 0))
	MeshKit.box(self, Vector3(2.3, 0.8, 0.09), Color(0.7, 0.23, 0.18), post + Vector3(0, 2.0, 0))
	MeshKit.box(self, Vector3(2.1, 0.09, 0.06), Color(0.91, 0.89, 0.82), post + Vector3(0, 2.03, -0.01))


func _build_rocks() -> void:
	_add_obstacle_box(Vector3(4.2, 2.1, 3.8), Vector3(-9.0, 0.0, 3.0), STONE)
	_add_obstacle_box(Vector3(2.6, 1.4, 2.4), Vector3(-10.6, 0.0, 5.4), STONE_DARK)
	_add_obstacle_box(Vector3(6.0, 0.85, 1.1), Vector3(8.0, 0.0, 4.0), TRUNK, Vector3(0, 0, 3.0))
	_add_obstacle_box(Vector3(3.0, 1.8, 2.8), Vector3(13.0, 0.0, -9.0), STONE)
	_add_obstacle_box(Vector3(3.6, 2.4, 3.2), Vector3(-16.0, 0.0, -16.0), STONE_DARK)
	# Shallow boulder the player can see over but not walk through.
	_add_obstacle_box(Vector3(2.4, 1.1, 2.0), Vector3(-2.0, 0.0, 8.0), STONE)


func _build_jungle() -> void:
	# Palms form a ring around the clearing; the arena itself stays open.
	var placed := 0
	var attempts := 0
	while placed < 52 and attempts < 400:
		attempts += 1
		var angle := _rng.randf_range(0.0, TAU)
		var radius := _rng.randf_range(jungle_radius, 32.0)
		var point := Vector3(cos(angle) * radius, 0.0, sin(angle) * radius)
		if not _is_clear_of_spawns(point):
			continue
		_add_palm(point, _rng.randf_range(0.85, 1.35), angle)
		placed += 1

	# A second, denser band further out to close the horizon.
	for i in range(46):
		var angle := _rng.randf_range(0.0, TAU)
		var radius := _rng.randf_range(32.0, 46.0)
		_add_palm(Vector3(cos(angle) * radius, 0.0, sin(angle) * radius), _rng.randf_range(1.0, 1.6), angle)


func _add_palm(base: Vector3, scale: float, angle: float) -> void:
	var trunk := StaticBody3D.new()
	trunk.position = base
	var shape := CollisionShape3D.new()
	var cylinder := CylinderShape3D.new()
	cylinder.radius = 0.35 * scale
	cylinder.height = 4.2 * scale
	shape.shape = cylinder
	shape.position.y = 2.1 * scale
	trunk.add_child(shape)
	add_child(trunk)

	var lean := Vector3(cos(angle * 0.7) * 0.12, 0.0, sin(angle * 0.7) * 0.12)
	MeshKit.cylinder(trunk, 0.17 * scale, 0.32 * scale, 4.4 * scale, TRUNK, Vector3(0, 2.2 * scale, 0), lean)

	# A crown of drooping fronds: each one pivots at the crown and sweeps down,
	# which reads as a palm instead of a stack of planks.
	var crown := Node3D.new()
	crown.position.y = 4.25 * scale
	trunk.add_child(crown)
	MeshKit.sphere(crown, 0.28 * scale, LEAF, Vector3.ZERO, Vector3(1.1, 0.6, 1.1), 5, 7)
	for i in range(8):
		var frond_angle := TAU * float(i) / 8.0 + angle
		var pivot := Node3D.new()
		pivot.rotation = Vector3(0.72 + 0.16 * float(i % 2), frond_angle, 0.0)
		crown.add_child(pivot)
		MeshKit.box(
			pivot,
			Vector3(0.3 * scale, 0.04, 2.1 * scale),
			LEAF_LIGHT if i % 2 == 0 else LEAF,
			Vector3(0, 0, 1.05 * scale)
		)
	# Every palm is solid and every solid palm is in the nav grid: the trunk ring
	# used to be invisible to pathing, so creatures would walk through the trunks.
	grid.add_obstacle(Rect2(base.x - 0.6, base.z - 0.6, 1.2, 1.2), 0.5)


func _build_understory() -> void:
	var fern_mesh := CylinderMesh.new()
	fern_mesh.top_radius = 0.0
	fern_mesh.bottom_radius = 0.85
	fern_mesh.height = 0.5
	fern_mesh.radial_segments = 6
	var multimesh := MultiMesh.new()
	multimesh.transform_format = MultiMesh.TRANSFORM_3D
	multimesh.mesh = fern_mesh
	multimesh.instance_count = 420
	for i in range(multimesh.instance_count):
		var angle := _rng.randf_range(0.0, TAU)
		var radius := _rng.randf_range(3.0, 34.0)
		var point := Vector3(cos(angle) * radius, _rng.randf_range(0.1, 0.35), sin(angle) * radius)
		var basis := Basis(Vector3.UP, _rng.randf_range(0.0, TAU)).scaled(Vector3.ONE * _rng.randf_range(0.6, 1.5))
		multimesh.set_instance_transform(i, Transform3D(basis, point))
	var ferns := MultiMeshInstance3D.new()
	ferns.name = "Understory"
	ferns.multimesh = multimesh
	ferns.material_override = MeshKit.material(LEAF, 1.0)
	add_child(ferns)


func _is_clear_of_spawns(point: Vector3) -> bool:
	var blocked_points := [Vector3(0, 0, 16), Vector3(-9, 0, -10), Vector3(6, 0, 8), Vector3(9, 0, 2), Vector3(-6, 0, 12)]
	for other in blocked_points:
		if Vector2(point.x - other.x, point.z - other.z).length() < 5.0:
			return false
	return true


func _add_obstacle_box(size: Vector3, base: Vector3, color: Color, rotation := Vector3.ZERO) -> void:
	var body := StaticBody3D.new()
	body.position = base + Vector3(0.0, size.y * 0.5, 0.0)
	body.rotation = rotation
	var shape := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = size
	shape.shape = box
	body.add_child(shape)
	add_child(body)
	MeshKit.box(body, size, color)
	grid.add_obstacle(Rect2(base.x - size.x * 0.5, base.z - size.z * 0.5, size.x, size.z), 0.55)
