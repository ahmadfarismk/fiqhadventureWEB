extends RefCounted
## Nature (G-004): trees, coconut palms, bushes, flower patches and grass tufts, all as MultiMeshInstance3D (one draw
## call per kind). Scatter rejects building footprints, roads, the tasik, the padang pitch and the spawn point.
## Trunks get cylinder colliders (layer 1) in W.solid so the child cannot walk through them.

const Batch := preload("res://world/batch.gd")
const U := preload("res://world/util.gd")
const T := preload("res://world/terrain.gd")


static func build(W) -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 42
	var spawn: Vector2 = Map.POINTS["spawn"]
	var padang := U.rect_of(Map.PLACES["padang"])

	var ok := func(p: Vector2, margin: float) -> bool:
		if absf(p.x) > 156.0 or absf(p.y) > 156.0:
			return false
		for r: Rect2 in W.blocked:
			if r.grow(margin).has_point(p):
				return false
		if T.on_road(p, 2.2 + margin):
			return false
		if T.lake_u(p.x, p.y) < 1.1:
			return false
		if padang.grow(1.5).has_point(p):
			return false
		if p.distance_to(spawn) < 4.0:
			return false
		return true

	# ---- trees (rain-tree / mangga shape)
	var tree_x: Array = []
	var tree_c: Array = []
	var trunks: Array = []
	var try := 0
	while tree_x.size() < 120 and try < 4000:
		try += 1
		var p := Vector2(rng.randf_range(-154, 154), rng.randf_range(-154, 154))
		if not ok.call(p, 1.5):
			continue
		var s := rng.randf_range(0.8, 1.35)
		tree_x.append(Transform3D(Basis(Vector3.UP, rng.randf() * TAU).scaled(Vector3(s, s * rng.randf_range(0.9, 1.15), s)), Vector3(p.x, 0, p.y)))
		tree_c.append(Color.WHITE.lerp(Color(0.85, 1.0, 0.8), rng.randf()).darkened(rng.randf() * 0.12))
		trunks.append([p, s])
	# an avenue along the main roads: a tree every ~14 m, 6.5 m off the centre line
	for r: Array in Map.ROADS:
		if r[4] < 6.5 or r[1] != r[3]:
			continue
		var x: float = minf(r[0], r[2]) + 10.0
		var k := 0
		while x < maxf(r[0], r[2]) - 10.0:
			var side := 1.0 if k % 2 == 0 else -1.0
			var p := Vector2(x + rng.randf_range(-2, 2), r[1] + side * (r[4] * 0.5 + 4.5 + rng.randf_range(0, 1.5)))
			if ok.call(p, 0.5):
				var s := rng.randf_range(0.85, 1.15)
				tree_x.append(Transform3D(Basis(Vector3.UP, rng.randf() * TAU).scaled(Vector3(s, s, s)), Vector3(p.x, 0, p.y)))
				tree_c.append(Color.WHITE)
				trunks.append([p, s])
			x += 14.0
			k += 1
	_mm(W, _tree_mesh(), Batch.leaf_mat(), tree_x, tree_c, true, "Pokok")
	for t: Array in trunks:
		var sh := CylinderShape3D.new()
		sh.radius = 0.35 * t[1]
		sh.height = 3.0
		W.solid.collider(Transform3D(Basis(), Vector3(t[0].x, 1.5, t[0].y)), sh)

	# ---- coconut palms: lakeside cluster + scattered
	var palm_x: Array = []
	var palm_c: Array = []
	var ptr: Array = []
	for i in 16:
		var a := TAU * i / 16.0 + rng.randf_range(-0.1, 0.1)
		var u := rng.randf_range(1.12, 1.4)
		var p := Vector2(T.tc.x + cos(a) * T.trad.x * u, T.tc.y + sin(a) * T.trad.y * u)
		if ok.call(p, 0.5):
			ptr.append(p)
	try = 0
	while ptr.size() < 60 and try < 3000:
		try += 1
		var p2 := Vector2(rng.randf_range(-154, 154), rng.randf_range(-154, 154))
		if ok.call(p2, 1.0):
			ptr.append(p2)
	for p: Vector2 in ptr:
		var s := rng.randf_range(0.85, 1.25)
		palm_x.append(Transform3D(Basis(Vector3.UP, rng.randf() * TAU).scaled(Vector3(s, s, s)), Vector3(p.x, 0, p.y)))
		palm_c.append(Color.WHITE.darkened(rng.randf() * 0.1))
		var sh := CylinderShape3D.new()
		sh.radius = 0.25 * s
		sh.height = 3.0
		W.solid.collider(Transform3D(Basis(), Vector3(p.x, 1.5, p.y)), sh)
	_mm(W, _palm_mesh(), Batch.leaf_mat(), palm_x, palm_c, true, "Kelapa")

	# ---- bushes
	var bx: Array = []
	var bc: Array = []
	try = 0
	while bx.size() < 220 and try < 4000:
		try += 1
		var p := Vector2(rng.randf_range(-154, 154), rng.randf_range(-154, 154))
		if not ok.call(p, 0.3) or p.distance_to(Map.POINTS["spawn"]) < 7.0:  # G-009: keep the spawn / prologue yard clear (Mak stood in a bush)
			continue
		var s := rng.randf_range(0.7, 1.4)
		bx.append(Transform3D(Basis(Vector3.UP, rng.randf() * TAU).scaled(Vector3(s, s, s)), Vector3(p.x, 0, p.y)))
		bc.append(Color.WHITE.lerp(Color(0.9, 1.05, 0.8), rng.randf()))
	_mm(W, _bush_mesh(), Batch.leaf_mat(), bx, bc, false, "Semak")

	# ---- flower patches (5 colours) and grass tufts
	var fcols := [Color("e85d8a"), Color("f2c200"), Color("f4f0e6"), Color("d6455a"), Color("8a4fd3")]
	for ci in fcols.size():
		var fx: Array = []
		var fc: Array = []
		try = 0
		while fx.size() < 26 and try < 2000:
			try += 1
			var p := Vector2(rng.randf_range(-154, 154), rng.randf_range(-154, 154))
			if not ok.call(p, 0.2):
				continue
			var s := rng.randf_range(0.8, 1.3)
			fx.append(Transform3D(Basis(Vector3.UP, rng.randf() * TAU).scaled(Vector3(s, s, s)), Vector3(p.x, 0, p.y)))
			fc.append(Color.WHITE)
		_mm(W, _flower_mesh(fcols[ci]), Batch.leaf_mat(), fx, fc, false, "Bunga%d" % ci)
	var gx: Array = []
	var gc: Array = []
	try = 0
	while gx.size() < 700 and try < 6000:
		try += 1
		var p := Vector2(rng.randf_range(-154, 154), rng.randf_range(-154, 154))
		if not ok.call(p, 0.0):
			continue
		var s := rng.randf_range(0.7, 1.5)
		gx.append(Transform3D(Basis(Vector3.UP, rng.randf() * TAU).scaled(Vector3(s, s, s)), Vector3(p.x, T.height(p.x, p.y), p.y)))
		gc.append(Color.WHITE.lerp(Color(0.85, 1.0, 0.7), rng.randf()))
	_mm(W, _grass_mesh(), Batch.leaf_mat(), gx, gc, false, "Rumput")


static func _mm(W, mesh: Mesh, mat: Material, xf: Array, colors: Array, cast: bool, nm: String) -> void:
	if xf.is_empty():
		return
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.mesh = mesh
	mm.instance_count = xf.size()
	for i in xf.size():
		mm.set_instance_transform(i, xf[i])
		mm.set_instance_color(i, colors[i])
	var mi := MultiMeshInstance3D.new()
	mi.name = nm
	mi.multimesh = mm
	mi.material_override = mat
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if cast else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	W.add_child(mi)
	W.mm_nodes.append(mi)


static func _tree_mesh() -> Mesh:
	var b := Batch.new()
	b.cyl(Vector3(0, 0, 0), 0.32, 3.4, Color("7a5434"), 6, 0.2)
	b.sphere(Vector3(0, 4.6, 0), 2.5, 1.7, 2.5, Color("3f8a45"), 3, 8)
	b.sphere(Vector3(1.5, 3.9, 0.6), 1.7, 1.2, 1.6, Color("4c9a4c"), 3, 7)
	b.sphere(Vector3(-1.4, 4.0, -0.7), 1.7, 1.3, 1.6, Color("377f40"), 3, 7)
	b.sphere(Vector3(0.2, 5.6, -0.3), 1.5, 1.0, 1.4, Color("5aa84f"), 3, 7)
	return b.mesh()


static func _palm_mesh() -> Mesh:
	var b := Batch.new()
	var top := Vector3.ZERO
	var segs := 7
	var cur := Vector3.ZERO
	for i in segs:
		var t0 := float(i) / segs
		var t1 := float(i + 1) / segs
		var p0 := Vector3(t0 * t0 * 1.3, t0 * 6.2, 0)
		var p1 := Vector3(t1 * t1 * 1.3, t1 * 6.2, 0)
		var r0 := lerpf(0.26, 0.14, t0)
		var r1 := lerpf(0.26, 0.14, t1)
		_tube(b, p0, p1, r0, r1, Color("9a7a58").lerp(Color("7a5d42"), float(i % 2) * 0.4))
		cur = p1
	top = cur
	for i in 9:
		var a := TAU * i / 9.0 + 0.3
		_frond(b, top, a, 2.9 + (i % 2) * 0.4)
	for i in 3:
		var a := TAU * i / 3.0
		b.sphere(top + Vector3(cos(a) * 0.28, -0.25, sin(a) * 0.28), 0.17, 0.17, 0.17, Color("6b8a3a"), 2, 5)
	return b.mesh()


static func _tube(b: Batch, p0: Vector3, p1: Vector3, r0: float, r1: float, color: Color) -> void:
	var sides := 6
	var hint := (p0 + p1) * 0.5
	for i in sides:
		var a0 := TAU * i / sides
		var a1 := TAU * (i + 1) / sides
		var o0 := Vector3(cos(a0), 0, sin(a0))
		var o1 := Vector3(cos(a1), 0, sin(a1))
		b.quad(p0 + o0 * r0, p0 + o1 * r0, p1 + o1 * r1, p1 + o0 * r1, hint, color)


static func _frond(b: Batch, base: Vector3, ang: float, length: float) -> void:
	var dir := Vector3(cos(ang), 0, sin(ang))
	var side := Vector3(-dir.z, 0, dir.x)
	var n := 5
	var prev_l := base
	var prev_r := base
	for i in n:
		var t := float(i + 1) / n
		var centre := base + dir * (length * t) + Vector3(0, 0.7 * sin(t * 2.0) - 1.6 * t * t, 0)
		var w := 0.55 * sin(minf(t * 1.15, 1.0) * PI) + 0.04
		var l := centre - side * w
		var r := centre + side * w
		var col := Color("3c8a3c").lerp(Color("6fae4a"), t * 0.7)
		var up := Vector3.UP
		b.quad(prev_l, prev_r, r, l, base - up * 2.0, col)
		prev_l = l
		prev_r = r


static func _bush_mesh() -> Mesh:
	var b := Batch.new()
	b.sphere(Vector3(0, 0.45, 0), 0.9, 0.6, 0.85, Color("3f8f48"), 2, 7)
	b.sphere(Vector3(0.55, 0.35, 0.3), 0.6, 0.45, 0.55, Color("4aa152"), 2, 6)
	b.sphere(Vector3(-0.5, 0.35, -0.2), 0.6, 0.42, 0.55, Color("367f3f"), 2, 6)
	return b.mesh()


static func _flower_mesh(petal: Color) -> Mesh:
	var b := Batch.new()
	b.sphere(Vector3(0, 0.12, 0), 0.5, 0.18, 0.5, Color("4a9a44"), 2, 6)
	for i in 6:
		var a := TAU * i / 6.0
		var r := 0.28 if i < 5 else 0.0
		var p := Vector3(cos(a) * r, 0.34 + (i % 2) * 0.07, sin(a) * r)
		b.sphere(p, 0.1, 0.07, 0.1, petal, 2, 5)
		b.sphere(p + Vector3(0, 0.03, 0), 0.04, 0.03, 0.04, Color("f2c200"), 1, 4)
	return b.mesh()


static func _grass_mesh() -> Mesh:
	var b := Batch.new()
	for i in 5:
		var a := TAU * i / 5.0
		var d := Vector3(cos(a), 0, sin(a))
		var s := Vector3(-d.z, 0, d.x)
		var h := 0.32 + (i % 3) * 0.1
		b.tri(d * 0.08 - s * 0.035, d * 0.08 + s * 0.035, d * 0.2 + Vector3(0, h, 0), Vector3(0, 1, 0) + d, Color("5aa043").lerp(Color("8cc75a"), (i % 2) * 0.6))
	return b.mesh()
