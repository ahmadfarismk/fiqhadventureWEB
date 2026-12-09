extends Node
## Kompas: on-screen guide arrow for the active objective (Game.telefon.objective = {at, label}, the same target as the
## gold 3D marker, minimap and phone). Tall grass can hide the ground marker, so this arrow stays on screen:
##   * target off screen / behind you -> arrow clamped to the screen edge, pointing the way;
##   * target on screen -> arrow hovers above it, pointing down.
## Shows "<place> · <n> m" under the arrow, hides within HIDE_M of the target, while a panel is open, or with no objective.
## Margins keep it clear of the top chips and the bottom joystick/dock, so it works on touch at 640x360. Pure display, no input.
## Port of the Roblox PanduanArahGui.
## Ground arrows (Danial, Dec 9): a short trail of gold chevrons on the ground from the child towards the target,
## sliding forward so new players see which way to walk. shortcut: straight line, can cross a wall; a road path needs pathfinding.

const HIDE_M := 4.0
const NEAR_PLACE_M := 14.0

var id := "kompas"
var order := 45

var _wrap: Control
var _arrow: Control
var _chip: PanelContainer
var _trail: Array[MeshInstance3D] = []
const TRAIL_N := 5
const TRAIL_GAP := 2.0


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
	var poly := PackedVector2Array([Vector2(0, 0.45), Vector2(0.45, 0), Vector2(0.45, -0.22), Vector2(0, 0.23), Vector2(-0.45, -0.22), Vector2(-0.45, 0)])
	var verts := PackedVector3Array()
	for i in Geometry2D.triangulate_polygon(poly):
		verts.append(Vector3(poly[i].x, 0, poly[i].y))
	var am := ArrayMesh.new()
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = verts
	am.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED  # unshaded: no extra lit-shader compile on the web
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.albedo_color = Color("E0A03C")
	for i in TRAIL_N:
		var mi := MeshInstance3D.new()
		mi.mesh = am
		mi.material_override = m
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		mi.visible = false
		add_child(mi)  # a Node3D under this plain Node still draws in world space
		_trail.append(mi)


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
		_show_trail(false)
		return
	var at: Vector2 = obj["at"]
	var pp := Game.player.global_position
	var dist := Vector2(pp.x, pp.z).distance_to(at)
	if dist < HIDE_M:
		_wrap.visible = false
		_show_trail(false)
		return
	_update_trail(Vector2(pp.x, pp.z), at, dist)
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


func _show_trail(on: bool) -> void:
	for mi in _trail:
		mi.visible = on and mi.visible


func _update_trail(from: Vector2, at: Vector2, dist: float) -> void:
	if Game.world == null:
		return
	var dir := (at - from) / dist
	var yaw := atan2(dir.x, dir.y)
	var phase := fmod(Time.get_ticks_msec() / 1000.0 * 1.6, TRAIL_GAP)
	for i in TRAIL_N:
		var mi := _trail[i]
		var d := 1.2 + i * TRAIL_GAP + phase
		mi.visible = d < dist - 1.5
		if mi.visible:
			var p := from + dir * d
			mi.position = Vector3(p.x, Game.world.ground_at(p.x, p.y) + 0.1, p.y)
			mi.rotation.y = yaw
			mi.scale = Vector3.ONE * 1.5 * (1.0 - absf(d - (1.2 + TRAIL_GAP * TRAIL_N / 2.0)) / (TRAIL_GAP * TRAIL_N))  # fade in and out by size
