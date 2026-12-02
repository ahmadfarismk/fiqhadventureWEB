extends Node
## Kompas: on-screen guide arrow for the active objective (Game.telefon.objective = {at, label}, the same target as the
## gold 3D marker, minimap and phone). Tall grass can hide the ground marker, so this arrow stays on screen:
##   * target off screen / behind you -> arrow clamped to the screen edge, pointing the way;
##   * target on screen -> arrow hovers above it, pointing down.
## Shows "<place> · <n> m" under the arrow, hides within HIDE_M of the target, while a panel is open, or with no objective.
## Margins keep it clear of the top chips and the bottom joystick/dock, so it works on touch at 640x360. Pure display, no input.
## Port of the Roblox PanduanArahGui.

const HIDE_M := 4.0
const NEAR_PLACE_M := 14.0

var id := "kompas"
var order := 45

var _wrap: Control
var _arrow: Control
var _chip: PanelContainer


class Arrow extends Control:
	func _draw() -> void:
		# points to +x (rotate the node to aim). Gold with a navy outline, readable on any ground colour.
		var pts := PackedVector2Array([Vector2(34, 0), Vector2(-14, -18), Vector2(-4, 0), Vector2(-14, 18)])
		draw_colored_polygon(pts, Color("E0A03C"))
		draw_polyline(PackedVector2Array([pts[0], pts[1], pts[2], pts[3], pts[0]]), Color("0E1A33"), 3.0)


func setup() -> void:
	_wrap = Control.new()
	_wrap.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_wrap.visible = false
	_wrap.set_anchors_preset(Control.PRESET_TOP_LEFT)
	_arrow = Arrow.new()
	_arrow.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_arrow.custom_minimum_size = Vector2(48, 40)
	_arrow.size = Vector2(48, 40)
	_arrow.pivot_offset = Vector2(24, 20)
	_wrap.add_child(_arrow)
	_chip = UI.chip("", "gold")
	_wrap.add_child(_chip)
	UI.root.add_child(_wrap)


## Nearest named place to the target (so the chip says "Masjid Kampung Sah", not a long hint sentence).
func _name_for(at: Vector2, fallback: String) -> String:
	var best := fallback
	var bd := NEAR_PLACE_M
	for k: String in Map.PLACES:
		var p: Dictionary = Map.PLACES[k]
		var d := minf((p["door"] as Vector2).distance_to(at), (p["c"] as Vector2).distance_to(at))
		if d < bd:
			bd = d
			best = str(p["label"])
	return best


func _process(_dt: float) -> void:
	var obj: Dictionary = Game.telefon.objective if Game.telefon != null else {}
	if obj.is_empty() or not Game.started or UI.modal_open or Game.player == null or Game.player.camera == null:
		_wrap.visible = false
		return
	var at: Vector2 = obj["at"]
	var pp := Game.player.global_position
	var dist := Vector2(pp.x, pp.z).distance_to(at)
	if dist < HIDE_M:
		_wrap.visible = false
		return
	var l := _chip.get_child(0) as Label
	var txt := "%s · %d m" % [_name_for(at, str(obj.get("label", ""))).left(26), int(round(dist))]
	if l.text != txt:
		l.text = txt
		_chip.reset_size()
	var cam := Game.player.camera
	var tgt := Map.v3(at, Game.world.ground_at(at.x, at.y) + 2.5) if Game.world else Map.v3(at)
	var vp := UI.viewport_size()
	var c := vp / 2.0
	var behind := cam.is_position_behind(tgt)
	var sp := cam.unproject_position(tgt)
	var mx := maxf(40.0, _chip.size.x / 2.0 + 8.0)       # keep the whole label on screen
	var top := 70.0
	var bot := vp.y - 150.0
	var inside := not behind and sp.x > mx and sp.x < vp.x - mx and sp.y > top + 50.0 and sp.y < bot
	var pos: Vector2
	var ang: float
	if inside:
		pos = sp - Vector2(0, 46)
		ang = PI / 2.0
	else:
		var dir := sp - c
		if behind:
			dir = -dir
		if dir.length() < 1.0:
			dir = Vector2(0, 1)
		ang = dir.angle()
		var tx := (vp.x / 2.0 - mx) / maxf(absf(dir.x), 0.001)
		var ty := ((bot - top) / 2.0) / maxf(absf(dir.y), 0.001)
		pos = Vector2(c.x, (top + bot) / 2.0) + dir * minf(tx, ty)
	pos.x = clampf(pos.x, mx, vp.x - mx)
	pos.y = clampf(pos.y, top, bot)
	_arrow.rotation = ang
	_arrow.position = Vector2(-24, -20)
	_chip.position = Vector2(-_chip.size.x / 2.0, 26)
	_wrap.position = pos
	_wrap.visible = true
