class_name RaptorModel
extends Node3D
## Sleek 3.5 m velociraptor silhouette with a low head, stiff tail and
## film-inspired rust-and-cream banding. Model forward is -Z.

const BODY := Color(0.42, 0.33, 0.22)
const BELLY := Color(0.72, 0.63, 0.45)
const BAND := Color(0.28, 0.16, 0.1)
const CLAW := Color(0.1, 0.09, 0.08)
const EYE := Color(0.93, 0.72, 0.18)

var _body: Node3D
var _head: Node3D
var _tail: Array[Node3D] = []
var _hips: Array[Node3D] = []
var _knees: Array[Node3D] = []
var _arms: Array[Node3D] = []
var _stride := 0.0
var _breath := 0.0


func _ready() -> void:
	_build()


func _build() -> void:
	if _body != null:
		return
	_body = Node3D.new()
	_body.name = "Body"
	_body.position.y = 0.98
	add_child(_body)

	# A lean chest tapering to narrow hips, with the belly riding low.
	MeshKit.sphere(_body, 0.29, BODY, Vector3(0, 0.05, -0.28), Vector3(0.82, 0.8, 1.45), 7, 9)
	MeshKit.sphere(_body, 0.23, BODY, Vector3(0, 0.02, 0.32), Vector3(0.78, 0.78, 1.15), 7, 9)
	MeshKit.sphere(_body, 0.18, BELLY, Vector3(0, -0.14, -0.22), Vector3(0.85, 0.45, 1.4), 6, 8)
	for i in range(4):
		MeshKit.box(_body, Vector3(0.015, 0.18, 0.05), BAND, Vector3(0.0, 0.18, -0.55 + float(i) * 0.22))

	# Neck and head.
	var neck := Node3D.new()
	neck.position = Vector3(0, 0.12, -0.62)
	neck.rotation.x = -0.55
	_body.add_child(neck)
	MeshKit.cylinder(neck, 0.13, 0.17, 0.5, BODY, Vector3(0, 0.18, 0), Vector3.ZERO, 7)

	_head = Node3D.new()
	_head.position = Vector3(0, 0.42, -0.02)
	_head.rotation.x = 0.45
	neck.add_child(_head)
	MeshKit.sphere(_head, 0.16, BODY, Vector3(0, 0, 0), Vector3(0.85, 0.9, 1.0), 7, 8)
	MeshKit.box(_head, Vector3(0.16, 0.13, 0.42), BODY, Vector3(0, -0.02, -0.24))
	MeshKit.box(_head, Vector3(0.12, 0.05, 0.34), BELLY, Vector3(0, -0.07, -0.26))
	# Teeth and eyes.
	for side in [-1, 1]:
		MeshKit.box(_head, Vector3(0.015, 0.03, 0.03), CLAW, Vector3(0.055 * side, -0.08, -0.36))
		MeshKit.sphere(_head, 0.032, EYE, Vector3(0.075 * side, 0.045, -0.12))
	MeshKit.box(_head, Vector3(0.17, 0.02, 0.08), BAND, Vector3(0, 0.1, -0.12))
	# Small clawed forearms.
	for side in [-1, 1]:
		var arm := Node3D.new()
		arm.position = Vector3(0.16 * side, -0.08, -0.48)
		arm.rotation.x = 0.9
		_body.add_child(arm)
		MeshKit.cylinder(arm, 0.035, 0.04, 0.28, BODY, Vector3(0, -0.14, 0))
		MeshKit.cone(arm, 0.035, 0.12, CLAW, Vector3(0, -0.31, -0.02), Vector3(0.4, 0, 0))
		_arms.append(arm)

	# Tail: three tapering segments, the last whip-thin.
	var previous := _body
	var tail_lengths := [0.55, 0.5, 0.45]
	var tail_radii := [[0.16, 0.11], [0.11, 0.06], [0.06, 0.015]]
	for i in range(3):
		var segment := Node3D.new()
		segment.position = Vector3(0.0, 0.02, 0.5 if i == 0 else tail_lengths[i - 1])
		previous.add_child(segment)
		# Tapered segments read as a tail rather than a beam.
		MeshKit.cylinder(
			segment, tail_radii[i][1], tail_radii[i][0], tail_lengths[i], BODY,
			Vector3(0, 0, tail_lengths[i] * 0.5), Vector3(PI * 0.5, 0, 0), 7
		)
		if i == 0:
			MeshKit.box(segment, Vector3(0.2, 0.015, 0.1), BAND, Vector3(0, 0.13, 0.16))
		_tail.append(segment)
		previous = segment

	# Legs: digitigrade hip -> knee -> ankle -> three toes.
	for side in [-1, 1]:
		var hip := Node3D.new()
		hip.position = Vector3(0.13 * side, -0.1, 0.2)
		_body.add_child(hip)
		MeshKit.sphere(hip, 0.11, BODY, Vector3.ZERO, Vector3(0.8, 1.0, 1.15), 6, 8)
		MeshKit.cylinder(hip, 0.075, 0.055, 0.42, BODY, Vector3(0, -0.22, 0.02), Vector3(0.35, 0, 0))
		var knee := Node3D.new()
		knee.position = Vector3(0, -0.42, 0.1)
		hip.add_child(knee)
		MeshKit.cylinder(knee, 0.05, 0.04, 0.38, BODY, Vector3(0, -0.19, -0.04), Vector3(-0.5, 0, 0))
		MeshKit.box(knee, Vector3(0.09, 0.06, 0.24), BELLY, Vector3(0, -0.4, -0.13))
		for toe in [-1, 0, 1]:
			MeshKit.box(knee, Vector3(0.035, 0.045, 0.2), CLAW, Vector3(0.04 * toe, -0.42, -0.27), Vector3(0, 0.28 * toe, 0))
		_hips.append(hip)
		_knees.append(knee)


## Called every physics tick by Velociraptor._animate().
func animate(delta: float, params: Dictionary) -> void:
	if _body == null:
		return
	var speed: float = params.get("speed", 0.0)
	var moving: bool = params.get("moving", speed > 0.1)
	var moving_fraction := clampf(speed / 6.8, 0.0, 1.0)
	_stride += delta * (1.5 + moving_fraction * 12.0)
	_breath += delta * 2.0

	var swing := sin(_stride) * 0.75 * moving_fraction
	if _hips.size() == 2:
		_hips[0].rotation.x = swing
		_hips[1].rotation.x = -swing
	if _knees.size() == 2:
		_knees[0].rotation.x = maxf(0.0, -swing) * 0.9
		_knees[1].rotation.x = maxf(0.0, swing) * 0.9
	if _arms.size() == 2:
		_arms[0].rotation.x = 0.9 - swing * 0.3
		_arms[1].rotation.x = 0.9 + swing * 0.3

	var sway := sin(_stride * 0.5) * 0.18 * moving_fraction + sin(_breath * 0.6) * 0.03
	for i in range(_tail.size()):
		_tail[i].rotation.y = sway * (1.0 + float(i) * 0.6)
		_tail[i].rotation.x = 0.04 * float(i) - moving_fraction * 0.05

	var attack := float(params.get("attack_time", 0.0))
	var lunge := sin(clampf(attack, 0.0, 1.0) * PI) if params.get("attacking", false) else 0.0
	if params.get("leaping", false):
		lunge = 1.0
	_body.position.y = 0.98 + sin(_stride * 2.0) * 0.02 * moving_fraction
	_body.rotation.x = -0.12 * lunge
	if _head != null:
		_head.rotation.x = 0.45 + sin(_breath * 0.7) * 0.04 - lunge * 0.5
		_head.rotation.y = sin(_stride * 0.23) * 0.12 * (1.0 - moving_fraction)

	if params.get("dead", false):
		# Collapse is driven by the creature body; tuck the legs so it reads as a carcass.
		for hip in _hips:
			hip.rotation.x = 0.9
		if _head != null:
			_head.rotation.x = 0.9
