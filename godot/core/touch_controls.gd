extends Control
## On-screen joystick for touch devices (floating, left 45% of the screen). Look-drag is handled by Player.
## Reads `move` (x right, y forward, -1..1) and `run`.
## Two round buttons on the right: Lompat (jump, take_jump()) and Lari (toggles `run_lock`), drawn here so a press
## on them never turns into a camera drag.

const R := 60.0
const BTN_R := 34.0

var move := Vector2.ZERO
var run := false
var run_lock := false
var _jump := false
var _id := -1
var _origin := Vector2.ZERO
var _knob := Vector2.ZERO


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_preset(Control.PRESET_FULL_RECT)


## Returns true when the event belongs to the joystick (so Player does not also use it for look).
func handle(e: InputEvent) -> bool:
	var vp := get_viewport_rect().size
	if e is InputEventScreenTouch and e.pressed and _shown:
		if e.position.distance_to(_jump_c(vp)) < BTN_R + 8.0:
			_jump = true
			return true
		if e.position.distance_to(_run_c(vp)) < BTN_R + 8.0:
			run_lock = not run_lock
			queue_redraw()
			return true
	if e is InputEventScreenTouch:
		if e.pressed and _id == -1 and e.position.x < vp.x * 0.45 and e.position.y > vp.y * 0.3:
			_id = e.index
			_origin = e.position
			_update(e.position)
			return true
		if not e.pressed and e.index == _id:
			_id = -1
			move = Vector2.ZERO
			run = false
			_knob = Vector2.ZERO
			queue_redraw()
			return true
	elif e is InputEventScreenDrag and e.index == _id:
		_update(e.position)
		return true
	return false


func _update(p: Vector2) -> void:
	var d := (p - _origin).limit_length(R)
	_knob = d
	move = Vector2(d.x, -d.y) / R
	run = d.length() > R * 0.9
	queue_redraw()


## true once per press of Lompat
func take_jump() -> bool:
	var j := _jump
	_jump = false
	return j


func _jump_c(vp: Vector2) -> Vector2:
	return Vector2(vp.x - 62, vp.y - 150)   # above the Telefon button, below the minimap


func _run_c(vp: Vector2) -> Vector2:
	return Vector2(vp.x - 150, vp.y - 70)   # left of the Telefon button


## buttons only while the child can move (not in cutscenes, dialogs or panels)
func _can_act() -> bool:
	return Game.started and Game.player != null and not Game.player.frozen and not UI.modal_open


func _process(_dt: float) -> void:
	if Game.is_touch and _can_act() != _shown:
		_shown = _can_act()
		queue_redraw()


var _shown := false


func _draw() -> void:
	if not Game.is_touch:
		return
	var vp := get_viewport_rect().size
	if _shown:
		var f := get_theme_default_font()
		for b in [[_jump_c(vp), "Lompat", false], [_run_c(vp), "Lari", run_lock]]:
			var c: Vector2 = b[0]
			draw_circle(c, BTN_R, Color("E0A03C") if b[2] else Color(0.05, 0.1, 0.2, 0.55))
			draw_arc(c, BTN_R, 0, TAU, 40, Color(1, 1, 1, 0.7), 3.0)
			var w := f.get_string_size(b[1], HORIZONTAL_ALIGNMENT_LEFT, -1, 13).x
			draw_string(f, c + Vector2(-w / 2.0, 5), b[1], HORIZONTAL_ALIGNMENT_LEFT, -1, 13, Color("0E1A33") if b[2] else Color.WHITE)
	if not _shown:
		return  # dialogue / panels / cutscenes: you can't walk, so don't draw a stick under the card (playtest Dec 10)
	var c := _origin if _id != -1 else Vector2(130, vp.y - 130)
	draw_circle(c, R, Color(1, 1, 1, 0.18))
	draw_arc(c, R, 0, TAU, 40, Color(1, 1, 1, 0.5), 3.0)
	draw_circle(c + _knob, 28, Color(1, 1, 1, 0.85))
