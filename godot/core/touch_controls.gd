extends Control
## On-screen joystick for touch devices (floating, left 45% of the screen). Look-drag is handled by Player.
## Reads `move` (x right, y forward, -1..1) and `run`.

const R := 60.0

var move := Vector2.ZERO
var run := false
var _id := -1
var _origin := Vector2.ZERO
var _knob := Vector2.ZERO


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_preset(Control.PRESET_FULL_RECT)


## Returns true when the event belongs to the joystick (so Player does not also use it for look).
func handle(e: InputEvent) -> bool:
	var vp := get_viewport_rect().size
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
	run = d.length() > R * 0.95
	queue_redraw()


func _draw() -> void:
	if not Game.is_touch:
		return
	var vp := get_viewport_rect().size
	var c := _origin if _id != -1 else Vector2(130, vp.y - 130)
	draw_circle(c, R, Color(1, 1, 1, 0.18))
	draw_arc(c, R, 0, TAU, 40, Color(1, 1, 1, 0.5), 3.0)
	draw_circle(c + _knob, 28, Color(1, 1, 1, 0.85))
