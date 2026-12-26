extends Node
## Kompas: on-screen guide arrow for the active objective (Game.telefon.objective = {at, label}, the same target as the
## gold 3D marker, minimap and phone). Tall grass can hide the ground marker, so this arrow stays on screen:
##   * target off screen / behind you -> arrow clamped to the screen edge, pointing the way;
##   * target on screen -> arrow hovers above it, pointing down.
## Shows "<place> · <n> m" under the arrow, hides within HIDE_M of the target, while a panel is open, or with no objective.
## Margins keep it clear of the top chips and the bottom joystick/dock, so it works on touch at 640x360. Pure display, no input.
## Port of the Roblox PanduanArahGui.
## Ground arrows (Danial, Dec 9): a short trail of gold chevrons on the ground from the child towards the target,
## sliding forward so new players see which way to walk.
## Playtest Dec 10: a straight line walked kids into trees and shop walls and the distance went UP while they went round.
## Now an AStarGrid2D (2 m cells, solid = what the physics says blocks a child) gives the path; the trail, the
## off-screen arrow and the metres all follow it. Grid is built once, a few rows per frame, straight line until ready.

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
const CELL := 2.0
const REPATH_S := 0.4
var _grid: AStarGrid2D
var _grid_row := 0
var _door_pt: Dictionary = {}   # carved door cell -> point on the real door line (cell centres miss narrow doors)
var _path: PackedVector2Array = []   # world x,z from the player to the target
var _path_for := Vector2.INF
var _repath := 0.0
var _path_from := Vector2.INF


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
	var poly := PackedVector2Array([Vector2(0, 0.5), Vector2(0.55, -0.05), Vector2(0.55, -0.42), Vector2(0, 0.08), Vector2(-0.55, -0.42), Vector2(-0.55, -0.05)])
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


## Nearest named place to the target (so the chip says "Masjid Kampung Ilmu", not a long hint sentence).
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
	if obj.is_empty() and Game.world:   # story steps and the azan place the gold marker without a phone task: point at it too
		var mk: Variant = Game.world.get("_marker")
		if mk is Node3D and is_instance_valid(mk):
			obj = {"at": Vector2((mk as Node3D).global_position.x, (mk as Node3D).global_position.z), "label": ""}
	if obj.is_empty() or not Game.started or UI.modal_open or Game.player == null or Game.player.camera == null:
		_wrap.visible = false
		_show_trail(false)
		return
	var at: Vector2 = obj["at"]
	var pp := Game.player.global_position
	var me := Vector2(pp.x, pp.z)
	if Vector2(pp.x, pp.z).distance_to(at) < HIDE_M:
		_wrap.visible = false
		_show_trail(false)
		return
	_build_grid_step()
	_repath -= _dt
	if (_repath <= 0.0 and me.distance_to(_path_from) > 1.0) or _path_for != at:
		_repath = REPATH_S
		_path_for = at
		_path_from = me
		_path = _find_path(me, at)
	var path := _live_path(me)
	var dist := _length(path)
	_update_trail(path)
	var l := _chip.get_child(0) as Label
	var place := _name_for(at, str(obj.get("label", ""))).left(26)  # "" in the open, away from every named place
	var txt := ("%s · " % place if place != "" else "") + "%d m" % int(round(dist))
	if l.text != txt:
		l.text = txt
		_chip.reset_size()
	var cam := Game.player.camera
	var tgt := Map.v3(at, Game.world.ground_at(at.x, at.y) + 2.5) if Game.world else Map.v3(at)
	var vp := UI.viewport_size()
	var c := vp / 2.0
	var look := _along(path, 10.0)
	var aim := Map.v3(look, Game.world.ground_at(look.x, look.y) + 1.0) if Game.world else Map.v3(look)
	var behind := cam.is_position_behind(tgt)
	var sp := cam.unproject_position(tgt)
	var mx := 40.0
	var chip_y := 64.0
	var tc: Control = UI.get("_slots")["top_center"]   # label sits under the objective chip + Harian line
	if tc.visible and tc.get_child_count() > 0:
		chip_y = maxf(chip_y, tc.get_global_rect().end.y + 6.0)
	var top := chip_y + _chip.size.y + 30.0
	var bot := vp.y - 150.0
	var inside := not behind and sp.x > mx and sp.x < vp.x - mx and sp.y > top + 50.0 and sp.y < bot
	var pos: Vector2
	var ang: float
	if inside:
		pos = sp - Vector2(0, 46)
		ang = PI / 2.0
	else:
		var asp := cam.unproject_position(aim)  # off screen: point the way to walk, not through the wall
		var dir := asp - c
		if cam.is_position_behind(aim):
			dir = -dir
		if dir.length() < 1.0:
			dir = Vector2(0, 1)
		ang = dir.angle()
		# phone check Dec 10: riding the screen edge put it on the joystick and the left chips; a ring round the
		# middle keeps it clear of every corner and still points the way
		var mid := Vector2(c.x, (top + bot) / 2.0)
		pos = mid + dir.normalized() * Vector2(minf(vp.x * 0.3, vp.x / 2.0 - mx), maxf((bot - top) / 2.0, 0.0))
	pos.x = clampf(pos.x, mx, vp.x - mx)
	pos.y = clampf(pos.y, top, bot)
	_arrow.rotation = ang
	_arrow.position = Vector2(-24, -20)
	_chip.position = Vector2(c.x - _chip.size.x / 2.0, chip_y) - pos   # pinned top-centre, not riding the arrow
	_wrap.position = pos
	_wrap.visible = true
	_chip.visible = UI._toasts.get_child_count() == 0  # a notice uses the same spot, and it goes away by itself


func _show_trail(on: bool) -> void:
	for mi in _trail:
		mi.visible = on and mi.visible


func _update_trail(path: PackedVector2Array) -> void:
	if Game.world == null:
		return
	var total := _length(path)
	var phase := fmod(Time.get_ticks_msec() / 1000.0 * 1.6, TRAIL_GAP)
	for i in TRAIL_N:
		var mi := _trail[i]
		var d := 1.2 + i * TRAIL_GAP + phase
		mi.visible = d < total - 1.5
		if mi.visible:
			var p := _along(path, d)
			var q := _along(path, d + 0.6)
			mi.position = Vector3(p.x, Game.world.ground_at(p.x, p.y) + 0.22, p.y)  # above asphalt (0.07) and kerbs (0.16): lower ones hid on roads
			mi.rotation.y = atan2(q.x - p.x, q.y - p.y)
			mi.scale = Vector3.ONE * 1.9 * (1.0 - absf(d - (1.2 + TRAIL_GAP * TRAIL_N / 2.0)) / (TRAIL_GAP * TRAIL_N))  # fade in and out by size


# ---------------------------------------------------------------- pathfinding

func _cell(p: Vector2) -> Vector2i:
	var n := int(Map.SIZE / CELL)
	return Vector2i(clampi(int((p.x + Map.HALF) / CELL), 0, n - 1), clampi(int((p.y + Map.HALF) / CELL), 0, n - 1))


func _centre(c: Vector2i) -> Vector2:
	return Vector2((c.x + 0.5) * CELL - Map.HALF, (c.y + 0.5) * CELL - Map.HALF)


## Builds the walk grid a few rows per frame (one box query per cell at child height) so loading never stalls.
func _build_grid_step() -> void:
	if Game.world == null or Game.player == null:
		return
	var n := int(Map.SIZE / CELL)
	if _grid == null:
		_grid = AStarGrid2D.new()
		_grid.region = Rect2i(0, 0, n, n)
		_grid.diagonal_mode = AStarGrid2D.DIAGONAL_MODE_ONLY_IF_NO_OBSTACLES
		_grid.default_compute_heuristic = AStarGrid2D.HEURISTIC_OCTILE
		_grid.default_estimate_heuristic = AStarGrid2D.HEURISTIC_OCTILE
		_grid.update()
	if _grid_row >= n:
		return
	var space := Game.player.get_world_3d().direct_space_state
	var q := PhysicsShapeQueryParameters3D.new()
	var box := BoxShape3D.new()
	box.size = Vector3(CELL * 0.95, 0.6, CELL * 0.95)  # whole cell (thin fences hide between smaller probes); 0.8..1.4 m up: not floors or steps
	q.shape = box
	q.collision_mask = Game.player.collision_mask
	q.exclude = [Game.player.get_rid()]
	for _r in 4:  # ~2.5 ms a frame on desktop, done in ~40 frames
		if _grid_row >= n:
			break
		for x in n:
			var c := _centre(Vector2i(x, _grid_row))
			q.transform = Transform3D(Basis(), Vector3(c.x, Game.world.ground_at(c.x, c.y) + 1.1, c.y))
			if not space.intersect_shape(q, 1).is_empty():
				_grid.set_point_solid(Vector2i(x, _grid_row))
		_grid_row += 1
	if _grid_row >= n:
		_carve_doors()
		_path_for = Vector2.INF  # re-path now that the whole grid is known


## A 2 m cell rarely lines up with a 1.2 m doorway or a 2.6 m yard gate, so open a corridor along each door's line.
func _carve_doors() -> void:
	var list: Array = Map.PLACES.values() + Map.RUMAH
	for pl: Dictionary in list:
		var c: Vector2 = pl["c"]
		var d: Vector2 = pl["door"] + (pl["door"] - c).normalized() * 4.0  # past the door: yard gates sit in line with it
		var steps := int(d.distance_to(c) / (CELL * 0.5)) + 1
		for i in steps + 1:
			var p := d.lerp(c, float(i) / steps)
			_grid.set_point_solid(_cell(p), false)
			_door_pt[_cell(p)] = p


func _find_path(from: Vector2, to: Vector2) -> PackedVector2Array:
	var straight := PackedVector2Array([from, to])
	if _grid == null or _grid_row < int(Map.SIZE / CELL):
		return straight
	# indoors (furniture fills the grid): straight to this building's door first, then the grid from there
	var door := _inside_door(from)
	if door != Vector2.INF and _inside_door(to) != door:
		var rest := _find_path(door, to)
		rest[0] = door
		var out := PackedVector2Array([from])
		out.append_array(rest)
		return out
	var a := _free_near(from)  # pressed against a fence: start from the open cell nearest you, never through it
	var b := _free_near(to)
	var cells := _grid.get_id_path(a, b, true)
	if cells.size() < 2 or cells[cells.size() - 1] != b:
		return straight  # no full route known: the plain arrow is better than a half path
	var out := PackedVector2Array([from])
	for i in range(1, cells.size() - 1):
		out.append(_door_pt.get(cells[i], _centre(cells[i])))
	out.append(to)
	return out


## Nearest open cell to p (the cell itself if open).
func _free_near(p: Vector2) -> Vector2i:
	var c0 := _cell(p)
	if not _grid.is_point_solid(c0):
		return c0
	var best := c0
	var bd := INF
	for dy in range(-2, 3):
		for dx in range(-2, 3):
			var c := c0 + Vector2i(dx, dy)
			if _grid.is_in_boundsv(c) and not _grid.is_point_solid(c) and _centre(c).distance_to(p) < bd:
				bd = _centre(c).distance_to(p)
				best = c
	return best


## Door of the building whose footprint contains p, or INF outdoors. Houses in RUMAH share rumahSaya's 12x10 size.
func _inside_door(p: Vector2) -> Vector2:
	for pl: Dictionary in Map.PLACES.values() + Map.RUMAH:
		var sz: Vector2 = pl.get("size", Vector2(12, 10))
		if Rect2(pl["c"] - sz / 2.0, sz).has_point(p):
			return pl["door"]
	return Vector2.INF


## The cached path, starting from where the player is now (drops points already passed).
func _live_path(me: Vector2) -> PackedVector2Array:
	var p := _path.duplicate()
	if p.size() < 2:
		return PackedVector2Array([me, _path_for])
	var best := 1
	var bd := INF
	for i in range(1, mini(p.size(), 6)):
		var d := me.distance_to(p[i])
		if d < bd:
			bd = d
			best = i
	var out := PackedVector2Array([me])
	out.append_array(p.slice(best))
	return out


func _length(p: PackedVector2Array) -> float:
	var t := 0.0
	for i in range(1, p.size()):
		t += p[i - 1].distance_to(p[i])
	return t


func _along(p: PackedVector2Array, d: float) -> Vector2:
	for i in range(1, p.size()):
		var seg := p[i - 1].distance_to(p[i])
		if d <= seg:
			return p[i - 1].lerp(p[i], d / maxf(seg, 0.001))
		d -= seg
	return p[p.size() - 1]
