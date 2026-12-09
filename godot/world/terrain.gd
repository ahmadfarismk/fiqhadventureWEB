extends RefCounted
## Terrain (G-004): ground mesh with gentle colour patches + trimesh collider, tasik (sunk lake + animated water shader),
## roads with kerbs / dashes / lamps, dirt paths to every door, padang pitch + goals, jeti, far hills.
## ground height is analytic (height()) so world.ground_at() is exact; only the tasik is carved, the rest is flat.

const Batch := preload("res://world/batch.gd")
const U := preload("res://world/util.gd")

const CELL := 4.0
const N := 84  # cells per side -> 336 m, a little bigger than the 320 m map
const WATER_Y := -0.3
const RobloxModels := preload("res://roblox/roblox_models.gd")

static var _noise: FastNoiseLite
static var _noise2: FastNoiseLite
static var tc := Vector2.ZERO
static var trad := Vector2(20, 15)


static func _init_noise() -> void:
	if _noise:
		return
	_noise = FastNoiseLite.new()
	_noise.seed = 7
	_noise.frequency = 0.05
	_noise2 = FastNoiseLite.new()
	_noise2.seed = 21
	_noise2.frequency = 0.012
	var t: Dictionary = Map.PLACES["tasik"]
	tc = t["c"]
	trad = (t["size"] as Vector2) * 0.5


static func lake_u(x: float, z: float) -> float:
	_init_noise()
	return sqrt(pow((x - tc.x) / trad.x, 2.0) + pow((z - tc.y) / trad.y, 2.0))


static func height(x: float, z: float) -> float:
	var u := lake_u(x, z)
	if u >= 1.0:
		return 0.0
	var t := clampf((u - 0.55) / 0.45, 0.0, 1.0)
	var s := t * t * (3.0 - 2.0 * t)
	return -0.9 * (1.0 - s)


static func ground_color(x: float, z: float) -> Color:
	_init_noise()
	var n := _noise.get_noise_2d(x, z) * 0.5 + 0.5
	var big := _noise2.get_noise_2d(x, z)
	var col := Color("4f8f3e").lerp(Color("74ad4f"), n)
	if big > 0.25:
		col = col.lerp(Color("9bab5c"), clampf((big - 0.25) * 1.4, 0.0, 0.55))
	var h := height(x, z)
	if h < -0.04:
		col = col.lerp(Color("cdb784"), smoothstep(-0.04, -0.4, h))
	var pd: Dictionary = Map.PLACES["padang"]
	var pr := U.rect_of(pd)
	if pr.grow(2.0).has_point(Vector2(x, z)):
		col = Color("68ac4a") if int(floor((x - pr.position.x) / 4.0)) % 2 == 0 else Color("5da043")
	return col


static func build(W) -> void:
	_init_noise()
	_ground(W)
	_roads(W)
	_paths(W)
	_padang(W)
	_lake(W)
	_jeti(W)
	_hills(W)
	# lamp discs / blocked footprints
	for k: String in Map.PLACES:
		if k == "tasik" or k == "padang":
			continue
		var p: Dictionary = Map.PLACES[k]
		W.blocked.append(U.rect_of(p).grow(2.5))
	W.blocked.append(Rect2(-24, -98, 48, 52))  # masjid complex + courtyard
	for r: Dictionary in Map.RUMAH:
		var cc: Vector2 = r["c"]
		W.blocked.append(Rect2(cc.x - 7, cc.y - 8, 14, 17))
	W.blocked.append(Rect2(-46, 28, 16, 22))  # rumah saya yard
	W.blocked.append(U.rect_of(Map.PLACES["padang"]).grow(1.0))


# ---------------------------------------------------------------- ground
static func _ground(W) -> void:
	var half := N * CELL * 0.5
	var verts := PackedVector3Array()
	var norms := PackedVector3Array()
	var cols := PackedColorArray()
	var idx := PackedInt32Array()
	for iz in N + 1:
		for ix in N + 1:
			var x := -half + ix * CELL
			var z := -half + iz * CELL
			var y := height(x, z)
			verts.append(Vector3(x, y, z))
			var dx := height(x + 1.0, z) - height(x - 1.0, z)
			var dz := height(x, z + 1.0) - height(x, z - 1.0)
			norms.append(Vector3(-dx * 0.5, 1.0, -dz * 0.5).normalized())
			cols.append(ground_color(x, z))
	for iz in N:
		for ix in N:
			var a := iz * (N + 1) + ix
			var b := a + 1
			var c := a + N + 1
			var d := c + 1
			# Godot front = clockwise seen from above (+y): a, b, c is CW when looking down with z toward the viewer
			idx.append_array([a, b, c, b, d, c])
	var arr: Array = []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = verts
	arr[Mesh.ARRAY_NORMAL] = norms
	arr[Mesh.ARRAY_COLOR] = cols
	arr[Mesh.ARRAY_INDEX] = idx
	var am := ArrayMesh.new()
	am.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	var mi := MeshInstance3D.new()
	mi.name = "Ground"
	mi.mesh = am
	mi.material_override = Batch.solid_mat()
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	W.add_child(mi)
	var body := StaticBody3D.new()
	body.name = "GroundBody"
	body.collision_layer = 1
	var cs := CollisionShape3D.new()
	cs.shape = am.create_trimesh_shape()
	body.add_child(cs)
	W.add_child(body)
	# far field beyond the playable square so the horizon is never bare sky
	var far := Batch.new()
	far.slab(-1200, -1200, 1200, 1200, -1.4, Color("5a9a45"))
	far.spawn(W, Batch.solid_mat(), "FarGround", false)


# ---------------------------------------------------------------- roads
static func _road_rect(r: Array) -> Rect2:
	var hw: float = r[4] * 0.5
	var x0 := minf(r[0], r[2])
	var x1 := maxf(r[0], r[2])
	var z0 := minf(r[1], r[3])
	var z1 := maxf(r[1], r[3])
	if r[1] == r[3]:
		return Rect2(x0, z0 - hw, x1 - x0, hw * 2.0)
	return Rect2(x0 - hw, z0, hw * 2.0, z1 - z0)


static func on_road(p: Vector2, margin := 0.0, skip := -1) -> bool:
	for i in Map.ROADS.size():
		if i == skip:
			continue
		if _road_rect(Map.ROADS[i]).grow(margin).has_point(p):
			return true
	return false


static func _roads(W) -> void:
	var rb := Batch.new()
	var asphalt := Color("4d525b")
	for r: Array in Map.ROADS:
		var rr := _road_rect(r)
		rb.slab(rr.position.x, rr.position.y, rr.end.x, rr.end.y, 0.07, asphalt)
	# centre dashes
	var dash := Color("f1ecd9")
	for i in Map.ROADS.size():
		var r: Array = Map.ROADS[i]
		if r[4] < 6:
			continue
		var horiz: bool = r[1] == r[3]
		var a: float = minf(r[0], r[2]) if horiz else minf(r[1], r[3])
		var bnd: float = maxf(r[0], r[2]) if horiz else maxf(r[1], r[3])
		var t := a + 3.0
		while t < bnd - 2.0:
			var cp := Vector2(t, r[1]) if horiz else Vector2(r[0], t)
			if not on_road(cp, 1.8, i):
				if horiz:
					rb.slab(t - 1.2, cp.y - 0.09, t + 1.2, cp.y + 0.09, 0.09, dash)
				else:
					rb.slab(cp.x - 0.09, t - 1.2, cp.x + 0.09, t + 1.2, 0.09, dash)
			t += 6.0
	# kerbs with gaps at junctions
	var kb := Batch.new()
	var kc := Color("d8d2c3")
	for i in Map.ROADS.size():
		var r: Array = Map.ROADS[i]
		var horiz: bool = r[1] == r[3]
		var hw: float = r[4] * 0.5
		var a: float = minf(r[0], r[2]) if horiz else minf(r[1], r[3])
		var bnd: float = maxf(r[0], r[2]) if horiz else maxf(r[1], r[3])
		for side in [-1.0, 1.0]:
			var fixed: float = (r[1] if horiz else r[0]) + side * (hw + 0.12)
			var gaps: Array = []
			for j in Map.ROADS.size():
				if j == i:
					continue
				var o: Array = Map.ROADS[j]
				var oh: bool = o[1] == o[3]
				if oh == horiz:
					continue
				var oc: float = o[0] if not oh else o[1]  # fixed coordinate of the other road
				var ospan0: float = minf(o[1], o[3]) if not oh else minf(o[0], o[2])
				var ospan1: float = maxf(o[1], o[3]) if not oh else maxf(o[0], o[2])
				if fixed >= ospan0 - o[4] * 0.0 and fixed <= ospan1:
					gaps.append(Vector2(oc - o[4] * 0.5 - 0.1, oc + o[4] * 0.5 + 0.1))
			gaps.sort_custom(func(p: Vector2, q: Vector2): return p.x < q.x)
			var cur := a
			gaps.append(Vector2(bnd + 1.0, bnd + 2.0))
			for g: Vector2 in gaps:
				var s0 := cur
				var s1 := minf(g.x, bnd)
				if s1 - s0 > 0.6:
					if horiz:
						kb.bb((s0 + s1) * 0.5, 0.0, fixed, s1 - s0, 0.16, 0.24, kc)
					else:
						kb.bb(fixed, 0.0, (s0 + s1) * 0.5, 0.24, 0.16, s1 - s0, kc)
				cur = maxf(cur, g.y)
	# street lamps every 24 m, alternating sides
	for i in Map.ROADS.size():
		var r: Array = Map.ROADS[i]
		var horiz: bool = r[1] == r[3]
		var hw: float = r[4] * 0.5
		var a: float = minf(r[0], r[2]) if horiz else minf(r[1], r[3])
		var bnd: float = maxf(r[0], r[2]) if horiz else maxf(r[1], r[3])
		var t := a + 14.0
		var k := 0
		while t < bnd - 6.0:
			var side := 1.0 if k % 2 == 0 else -1.0
			var p := Vector2(t, r[1] + side * (hw + 1.4)) if horiz else Vector2(r[0] + side * (hw + 1.4), t)
			if not on_road(p, 0.5) and not _in_blocked_building(p):
				U.lamp(W, p.x, p.y)
			t += 24.0
			k += 1
	rb.spawn(W, Batch.solid_mat(), "Roads", false)
	kb.spawn(W, Batch.solid_mat(), "Kerbs", false)


static func _in_blocked_building(p: Vector2) -> bool:
	for k: String in Map.PLACES:
		if k == "tasik" or k == "padang":
			continue
		if U.rect_of(Map.PLACES[k]).grow(1.0).has_point(p):
			return true
	return Rect2(-24, -98, 48, 40).has_point(p)


# ---------------------------------------------------------------- dirt paths door -> nearest road
static func _paths(W) -> void:
	var pb := Batch.new()
	var pc := Color("c9a972")
	var doors: Array = []
	for k: String in Map.PLACES:
		if k == "tasik" or k == "padang":
			continue
		doors.append(Map.PLACES[k]["door"])
	for r: Dictionary in Map.RUMAH:
		doors.append(r["door"])
	for d: Vector2 in doors:
		var best := 1e9
		var tgt := Vector2.ZERO
		for r: Array in Map.ROADS:
			var horiz: bool = r[1] == r[3]
			var hw: float = r[4] * 0.5
			var p := Vector2.ZERO
			if horiz:
				p = Vector2(clampf(d.x, minf(r[0], r[2]), maxf(r[0], r[2])), r[1])
			else:
				p = Vector2(r[0], clampf(d.y, minf(r[1], r[3]), maxf(r[1], r[3])))
			var dist := d.distance_to(p)
			if dist < best:
				best = dist
				tgt = p
		if best < 1.0 or best > 32.0:
			continue
		# L-shaped: along z first then along x? keep it axis aligned: pick the dominant axis, finish the other
		var hw2 := 0.9
		var mid := Vector2(d.x, tgt.y) if absf(d.y - tgt.y) > absf(d.x - tgt.x) else Vector2(tgt.x, d.y)
		_strip(pb, d, mid, hw2, pc)
		_strip(pb, mid, tgt, hw2, pc)
	pb.spawn(W, Batch.solid_mat(), "Paths", false)


static func _strip(b: Batch, a: Vector2, c: Vector2, hw: float, col: Color) -> void:
	if a.distance_to(c) < 0.05:
		return
	b.slab(minf(a.x, c.x) - hw, minf(a.y, c.y) - hw, maxf(a.x, c.x) + hw, maxf(a.y, c.y) + hw, 0.05, col)


# ---------------------------------------------------------------- padang
static func _padang(W) -> void:
	var pd: Dictionary = Map.PLACES["padang"]
	var r := U.rect_of(pd).grow(-2.0)
	if RobloxModels.replaces("padang"):
		# the Roblox pitch (godot/roblox) brings its own lines and goals; keep the benches + bin
		var mx := r.position.x + r.size.x * 0.5
		U.bench(W, mx - 6, r.end.y + 1.6, 0.0)
		U.bench(W, mx + 6, r.end.y + 1.6, 0.0)
		U.bin(W, mx + 10, r.end.y + 1.6)
		return
	var line := Batch.new()
	var lc := Color("f4f1e6")
	var lw := 0.1
	var y := 0.08
	line.slab(r.position.x, r.position.y - lw, r.end.x, r.position.y + lw, y, lc)
	line.slab(r.position.x, r.end.y - lw, r.end.x, r.end.y + lw, y, lc)
	line.slab(r.position.x - lw, r.position.y, r.position.x + lw, r.end.y, y, lc)
	line.slab(r.end.x - lw, r.position.y, r.end.x + lw, r.end.y, y, lc)
	var cx := r.position.x + r.size.x * 0.5
	line.slab(cx - lw, r.position.y, cx + lw, r.end.y, y, lc)
	var cz := r.position.y + r.size.y * 0.5
	for i in 20:
		var a := TAU * i / 20.0
		var p := Vector2(cx, cz) + Vector2(cos(a), sin(a)) * 3.0
		line.slab(p.x - 0.18, p.y - 0.18, p.x + 0.18, p.y + 0.18, y, lc)
	line.spawn(W, Batch.solid_mat(), "PadangLines", false)
	# goals (gawang)
	var gb := W.solid as Batch
	for gx in [r.position.x - 0.1, r.end.x + 0.1]:
		var wd := Color("f2f2f2")
		gb.bb(gx, 0, cz - 1.8, 0.1, 2.0, 0.1, wd)
		gb.bb(gx, 0, cz + 1.8, 0.1, 2.0, 0.1, wd)
		gb.bb(gx, 2.0, cz, 0.1, 0.1, 3.7, wd)
		var sh := BoxShape3D.new()
		sh.size = Vector3(0.4, 2.0, 3.8)
		gb.collider(Transform3D(Basis(), Vector3(gx, 1.0, cz)), sh)
	# benches + bins at the touchline
	U.bench(W, cx - 6, r.end.y + 1.6, 0.0)
	U.bench(W, cx + 6, r.end.y + 1.6, 0.0)
	U.bin(W, cx + 10, r.end.y + 1.6)


# ---------------------------------------------------------------- lake
static func _lake(W) -> void:
	var rad := 0.86
	var am := ArrayMesh.new()
	var verts := PackedVector3Array()
	var idx := PackedInt32Array()
	var seg := 40
	verts.append(Vector3(tc.x, WATER_Y, tc.y))
	for i in seg:
		var a := TAU * i / seg
		verts.append(Vector3(tc.x + cos(a) * trad.x * rad, WATER_Y, tc.y + sin(a) * trad.y * rad))
	for i in seg:
		idx.append_array([0, 1 + i, 1 + (i + 1) % seg])
	var arr: Array = []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = verts
	arr[Mesh.ARRAY_INDEX] = idx
	var nr := PackedVector3Array()
	nr.resize(verts.size())
	nr.fill(Vector3.UP)
	arr[Mesh.ARRAY_NORMAL] = nr
	am.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	var mi := MeshInstance3D.new()
	mi.name = "TasikAir"
	mi.mesh = am
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var sh := Shader.new()
	sh.code = WATER_SHADER
	var m := ShaderMaterial.new()
	m.shader = sh
	m.set_shader_parameter("centre", tc)
	m.set_shader_parameter("radii", trad)
	mi.material_override = m
	W.add_child(mi)
	W.water_mat = m
	# rocks + reeds on the shore
	var rng := RandomNumberGenerator.new()
	rng.seed = 99
	for i in 22:
		var a := rng.randf() * TAU
		var u := rng.randf_range(0.84, 0.97)
		var p := Vector2(tc.x + cos(a) * trad.x * u, tc.y + sin(a) * trad.y * u)
		if on_road(p, 2.0):
			continue
		if i % 3 == 0:
			var s := rng.randf_range(0.3, 0.7)
			W.solid.sphere(Vector3(p.x, height(p.x, p.y) + s * 0.2, p.y), s, s * 0.6, s * 0.8, Color("8b8f94").lerp(Color("6f7378"), rng.randf()), 2, 6)
		else:
			for k in 4:
				var o := Vector2(rng.randf_range(-0.4, 0.4), rng.randf_range(-0.4, 0.4))
				var hh := rng.randf_range(1.0, 1.7)
				W.leaf.cyl(Vector3(p.x + o.x, height(p.x, p.y), p.y + o.y), 0.025, hh, Color("5c8f3d"), 4, 0.01)
				W.leaf.cyl(Vector3(p.x + o.x, height(p.x, p.y) + hh * 0.6, p.y + o.y), 0.06, 0.3, Color("6b4a2f"), 5, 0.05)


const WATER_SHADER := """
shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, unshaded;  // unshaded: a lit custom shader costs ~7 s of web startup compile (see Batch.lit)
uniform vec3 deep_col : source_color = vec3(0.09, 0.42, 0.52);
uniform vec3 shallow_col : source_color = vec3(0.32, 0.74, 0.72);
uniform vec2 centre = vec2(0.0);
uniform vec2 radii = vec2(20.0, 15.0);
uniform float night = 0.0;
varying vec3 wpos;
void vertex() { wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; }
void fragment() {
	vec2 p = wpos.xz;
	float w = sin(p.x * 0.85 + TIME * 0.8) + sin(p.y * 1.25 - TIME * 0.6) + sin((p.x + p.y) * 0.55 + TIME * 1.1) + sin((p.x - p.y) * 1.7 - TIME * 1.6) * 0.5;
	float glint = smoothstep(1.9, 2.8, w);
	float e = length((p - centre) / radii);
	float shore = smoothstep(0.45, 0.85, e);
	vec3 base = mix(deep_col, shallow_col, shore);
	base += vec3(0.5, 0.55, 0.5) * glint * 0.5;
	base *= 1.0 - night * 0.55;
	ALBEDO = base * 0.9 + vec3(0.04, 0.07, 0.09) * glint;
	ALPHA = mix(0.88, 0.62, shore);
}
"""


# ---------------------------------------------------------------- jeti
static func _jeti(W) -> void:
	var t: Dictionary = Map.PLACES["tasik"]
	var door: Vector2 = t["door"]
	var z := door.y
	var x_start := door.x - 2.0  # land end
	var x_end := tc.x - trad.x * 0.1
	var y := 0.22
	var wood := Color("a07548")
	var dwood := Color("6b4a2f")
	var b := W.solid as Batch
	var ln := x_start - x_end
	var cx := (x_start + x_end) * 0.5
	for i in int(ln / 0.5):
		var px := x_start - 0.25 - i * 0.5
		b.bb(px, y - 0.05, z, 0.46, 0.06, 2.4, wood.lerp(dwood, (i % 3) * 0.12))
	b.bb(cx, y - 0.2, z - 1.0, ln, 0.12, 0.12, dwood)
	b.bb(cx, y - 0.2, z + 1.0, ln, 0.12, 0.12, dwood)
	var sh := BoxShape3D.new()
	sh.size = Vector3(ln, 0.3, 2.4)
	b.collider(Transform3D(Basis(), Vector3(cx, y - 0.15, z)), sh)
	# small ramp from the shore up onto the deck
	var rsh := BoxShape3D.new()
	rsh.size = Vector3(1.4, 0.12, 2.4)
	b.collider(Transform3D(Basis(Vector3.BACK, deg_to_rad(-9.0)), Vector3(x_start + 0.6, y * 0.5 - 0.02, z)), rsh)
	var px := x_start - 0.5
	while px > x_end:
		for sz in [-1.1, 1.1]:
			b.bb(px, -1.0, z + sz, 0.14, y + 1.0 + 0.9, 0.14, dwood)
		px -= 2.0
	# rails
	for sz in [-1.15, 1.15]:
		b.bb(cx, y + 0.85, z + sz, ln, 0.06, 0.06, wood)
	# little boat tied to the jeti
	var bx := cx - 1.0
	var bz := z + 3.3
	b.bb(bx, WATER_Y - 0.15, bz, 3.2, 0.5, 1.3, Color("c8483a"))
	b.bb(bx, WATER_Y + 0.15, bz, 3.3, 0.08, 1.4, Color("f4e6c8"))
	b.bb(bx + 1.8, WATER_Y - 0.05, bz, 0.8, 0.3, 0.7, Color("c8483a"))
	b.bb(bx, WATER_Y + 0.2, bz, 0.35, 0.08, 1.2, Color("9a6a3f"))
	U.lamp(W, x_start - 1.0, z + 1.35, y, 3.0)
	U.bench(W, x_start - 3.5, z - 1.7, 0.0)


# ---------------------------------------------------------------- far hills ring (visual only)
static func _hills(W) -> void:
	var hb := Batch.new()
	var rng := RandomNumberGenerator.new()
	rng.seed = 5
	for i in 34:
		var a := TAU * i / 34.0 + rng.randf_range(-0.05, 0.05)
		var dist := rng.randf_range(250.0, 300.0)
		var r := rng.randf_range(55.0, 95.0)
		var h := rng.randf_range(22.0, 52.0)
		var col := Color("4d8a5e").lerp(Color("3f7585"), rng.randf_range(0.0, 0.7))
		hb.cyl(Vector3(cos(a) * dist, -0.5, sin(a) * dist), r, h, col, 7, r * 0.12)
	hb.spawn(W, Batch.solid_mat(), "FarHills", false)
