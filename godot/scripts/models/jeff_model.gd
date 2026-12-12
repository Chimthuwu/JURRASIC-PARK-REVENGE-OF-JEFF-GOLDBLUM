class_name JeffModel
extends Node3D
## A lanky Jeff caricature: glasses, curls, black shirt, pale trousers.
## The silhouette reads at a distance; the face is deliberately not a likeness.

const SHIRT := Color(0.09, 0.09, 0.11)
const SHIRT_LIGHT := Color(0.16, 0.16, 0.19)
const TROUSERS := Color(0.35, 0.33, 0.29)
const SKIN := Color(0.83, 0.66, 0.52)
const HAIR := Color(0.24, 0.16, 0.11)
const GLASS := Color(0.07, 0.09, 0.09)
const LENS := Color(0.35, 0.55, 0.58, 0.55)

var _hips: Node3D
var _torso: Node3D
var _head: Node3D
var _legs: Array[Node3D] = []
var _arms: Array[Node3D] = []
var _stride := 0.0


func _ready() -> void:
	_build()


func _build() -> void:
	if _hips != null:
		return
	_hips = Node3D.new()
	_hips.name = "Hips"
	_hips.position.y = 0.92
	add_child(_hips)

	# Legs: hip pivot -> thigh -> knee -> shin -> shoe.
	for side in [-1, 1]:
		var hip := Node3D.new()
		hip.position = Vector3(0.13 * side, 0.0, 0.0)
		_hips.add_child(hip)
		MeshKit.cylinder(hip, 0.085, 0.075, 0.44, TROUSERS, Vector3(0, -0.22, 0))
		var knee := Node3D.new()
		knee.position.y = -0.44
		hip.add_child(knee)
		MeshKit.cylinder(knee, 0.07, 0.06, 0.44, TROUSERS, Vector3(0, -0.22, 0))
		MeshKit.box(knee, Vector3(0.14, 0.1, 0.28), Color(0.13, 0.11, 0.1), Vector3(0, -0.47, -0.05))
		_legs.append(hip)

	_torso = Node3D.new()
	_torso.position.y = 0.05
	_hips.add_child(_torso)
	MeshKit.box(_torso, Vector3(0.34, 0.5, 0.22), SHIRT, Vector3(0, 0.25, 0))
	MeshKit.box(_torso, Vector3(0.36, 0.14, 0.24), SHIRT_LIGHT, Vector3(0, 0.48, 0))
	# Open collar and a thin chain, the only jewellery Jeff allows.
	MeshKit.box(_torso, Vector3(0.2, 0.08, 0.02), Color(0.02, 0.02, 0.03), Vector3(0, 0.46, -0.12))
	MeshKit.box(_torso, Vector3(0.03, 0.03, 0.02), Color(0.7, 0.65, 0.45), Vector3(0, 0.37, -0.135))

	for side in [-1, 1]:
		var shoulder := Node3D.new()
		shoulder.position = Vector3(0.2 * side, 0.46, 0.0)
		_torso.add_child(shoulder)
		MeshKit.sphere(shoulder, 0.09, SHIRT, Vector3.ZERO)
		MeshKit.cylinder(shoulder, 0.065, 0.055, 0.34, SHIRT, Vector3(0, -0.19, 0))
		var elbow := Node3D.new()
		elbow.position.y = -0.36
		shoulder.add_child(elbow)
		MeshKit.cylinder(elbow, 0.055, 0.045, 0.32, SKIN, Vector3(0, -0.17, 0))
		MeshKit.sphere(elbow, 0.06, SKIN, Vector3(0, -0.35, 0))
		_arms.append(shoulder)

	_head = Node3D.new()
	_head.name = "Head"
	_head.position = Vector3(0, 0.62, 0)
	_torso.add_child(_head)
	MeshKit.cylinder(_head, 0.055, 0.06, 0.12, SKIN, Vector3(0, -0.03, 0))
	MeshKit.sphere(_head, 0.115, SKIN, Vector3(0, 0.11, 0), Vector3(0.92, 1.1, 0.95))
	# Nose, brow and the goldblum mane. The face sits on -Z, the model's forward.
	MeshKit.box(_head, Vector3(0.045, 0.06, 0.06), SKIN, Vector3(0, 0.1, -0.11))
	MeshKit.box(_head, Vector3(0.2, 0.02, 0.02), GLASS, Vector3(0, 0.155, -0.1))
	for i in range(7):
		var angle := TAU * float(i) / 7.0
		MeshKit.sphere(_head, 0.055, HAIR, Vector3(cos(angle) * 0.09, 0.2 + sin(angle * 2.0) * 0.03, sin(angle) * 0.08), Vector3.ONE, 6, 8)
	MeshKit.sphere(_head, 0.1, HAIR, Vector3(0, 0.22, 0.0), Vector3(1.05, 0.8, 1.05))
	# Glasses: two dark lenses with a bridge.
	for side in [-1, 1]:
		MeshKit.box(_head, Vector3(0.075, 0.05, 0.015), LENS, Vector3(0.05 * side, 0.115, -0.113))
		MeshKit.box(_head, Vector3(0.08, 0.008, 0.012), GLASS, Vector3(0.05 * side, 0.14, -0.115))
		MeshKit.box(_head, Vector3(0.008, 0.045, 0.012), GLASS, Vector3(0.088 * side, 0.115, -0.115))
	MeshKit.box(_head, Vector3(0.026, 0.008, 0.008), GLASS, Vector3(0, 0.115, -0.12))


## Walk cycle and stance. `speed_fraction` is 0..1 of sprint speed.
func animate(delta: float, speed_fraction: float, aiming: bool, first_person: bool) -> void:
	if _hips == null:
		return
	_stride += delta * (2.0 + speed_fraction * 9.0)
	var swing := sin(_stride) * 0.55 * speed_fraction
	if _legs.size() == 2:
		_legs[0].rotation.x = swing
		_legs[1].rotation.x = -swing
	if _arms.size() == 2:
		if aiming:
			_arms[0].rotation.x = -1.25
			_arms[1].rotation.x = -1.15
			_arms[0].rotation.z = 0.1
			_arms[1].rotation.z = -0.1
		else:
			_arms[0].rotation.x = -swing * 0.8
			_arms[1].rotation.x = swing * 0.8
			_arms[0].rotation.z = 0.08
			_arms[1].rotation.z = -0.08
	_torso.position.y = 0.05 + absf(sin(_stride)) * 0.025 * speed_fraction
	if _head != null:
		_head.rotation.y = sin(_stride * 0.35) * 0.08
