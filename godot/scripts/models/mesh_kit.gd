class_name MeshKit
extends RefCounted
## Small primitives-based model kit. Keeps every model in this project
## dependency-free (no imported art) while still reading as hand-painted
## low-poly rather than grey boxes.

static var _materials: Dictionary = {}


static func material(color: Color, roughness := 0.85, metallic := 0.0) -> StandardMaterial3D:
	var key := "%s|%.2f|%.2f" % [color.to_html(), roughness, metallic]
	if _materials.has(key):
		return _materials[key]
	var mat := StandardMaterial3D.new()
	mat.albedo_color = color
	mat.roughness = roughness
	mat.metallic = metallic
	_materials[key] = mat
	return mat


static func box(parent: Node3D, size: Vector3, color: Color, position := Vector3.ZERO, rotation := Vector3.ZERO) -> MeshInstance3D:
	var mesh := BoxMesh.new()
	mesh.size = size
	var instance := _add(parent, mesh, color)
	instance.position = position
	instance.rotation = rotation
	return instance


static func sphere(parent: Node3D, radius: float, color: Color, position := Vector3.ZERO, scale := Vector3.ONE, rings := 8, segments := 10) -> MeshInstance3D:
	var mesh := SphereMesh.new()
	mesh.radius = radius
	mesh.height = radius * 2.0
	mesh.radial_segments = segments
	mesh.rings = rings
	var instance := _add(parent, mesh, color)
	instance.position = position
	instance.scale = scale
	return instance


static func cylinder(parent: Node3D, top_radius: float, bottom_radius: float, height: float, color: Color, position := Vector3.ZERO, rotation := Vector3.ZERO, segments := 8) -> MeshInstance3D:
	var mesh := CylinderMesh.new()
	mesh.top_radius = top_radius
	mesh.bottom_radius = bottom_radius
	mesh.height = height
	mesh.radial_segments = segments
	var instance := _add(parent, mesh, color)
	instance.position = position
	instance.rotation = rotation
	return instance


static func capsule(parent: Node3D, radius: float, height: float, color: Color, position := Vector3.ZERO, rotation := Vector3.ZERO) -> MeshInstance3D:
	var mesh := CapsuleMesh.new()
	mesh.radius = radius
	mesh.height = height
	mesh.radial_segments = 8
	mesh.rings = 4
	var instance := _add(parent, mesh, color)
	instance.position = position
	instance.rotation = rotation
	return instance


static func cone(parent: Node3D, radius: float, height: float, color: Color, position := Vector3.ZERO, rotation := Vector3.ZERO, segments := 7) -> MeshInstance3D:
	return cylinder(parent, 0.0, radius, height, color, position, rotation, segments)


static func _add(parent: Node3D, mesh: Mesh, color: Color) -> MeshInstance3D:
	var instance := MeshInstance3D.new()
	instance.mesh = mesh
	instance.material_override = material(color)
	parent.add_child(instance)
	return instance
