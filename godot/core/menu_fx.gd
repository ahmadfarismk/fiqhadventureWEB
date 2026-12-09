extends Control
## Start-menu life: faceted low-poly clouds drifting right and a small flock of flapping birds crossing the sky.
## Drawn, no assets. Decorative only (mouse ignored).

const CLOUD := Color(1, 0.98, 0.95, 0.8)
const CLOUD_SH := Color(0.93, 0.86, 0.84, 0.8)
const BIRD := Color("0E1A33", 0.55)

var _clouds: Array = []   # {x, y, s, v}
var _birds: Array = []    # {x, y, ph}
var _flock_x := 0.3
var _t := 0.0


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	for c in [[0.12, 0.2, 1.0, 0.012], [0.55, 0.12, 0.8, 0.008], [0.82, 0.26, 0.65, 0.016]]:
		_clouds.append({"x": c[0], "y": c[1], "s": c[2], "v": c[3]})
	for k in 7:
		_birds.append({"x": (k % 4) * 0.022 + randf() * 0.01, "y": 0.2 + (k / 4) * 0.03 + randf() * 0.02, "ph": randf() * TAU})


func _process(dt: float) -> void:
	_t += dt
	for c: Dictionary in _clouds:
		c["x"] += c["v"] * dt
		if c["x"] > 1.2:
			c["x"] = -0.25
	_flock_x += 0.025 * dt
	if _flock_x > 1.25:
		_flock_x = -0.25
	queue_redraw()


func _draw() -> void:
	var w := size.x
	var h := size.y
	var u := h / 720.0
	for c: Dictionary in _clouds:
		_cloud(Vector2(c["x"] * w, c["y"] * h), c["s"] * u)
	for b: Dictionary in _birds:
		var p := Vector2((_flock_x + b["x"]) * w, (b["y"] + sin(_t * 0.6 + b["ph"]) * 0.004) * h)
		var flap := sin(_t * 9.0 + b["ph"]) * 5.0 * u
		var s := 9.0 * u
		draw_polyline(PackedVector2Array([p + Vector2(-s, -flap), p + Vector2(0, 2 * u), p + Vector2(s, -flap)]), BIRD, 2.2 * u, true)


## A flat-shaded cloud: lit top facets, shaded bottom band.
func _cloud(o: Vector2, s: float) -> void:
	var top := PackedVector2Array([Vector2(-150, 20), Vector2(-120, -10), Vector2(-70, -20), Vector2(-40, -55), Vector2(10, -62),
		Vector2(50, -38), Vector2(95, -45), Vector2(130, -15), Vector2(160, 20)])
	var base := PackedVector2Array([Vector2(-150, 20), Vector2(160, 20), Vector2(120, 34), Vector2(-120, 34)])
	draw_colored_polygon(_xf(top, o, s), CLOUD)
	draw_colored_polygon(_xf(base, o, s), CLOUD_SH)
	draw_colored_polygon(_xf(PackedVector2Array([Vector2(-40, -55), Vector2(10, -62), Vector2(-10, -10)]), o, s), Color(1, 1, 1, 0.5))


func _xf(pts: PackedVector2Array, o: Vector2, s: float) -> PackedVector2Array:
	var out := PackedVector2Array()
	for p in pts:
		out.append(o + p * s * 0.8)
	return out
