class_name WeaponModel
extends Node3D
## First-person viewmodel built from the weapon's data. Ammo and damage come
## from WeaponData; this only shows the silhouette.

var muzzle: Node3D
var _flash: MeshInstance3D
var _flash_light: OmniLight3D
var _recoil_offset := 0.0
var _recoil := 0.0


func build(data: WeaponData) -> void:
	for child in get_children():
		child.queue_free()
	var metal := Color(0.13, 0.14, 0.14)
	var wood := Color(0.32, 0.2, 0.11)
	var accent := Color(0.72, 0.23, 0.18) if data.kind == WeaponData.Kind.SHOTGUN else Color(0.2, 0.3, 0.22)

	if data.kind == WeaponData.Kind.RIFLE:
		MeshKit.box(self, Vector3(0.075, 0.09, 0.46), metal, Vector3(0, 0, -0.1))
		MeshKit.cylinder(self, 0.018, 0.018, 0.42, Color(0.09, 0.1, 0.1), Vector3(0, 0.01, -0.52), Vector3(PI * 0.5, 0, 0))
		MeshKit.box(self, Vector3(0.05, 0.16, 0.09), metal, Vector3(0, -0.1, 0.02))
		MeshKit.box(self, Vector3(0.055, 0.1, 0.26), wood, Vector3(0, -0.02, 0.22))
		MeshKit.box(self, Vector3(0.03, 0.06, 0.16), accent, Vector3(0, 0.02, 0.1))
		MeshKit.box(self, Vector3(0.02, 0.02, 0.1), metal, Vector3(0, 0.09, -0.2))
		muzzle = MeshKit.box(self, Vector3(0.04, 0.04, 0.06), metal, Vector3(0, 0.01, -0.7))
	else:
		MeshKit.box(self, Vector3(0.085, 0.1, 0.5), metal, Vector3(0, 0, -0.12))
		MeshKit.cylinder(self, 0.032, 0.032, 0.5, Color(0.1, 0.11, 0.11), Vector3(0, 0.03, -0.52), Vector3(PI * 0.5, 0, 0))
		MeshKit.cylinder(self, 0.026, 0.026, 0.42, Color(0.1, 0.11, 0.11), Vector3(0, -0.03, -0.5), Vector3(PI * 0.5, 0, 0))
		MeshKit.box(self, Vector3(0.065, 0.16, 0.1), metal, Vector3(0, -0.09, 0.02))
		MeshKit.box(self, Vector3(0.07, 0.12, 0.3), wood, Vector3(0, -0.01, 0.24))
		MeshKit.box(self, Vector3(0.09, 0.04, 0.12), accent, Vector3(0, -0.07, -0.36))
		muzzle = MeshKit.box(self, Vector3(0.05, 0.05, 0.06), metal, Vector3(0, 0.0, -0.78))

	_flash = MeshKit.sphere(self, 0.09, Color(1.0, 0.85, 0.4), Vector3(0, 0.0, -0.8), Vector3(1.0, 0.6, 1.6), 5, 6)
	_flash.visible = false
	_flash_light = OmniLight3D.new()
	_flash_light.light_color = Color(1.0, 0.8, 0.42)
	_flash_light.light_energy = 0.0
	_flash_light.omni_range = 7.0
	_flash_light.position = Vector3(0, 0, -0.75)
	add_child(_flash_light)


func flash() -> void:
	if _flash == null:
		return
	_flash.visible = true
	_flash_light.light_energy = 4.0
	_recoil = 0.09
	get_tree().create_timer(0.045).timeout.connect(_hide_flash)


func _hide_flash() -> void:
	if _flash != null:
		_flash.visible = false
	if _flash_light != null:
		_flash_light.light_energy = 0.0


func tick(delta: float) -> void:
	_recoil = maxf(0.0, _recoil - delta * 1.6)
	position.z = _recoil
	position.y = -_recoil * 0.15
