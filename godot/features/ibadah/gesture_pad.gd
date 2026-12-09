extends Control
## Gesture pad for the wuduk simulation. Works with mouse AND touch (min size 420x170, far above the 56 px target).
## Three modes (configure with setup()):
##   "hold": press and hold the ring for `hold_time` seconds. Releasing early keeps the partial ring (no penalty).
##   "line": drag from the glowing start marker to the end marker (swipe / rub / stroke). Releasing early only resets the stroke.
##   "tap":  one tap.
## Signals: rep_done (a full repetition was performed), press_changed(pressing), activity (any pointer input, for idle hints).
## Space / Enter also completes a repetition (keyboard users + automated tests): see simulate().

signal rep_done
signal press_changed(pressing: bool)
signal activity

const NAVY := Color("0E1A33")
const LAMP := Color("E0A03C")
const SAH := Color("2C8F5F")
const CREAM := Color("F4EFE4")

var mode := "line"
var hold_time := 2.5
var p_from := Vector2(0.14, 0.5)     # normalised start / end of a line gesture
var p_to := Vector2(0.86, 0.5)
var text_from := ""
var text_to := ""
var text_center := ""
var enabled := false
var progress := 0.0                   # 0..1 of the current repetition

var _pressing := false
var _locked := false                  # after a completed rep: ignore the pointer until it is released
var _pointer := Vector2.ZERO
var _t := 0.0
var _pulse := 0.0
var _emulated := true


func _ready() -> void:
	custom_minimum_size = Vector2(420, 170)
	mouse_filter = Control.MOUSE_FILTER_STOP
	focus_mode = Control.FOCUS_NONE
	_emulated = bool(ProjectSettings.get_setting("input_devices/pointing/emulate_mouse_from_touch", true))


## cfg: {mode, hold_time, from: Vector2, to: Vector2, text_from, text_to, text_center}
func setup(cfg: Dictionary) -> void:
	mode = str(cfg.get("mode", "line"))
	hold_time = float(cfg.get("hold_time", 2.5))
	p_from = cfg.get("from", Vector2(0.14, 0.5))
	p_to = cfg.get("to", Vector2(0.86, 0.5))
	text_from = str(cfg.get("text_from", ""))
	text_to = str(cfg.get("text_to", ""))
	text_center = str(cfg.get("text_center", ""))
	progress = 0.0
	_pressing = false
	_locked = false
	enabled = true
	queue_redraw()


func disable() -> void:
	enabled = false
	_set_pressing(false)
	progress = 0.0
	queue_redraw()


## Make the pad pulse (idle hint).
func pulse() -> void:
	_pulse = 1.0


## Complete one repetition as if the child had performed it (keyboard / tests).
func simulate() -> void:
	if enabled:
		_complete()


func _a() -> Vector2:
	return p_from * size


func _b() -> Vector2:
	return p_to * size


# ---------------------------------------------------------------- input

func _gui_input(e: InputEvent) -> void:
	if not enabled:
		return
	if e is InputEventMouseButton and e.button_index == MOUSE_BUTTON_LEFT:
		if e.pressed:
			_begin(e.position)
		else:
			_end()
	elif e is InputEventMouseMotion and _pressing:
		_move(e.position)
	elif not _emulated:
		if e is InputEventScreenTouch:
			if e.pressed:
				_begin(e.position)
			else:
				_end()
		elif e is InputEventScreenDrag and _pressing:
			_move(e.position)


func _unhandled_input(e: InputEvent) -> void:
	if enabled and is_visible_in_tree() and e.is_action_pressed("ui_accept") and not e.is_echo():
		_complete()
		get_viewport().set_input_as_handled()


func _begin(pos: Vector2) -> void:
	activity.emit()
	if _locked:
		return
	_pointer = pos
	if mode == "line" and _t_along(pos) > 0.4:
		return  # a stroke has to start near the start marker
	_set_pressing(true)
	if mode == "tap":
		_complete()
	elif mode == "line":
		progress = 0.0


func _move(pos: Vector2) -> void:
	activity.emit()
	_pointer = pos
	if mode == "line" and _pressing and not _locked:
		progress = maxf(progress, _t_along(pos))
		if progress >= 0.92:
			_complete()


func _end() -> void:
	_locked = false
	_set_pressing(false)
	if mode == "line":
		progress = 0.0  # a half stroke is simply not counted; nothing else happens
	queue_redraw()


func _t_along(pos: Vector2) -> float:
	var ab := _b() - _a()
	return clampf((pos - _a()).dot(ab) / maxf(ab.length_squared(), 1.0), 0.0, 1.0)


func _set_pressing(v: bool) -> void:
	if v != _pressing:
		_pressing = v
		press_changed.emit(v)


func _complete() -> void:
	progress = 0.0
	_locked = _pressing
	if _pressing:
		_set_pressing(false)
	rep_done.emit()
	queue_redraw()


func _process(dt: float) -> void:
	if not enabled:
		return
	_t += dt
	_pulse = maxf(0.0, _pulse - dt * 1.5)
	if mode == "hold" and _pressing and not _locked:
		progress += dt / maxf(hold_time, 0.2)
		if progress >= 1.0:
			_complete()
	queue_redraw()


# ---------------------------------------------------------------- drawing

func _draw() -> void:
	var font := get_theme_default_font()
	var r := Rect2(Vector2.ZERO, size)
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color(NAVY, 0.86 if enabled else 0.5)
	sb.set_corner_radius_all(20)
	sb.border_color = Color(LAMP, 0.5 + 0.5 * _pulse) if enabled else Color(1, 1, 1, 0.1)
	sb.set_border_width_all(3 + int(_pulse * 3.0))
	draw_style_box(sb, r)
	if not enabled:
		return
	if mode == "hold":
		_draw_hold(font)
	elif mode == "tap":
		_draw_ring(size / 2.0, 46.0, 1.0 if _pressing else 0.0, font)
		_text(font, text_center, size / 2.0 + Vector2(0, 74), 16, Color.WHITE)
	else:
		_draw_line(font)


func _draw_hold(font: Font) -> void:
	var c := size / 2.0 - Vector2(0, 10)
	_draw_ring(c, 52.0, progress, font)
	_text(font, text_center, c + Vector2(0, 86), 16, Color.WHITE)
	if progress > 0.0 and not _pressing and progress < 1.0:
		_text(font, "Teruskan", c, 16, LAMP)


func _draw_ring(c: Vector2, radius: float, frac: float, _font: Font) -> void:
	var pulse := 1.0 + 0.06 * sin(_t * 4.0)
	draw_circle(c, radius * pulse, Color(LAMP, 0.25))
	draw_arc(c, radius, 0.0, TAU, 48, Color(1, 1, 1, 0.35), 6.0, true)
	if frac > 0.0:
		draw_arc(c, radius, -PI / 2.0, -PI / 2.0 + TAU * clampf(frac, 0.0, 1.0), 48, SAH, 8.0, true)
	draw_circle(c, radius * 0.55, LAMP if _pressing else Color(LAMP, 0.7))


func _draw_line(font: Font) -> void:
	var a := _a()
	var b := _b()
	draw_line(a, b, Color(1, 1, 1, 0.22), 14.0, true)
	var t := clampf(progress, 0.0, 1.0)
	if t > 0.0:
		draw_line(a, a.lerp(b, t), SAH, 14.0, true)
	draw_circle(a, 22.0, LAMP)
	draw_arc(b, 24.0, 0.0, TAU, 32, Color.WHITE, 5.0, true)
	draw_circle(b, 10.0, Color(1, 1, 1, 0.35))
	# arrow head
	var dir := (b - a).normalized()
	var side := Vector2(-dir.y, dir.x)
	var mid := a.lerp(b, 0.5)
	draw_colored_polygon(PackedVector2Array([mid + dir * 14.0, mid - dir * 8.0 + side * 12.0, mid - dir * 8.0 - side * 12.0]), Color(1, 1, 1, 0.5))
	# up/down strokes: labels beside the markers (below them they ran into the other marker and off the pad)
	var upright := absf(b.x - a.x) < absf(b.y - a.y)
	var lab := Vector2(34, 5) if upright else Vector2(0, 40)
	_text(font, text_from, a + lab, 13, Color.WHITE, upright)
	_text(font, text_to, b + lab, 13, Color.WHITE, upright)
	_text(font, text_center, Vector2(size.x * 0.25, size.y / 2.0 + 6) if upright else Vector2(size.x / 2.0, 26), 16, Color.WHITE)
	if _pressing:
		draw_circle(_pointer, 16.0, Color(1, 1, 1, 0.85))
	elif progress <= 0.0:
		# a demo finger shows how the stroke goes
		var k := fposmod(_t * 0.7, 1.4)
		if k < 1.0:
			draw_circle(a.lerp(b, k), 13.0, Color(1, 1, 1, 0.55))


## centred on pos.x, or starting at pos.x when left_align
func _text(font: Font, s: String, pos: Vector2, fs: int, col: Color, left_align := false) -> void:
	if s == "":
		return
	var w := 0.0 if left_align else font.get_string_size(s, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x
	draw_string(font, pos - Vector2(w / 2.0, 0), s, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, col)
