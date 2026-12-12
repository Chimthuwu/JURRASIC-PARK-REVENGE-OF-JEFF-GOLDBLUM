class_name Hud
extends CanvasLayer
## Park-control HUD: health, weapon and ammo, objective, interaction prompt,
## subtitles, and the death/victory card. Passive display only — it owns no
## gameplay state and reads the player through signals and accessors.

const BONE := Color(0.91, 0.886, 0.816)
const AMBER := Color(0.949, 0.694, 0.204)
const PARK_RED := Color(0.698, 0.227, 0.18)
const DEEP_GREEN := Color(0.043, 0.164, 0.11, 0.86)

@onready var objective_label: Label = $Root/ObjectivePanel/Box/ObjectiveLabel
@onready var objective_title: Label = $Root/ObjectivePanel/Box/ObjectiveTitle
@onready var health_bar: ProgressBar = $Root/HealthPanel/HealthBar
@onready var health_label: Label = $Root/HealthPanel/HealthLabel
@onready var name_label: Label = $Root/HealthPanel/NameLabel
@onready var ammo_label: Label = $Root/AmmoPanel/AmmoLabel
@onready var weapon_label: Label = $Root/AmmoPanel/WeaponLabel
@onready var prompt_label: Label = $Root/PromptLabel
@onready var subtitle_label: Label = $Root/SubtitleLabel
@onready var card: PanelContainer = $Root/Card
@onready var card_title: Label = $Root/Card/Box/CardTitle
@onready var card_body: Label = $Root/Card/Box/CardBody
@onready var card_hint: Label = $Root/Card/Box/CardHint
@onready var damage_overlay: ColorRect = $Root/DamageOverlay
@onready var crosshair: Control = $Root/Crosshair

var _player: Player
var _damage_alpha := 0.0
var _subtitle_time := 0.0


func _ready() -> void:
	_apply_style()
	hide_card()
	set_prompt("")
	subtitle_label.text = ""


func bind(player: Player) -> void:
	_player = player
	player.health_changed.connect(_on_health_changed)
	player.damaged.connect(_on_damaged)
	player.ammo_changed.connect(_on_ammo_changed)
	player.weapon_changed.connect(_on_weapon_changed)
	player.prompt_changed.connect(set_prompt)
	player.view_changed.connect(_on_view_changed)
	_on_health_changed(player.health.current, player.health.max_health)
	if player.weapon_host != null and player.weapon_host.current_data() != null:
		_on_weapon_changed(
			player.weapon_host.current_data(),
			player.weapon_host.current_state().magazine,
			player.weapon_host.current_state().reserve
		)


func _process(delta: float) -> void:
	if _damage_alpha > 0.0:
		_damage_alpha = maxf(0.0, _damage_alpha - delta * 1.6)
		damage_overlay.color = Color(PARK_RED.r, PARK_RED.g, PARK_RED.b, _damage_alpha * 0.45)
	if _subtitle_time > 0.0:
		_subtitle_time = maxf(0.0, _subtitle_time - delta)
		if _subtitle_time == 0.0:
			subtitle_label.text = ""


func set_objective(text: String) -> void:
	objective_label.text = text


func set_prompt(text: String) -> void:
	prompt_label.text = text
	prompt_label.visible = text != ""


func say(text: String, seconds := 3.5) -> void:
	subtitle_label.text = text
	_subtitle_time = seconds


func show_card(title: String, body: String, hint: String) -> void:
	card_title.text = title
	card_body.text = body
	card_hint.text = hint
	card.visible = true
	crosshair.visible = false


func hide_card() -> void:
	card.visible = false
	crosshair.visible = true


func _on_health_changed(current: float, maximum: float) -> void:
	health_bar.max_value = maximum
	health_bar.value = current
	health_label.text = "%d / %d" % [roundi(current), roundi(maximum)]
	var low := current / maxf(maximum, 1.0) < 0.3
	health_label.add_theme_color_override("font_color", PARK_RED if low else BONE)


func _on_damaged(_amount: float) -> void:
	_damage_alpha = 1.0


func _on_ammo_changed(_weapon_id: StringName, magazine: int, reserve: int) -> void:
	ammo_label.text = "%d  /  %d" % [magazine, reserve]
	if _player != null and _player.weapon_host != null and _player.weapon_host.is_reloading():
		weapon_label.text = "RELOADING"
	else:
		weapon_label.text = _player.weapon_host.current_data().display_name.to_upper() if _player != null and _player.weapon_host.current_data() != null else ""


func _on_weapon_changed(data: WeaponData, magazine: int, reserve: int) -> void:
	weapon_label.text = data.display_name.to_upper()
	_on_ammo_changed(data.id, magazine, reserve)


func _on_view_changed(first_person: bool) -> void:
	# The crosshair stays; only the viewmodel changes. Kept for future reticles.
	crosshair.modulate = Color(1, 1, 1, 1.0 if first_person else 0.75)


func _apply_style() -> void:
	name_label.add_theme_font_size_override("font_size", 13)
	name_label.add_theme_color_override("font_color", AMBER)
	name_label.text = "JEFF GOLDBLUM"

	health_label.add_theme_font_size_override("font_size", 18)
	health_label.add_theme_color_override("font_color", BONE)

	var bar_background := StyleBoxFlat.new()
	bar_background.bg_color = Color(0.03, 0.07, 0.05, 0.85)
	bar_background.border_color = Color(0.55, 0.52, 0.42, 0.7)
	bar_background.set_border_width_all(1)
	bar_background.set_corner_radius_all(2)
	var bar_fill := StyleBoxFlat.new()
	bar_fill.bg_color = PARK_RED
	bar_fill.set_corner_radius_all(1)
	health_bar.add_theme_stylebox_override("background", bar_background)
	health_bar.add_theme_stylebox_override("fill", bar_fill)
	health_bar.show_percentage = false

	weapon_label.add_theme_font_size_override("font_size", 14)
	weapon_label.add_theme_color_override("font_color", AMBER)
	weapon_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	ammo_label.add_theme_font_size_override("font_size", 30)
	ammo_label.add_theme_color_override("font_color", BONE)
	ammo_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT

	objective_title.add_theme_font_size_override("font_size", 12)
	objective_title.add_theme_color_override("font_color", AMBER)
	objective_title.text = "PARK CONTROL"
	objective_label.add_theme_font_size_override("font_size", 17)
	objective_label.add_theme_color_override("font_color", BONE)
	objective_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER

	var objective_panel := $Root/ObjectivePanel as PanelContainer
	var panel_style := StyleBoxFlat.new()
	panel_style.bg_color = DEEP_GREEN
	panel_style.border_color = Color(0.55, 0.52, 0.42, 0.55)
	panel_style.set_border_width_all(1)
	panel_style.set_corner_radius_all(3)
	panel_style.content_margin_left = 18
	panel_style.content_margin_right = 18
	panel_style.content_margin_top = 8
	panel_style.content_margin_bottom = 8
	objective_panel.add_theme_stylebox_override("panel", panel_style)

	var card_style := panel_style.duplicate() as StyleBoxFlat
	card_style.bg_color = Color(0.03, 0.1, 0.07, 0.95)
	card_style.content_margin_left = 32
	card_style.content_margin_right = 32
	card_style.content_margin_top = 24
	card_style.content_margin_bottom = 24
	card.add_theme_stylebox_override("panel", card_style)
	card_title.add_theme_font_size_override("font_size", 34)
	card_title.add_theme_color_override("font_color", AMBER)
	card_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	card_body.add_theme_font_size_override("font_size", 18)
	card_body.add_theme_color_override("font_color", BONE)
	card_body.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	card_hint.add_theme_font_size_override("font_size", 14)
	card_hint.add_theme_color_override("font_color", Color(0.72, 0.68, 0.58))
	card_hint.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER

	prompt_label.add_theme_font_size_override("font_size", 18)
	prompt_label.add_theme_color_override("font_color", BONE)
	subtitle_label.add_theme_font_size_override("font_size", 20)
	subtitle_label.add_theme_color_override("font_color", Color(0.94, 0.91, 0.84))
	subtitle_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
