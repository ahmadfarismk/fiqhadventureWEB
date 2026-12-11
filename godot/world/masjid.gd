extends RefCounted
## Masjid Kampung Ilmu complex (G-004): hall with dome + two minarets, verandah arcade, interior (carpet saf rows, mihrab,
## mimbar at POINTS.masjidMimbar, pillars, chandeliers), the courtyard, broom stand (POINTS.sapuStesen) and the
## Tempat Wuduk pavilion with a row of taps at every POINTS.wudukPaip.
## RED LINE 1: nothing here shows a person praying. Only architecture. Arabic is never typed: no Arabic text in this file.
## The hall is walkable (door is a plain gap); the roof batch hides while the player is inside.
## Exposed via W: paip (Array[Node3D], one per POINTS.wudukPaip; node origin = water spout mouth, faces +Z).

const Batch := preload("res://world/batch.gd")
const U := preload("res://world/util.gd")


# ---------------------------------------------------------------- reusable interior pieces
## carpet with gold border and one cream line per saf row (rows run along x, spaced `spacing` in z)
static func carpet(b: Batch, r: Rect2, spacing: float) -> void:
	var y := 0.06
	b.slab(r.position.x, r.position.y, r.end.x, r.end.y, y, Color("2c7a58"))
	var g := Color("e3b84a")
	var bw := 0.12
	b.slab(r.position.x + 0.15, r.position.y + 0.15, r.end.x - 0.15, r.position.y + 0.15 + bw, y + 0.004, g)
	b.slab(r.position.x + 0.15, r.end.y - 0.15 - bw, r.end.x - 0.15, r.end.y - 0.15, y + 0.004, g)
	b.slab(r.position.x + 0.15, r.position.y + 0.15, r.position.x + 0.15 + bw, r.end.y - 0.15, y + 0.004, g)
	b.slab(r.end.x - 0.15 - bw, r.position.y + 0.15, r.end.x - 0.15, r.end.y - 0.15, y + 0.004, g)
	var z := r.position.y + spacing
	var line := Color("f1e8cf")
	while z < r.end.y - 0.4:
		b.slab(r.position.x + 0.5, z - 0.04, r.end.x - 0.5, z + 0.04, y + 0.006, line)
		z += spacing


## mihrab relief on a north wall (faces +z): dark niche panel, gold arch, two slim columns. z_in = inner wall face.
static func mihrab(b: Batch, cx: float, z_in: float, w: float, h: float) -> void:
	var spring := h - w * 0.5
	var zc := z_in + 0.05
	b.box(Vector3(cx, spring * 0.5, zc), Vector3(w, spring, 0.1), Color("14584a"))
	b.sphere(Vector3(cx, spring, zc), w * 0.5, w * 0.5, 0.06, Color("14584a"), 4, 12, true)
	b.arch(Vector3(cx, spring, zc + 0.06), w * 0.5, w * 0.5 + 0.35, 0.18, Color("e3b84a"), 12)
	for sx in [-1.0, 1.0]:
		b.cyl(Vector3(cx + sx * (w * 0.5 + 0.18), 0, zc + 0.1), 0.14, spring, Color("e3b84a"), 8)
		b.box(Vector3(cx + sx * (w * 0.5 + 0.18), spring, zc + 0.1), Vector3(0.4, 0.16, 0.3), Color("f4e6c8"))
	b.box(Vector3(cx, 0.2, zc + 0.15), Vector3(w + 0.8, 0.4, 0.3), Color("f4e6c8"))


# ---------------------------------------------------------------- the complex
static func build(W) -> void:
	_masjid(W)
	_plaza(W)
	_wuduk(W)


static func _masjid(W) -> void:
	var p: Dictionary = Map.PLACES["masjid"]
	var r := U.rect_of(p)
	var cx := r.get_center().x
	var cz := r.get_center().y
	var bld: Dictionary = W.new_building("masjid", r)
	var wb: Batch = bld["wb"]
	var rb: Batch = bld["rb"]
	var ds := U.door_side(p)
	var t := 0.5
	var H := 7.0
	var white := U.c(0xf6f1e4)
	var door := {"side": ds["side"], "u": ds["u"], "w": 3.4, "h": 3.6}
	# e/w windows through the util (rectangular); n/s get arched windows below
	var ew := {"e": [], "w": []}
	for i in 5:
		var z := r.position.y + 5.0 + i * 5.0
		ew["e"].append(z)
		ew["w"].append(z)
	U.walls(W, wb, r, t, 0.0, H, white, door, ew, U.c(U.TEAL), 2.4, 2.6)
	# arched windows on the north and south walls
	for k in 6:
		var x := r.position.x + 4.0 + k * ((r.size.x - 8.0) / 5.0)
		for side in ["n", "s"]:
			if side == "s" and absf(x - cx) < 3.0:
				continue
			var zf := r.position.y if side == "n" else r.end.y
			var sg := -1.0 if side == "n" else 1.0
			var fz := zf - sg * t * 0.5
			for face in [-1.0, 1.0]:
				var zz: float = fz + face * (t * 0.5 + 0.02)
				W.glow.box(Vector3(x, 3.7, zz), Vector3(1.2, 2.6, 0.03), U.c(U.GLASS))
				W.glow.sphere(Vector3(x, 5.0, zz), 0.6, 0.6, 0.03, U.c(U.GLASS), 2, 8, true)
				wb.arch(Vector3(x, 5.0, zz + face * 0.02), 0.6, 0.82, 0.1, Color("e3b84a"), 8)
				wb.box(Vector3(x, 2.35, zz), Vector3(1.5, 0.12, 0.12), Color("e3b84a"))
	# door arch decoration above the entrance
	wb.arch(Vector3(cx, 3.6, r.end.y + 0.05), 1.7, 2.05, 0.25, Color("e3b84a"), 12)
	W.glow.sphere(Vector3(cx, 3.62, r.end.y + 0.06), 1.7, 1.7, 0.03, U.c(0xb9d8e6), 3, 12, true)
	# interior floor: marble, carpet with saf rows, pillars, chandeliers
	var inner := r.grow(-t)
	wb.slab(inner.position.x, inner.position.y, inner.end.x, inner.end.y, 0.045, Color("efe6d0"))
	for i in int(inner.size.x / 2.0):
		wb.slab(inner.position.x + i * 2.0 + 0.95, inner.position.y, inner.position.x + i * 2.0 + 1.05, inner.end.y, 0.047, Color("ddd2b8"))
	carpet(wb, Rect2(cx - 15.0, -89.0, 30.0, 25.5), 1.2)
	for sx in [-9.5, 9.5]:
		for pz in [-70.0, -78.0, -86.0]:
			wb.cyl(Vector3(sx, 0.05, pz), 0.5, 6.4, white, 10, 0.42, true)
			wb.box(Vector3(sx, 0.2, pz), Vector3(1.2, 0.3, 1.2), Color("e3b84a"))
			wb.box(Vector3(sx, 6.4, pz), Vector3(1.3, 0.3, 1.3), Color("e3b84a"))
	for cxx in [0.0, -9.5, 9.5]:
		W.lampb.sphere(Vector3(cxx, 5.2, -78.0), 0.55, 0.45, 0.55, Color("fff2c0"), 3, 8)
		wb.cyl(Vector3(cxx, 5.65, -78.0), 0.03, 1.5, Color("3a3f4a"), 4)
		wb.cyl(Vector3(cxx, 5.0, -78.0), 0.7, 0.12, Color("e3b84a"), 10, 0.5)
	W.add_light(Vector3(0, 5.0, -80.0), 26.0, 1.9, true)
	W.add_light(Vector3(0, 5.0, -69.0), 22.0, 1.6, true)
	# mihrab + mimbar at POINTS.masjidMimbar
	mihrab(wb, cx, r.position.y + t, 3.6, 5.6)
	var mp: Vector2 = Map.POINTS["masjidMimbar"]
	_mimbar(wb, mp.x, r.position.y + t + 0.1)
	# bookshelves, clock, rak kasut inside the door
	U.shelf(wb, r.end.x - t - 0.35, 0.0, -72.0, 0.5, 3.0, 2.0, 0.0, true, 4)
	U.shelf(wb, r.position.x + t + 0.35, 0.0, -72.0, 0.5, 3.0, 2.0, 0.0, true, 4)
	wb.bb(cx, 4.9, r.position.y + t + 0.05, 0.9, 0.9, 0.08, Color("f4efe0"))  # jam dinding
	for sx in [-5.5, 5.5]:
		wb.bb(cx + sx, 0, r.end.y - t - 0.6, 3.0, 0.9, 0.5, Color("9a6a3f"), true)
		for k in 6:
			wb.bb(cx + sx - 1.2 + k * 0.45, 0.9, r.end.y - t - 0.6, 0.3, 0.1, 0.35, U.c(U.BOOKS[k % 8]))
	# roof: flat deck + parapet, central dome on a drum, four corner domelets
	var ry := H
	rb.bb(cx, ry, cz, r.size.x + 0.8, 0.4, r.size.y + 0.8, Color("efe6d0"))
	for s in [[0.0, -1.0, r.size.x + 0.8, 0.4], [0.0, 1.0, r.size.x + 0.8, 0.4]]:
		rb.bb(cx, ry + 0.4, cz + s[1] * (r.size.y * 0.5 + 0.2), s[2], 0.6, 0.4, Color("f6f1e4"))
	for s in [-1.0, 1.0]:
		rb.bb(cx + s * (r.size.x * 0.5 + 0.2), ry + 0.4, cz, 0.4, 0.6, r.size.y + 0.8, Color("f6f1e4"))
	rb.cyl(Vector3(cx, ry + 0.4, cz), 6.8, 1.6, Color("f6f1e4"), 16)
	rb.sphere(Vector3(cx, ry + 2.0, cz), 6.8, 6.2, 6.8, Color("2f8f63"), 6, 16, true)
	rb.cyl(Vector3(cx, ry + 8.0, cz), 0.18, 1.6, Color("e3b84a"), 6, 0.05)
	rb.sphere(Vector3(cx, ry + 8.1, cz), 0.3, 0.3, 0.3, Color("e3b84a"), 2, 6)
	for sx in [-1.0, 1.0]:
		for sz in [-1.0, 1.0]:
			var dx: float = cx + sx * (r.size.x * 0.5 - 2.2)
			var dz: float = cz + sz * (r.size.y * 0.5 - 2.2)
			rb.cyl(Vector3(dx, ry + 0.4, dz), 2.2, 1.0, Color("f6f1e4"), 10)
			rb.sphere(Vector3(dx, ry + 1.4, dz), 2.2, 2.0, 2.2, Color("2f8f63"), 4, 10, true)
			rb.cyl(Vector3(dx, ry + 3.4, dz), 0.1, 0.8, Color("e3b84a"), 5, 0.04)
	# verandah arcade across the front (south): columns, arches, flat roof, frieze, name sign
	var vz := r.end.y + 2.8
	var spans := [-15.0, -11.0, -7.0, -3.0, 3.0, 7.0, 11.0, 15.0]
	for x: float in spans:
		W.solid.cyl(Vector3(x, 0.0, vz), 0.32, 3.8, Color("f6f1e4"), 10, 0.3, true)
		W.solid.bb(x, 0.0, vz, 0.8, 0.3, 0.8, Color("e3b84a"))
		W.solid.bb(x, 3.8, vz, 0.8, 0.25, 0.8, Color("e3b84a"))
	for i in [0, 1, 2, 4, 5, 6]:
		var xm: float = (spans[i] + spans[i + 1]) * 0.5
		W.solid.arch(Vector3(xm, 3.9, vz), 1.4, 1.75, 0.35, Color("f6f1e4"), 10)
	W.solid.bb(cx, 4.05, vz, 6.0, 0.5, 0.4, Color("f6f1e4"))  # lintel over the entrance
	W.solid.bb(cx, 5.5, vz, 32.4, 0.5, 0.45, Color("f6f1e4"))  # frieze
	W.solid.bb(cx, 5.8, (vz + r.end.y) * 0.5, 32.4, 0.25, vz - r.end.y + 0.9, Color("efe6d0"))
	# verandah floor (stone) + ceiling lights as emissive blocks
	W.solid.slab(cx - 16.2, r.end.y, cx + 16.2, vz + 0.45, 0.06, Color("e6d8b0"))
	for x in [-12.0, 12.0]:
		W.lampb.box(Vector3(x, 4.5, (vz + r.end.y) * 0.5), Vector3(0.4, 0.4, 0.4), Color("fff2c0"))
	U.signboard(W, "Masjid Kampung Ilmu", Vector3(cx, 6.5, vz + 0.4), 0.0, 8.0, U.DGREEN)
	W.add_light(Vector3(cx, 4.2, (vz + r.end.y) * 0.5), 14.0, 0.8, true)
	# minarets
	for sx in [-1.0, 1.0]:
		_minaret(W, cx + sx * (r.size.x * 0.5 + 3.6), r.end.y + 1.0)
	# collider for the hall roof edge is not needed (cannot be reached); entrance step markers
	for sx in [-1.0, 1.0]:
		U.bin(W, cx + sx * 3.5, vz + 1.5, U.GREEN)


static func _mimbar(b: Batch, x: float, z_back: float) -> void:
	var wood := Color("8a5a34")
	var gold := Color("e3b84a")
	var zc := z_back + 0.8
	b.bb(x, 0, zc, 1.7, 1.3, 1.6, wood, true)  # platform block
	for i in 3:
		b.bb(x, 0, zc + 0.8 + 0.25 + i * 0.5, 1.5, 0.35 + i * 0.32, 0.5, wood.lightened(0.05 * i))
	var sh := BoxShape3D.new()
	sh.size = Vector3(1.7, 1.0, 1.6 + 1.5)
	b.collider(Transform3D(Basis(), Vector3(x, 0.5, zc + 0.7)), sh)
	for sx in [-1.0, 1.0]:
		b.bb(x + sx * 0.9, 0, zc + 0.9, 0.1, 1.5, 2.5, wood.darkened(0.1))
		b.bb(x + sx * 0.8, 1.3, zc - 0.5, 0.08, 1.6, 0.08, gold)
	b.bb(x, 1.3, zc - 0.78, 1.6, 1.7, 0.1, wood.darkened(0.15))  # back rest
	b.hip(x, 2.9, zc - 0.05, 1.9, 1.7, 0.7, 0.1, gold)


static func _minaret(W, x: float, z: float) -> void:
	var white := Color("f6f1e4")
	var teal := Color("186a72")
	var gold := Color("e3b84a")
	var s := W.solid as Batch
	s.cyl(Vector3(x, 0, z), 1.9, 1.2, Color("efe6d0"), 8, 1.7, true)
	s.cyl(Vector3(x, 1.2, z), 1.55, 12.0, white, 8, 1.3)
	for i in 4:
		s.cyl(Vector3(x, 3.0 + i * 3.0, z), 1.6 - i * 0.07, 0.35, teal, 8, 1.58 - i * 0.07)
	for i in 3:
		W.glow.box(Vector3(x, 4.2 + i * 3.2, z + 1.45), Vector3(0.35, 1.0, 0.04), Color("9cc7dc"))
	s.cyl(Vector3(x, 13.2, z), 2.1, 0.4, gold, 8, 2.1)
	s.cyl(Vector3(x, 13.6, z), 2.0, 0.9, Color("efe6d0"), 8, 2.0)
	for k in 8:
		var a := TAU * k / 8.0
		s.bb(x + cos(a) * 1.95, 13.6, z + sin(a) * 1.95, 0.12, 0.9, 0.12, gold)
	s.cyl(Vector3(x, 14.5, z), 2.1, 0.2, gold, 8, 2.1)
	s.cyl(Vector3(x, 14.7, z), 1.1, 3.0, white, 8, 1.0)
	s.sphere(Vector3(x, 17.7, z), 1.25, 1.5, 1.25, Color("2f8f63"), 4, 8, true)
	s.cyl(Vector3(x, 19.1, z), 0.08, 1.4, gold, 5, 0.03)
	s.sphere(Vector3(x, 19.2, z), 0.2, 0.2, 0.2, gold, 2, 6)


# ---------------------------------------------------------------- courtyard + broom stand
static func _plaza(W) -> void:
	var s := W.solid as Batch
	var pav := Color("cbbf9c")  # a little darker: at 10:00 the old e6d8b0 burnt out to flat white
	s.slab(-26.0, -62.8, 36.0, -44.0, 0.062, pav)
	var x := -26.0
	var k := 0
	while x < 36.0:
		s.slab(x + 0.95, -62.8, x + 1.05, -44.0, 0.064, Color("b8ab86"))
		x += 2.0
		k += 1
	# border + planter beds
	for sx in [-1.0, 1.0]:
		for i in 4:
			var bx: float = sx * (6.0 + i * 5.0)
			if absf(bx) < 4.0:
				continue
			s.bb(bx, 0, -46.2, 2.4, 0.4, 0.9, Color("a8a090"), true)
			s.sphere(Vector3(bx, 0.7, -46.2), 0.9, 0.5, 0.45, Color("3f8f48"), 2, 7)
			s.sphere(Vector3(bx + 0.3, 0.95, -46.2), 0.25, 0.2, 0.25, Color("e85d8a"), 1, 5)
	for lx in [-20.0, -10.0, 10.0, 20.0, 30.0]:
		U.lamp(W, lx, -46.0)
	U.bench(W, -14.0, -47.5, 0.0)
	U.bench(W, 14.0, -47.5, 0.0)
	U.flag(W, -22.0, -60.0, 9.0, 0.0)
	# broom stand at POINTS.sapuStesen: tiled mat, wooden rack with brooms leaning
	var sp: Vector2 = Map.POINTS["sapuStesen"]
	s.slab(sp.x - 1.2, sp.y - 1.2, sp.x + 1.2, sp.y + 1.2, 0.07, Color("d5c59a"))
	s.bb(sp.x, 0, sp.y - 0.9, 2.0, 1.3, 0.1, U.c(U.WOOD), true)
	for i in 3:
		var bxx := sp.x - 0.6 + i * 0.6
		s.bb(bxx, 0.0, sp.y - 0.82, 0.05, 1.5, 0.05, U.c(U.DWOOD))
		s.cyl(Vector3(bxx, 0.0, sp.y - 0.82), 0.12, 0.4, Color("c8a24a"), 6, 0.06)
	s.bb(sp.x + 1.6, 0, sp.y + 0.2, 0.5, 0.5, 0.5, Color("2c6bd6"), true)  # bakul sampah
	U.signboard(W, "Tempat Sapu", Vector3(sp.x, 1.9, sp.y - 0.9), 0.0, 1.8, U.DGREEN)


# ---------------------------------------------------------------- tempat wuduk
static func _wuduk(W) -> void:
	var p: Dictionary = Map.PLACES["wuduk"]
	var r := U.rect_of(p)
	var cx := r.get_center().x
	var bld: Dictionary = W.new_building("wuduk", Rect2(r.position.x - 1.0, r.position.y - 0.5, r.size.x + 2.0, r.size.y + 1.0))
	var wb: Batch = bld["wb"]
	var rb: Batch = bld["rb"]
	var x0 := r.position.x - 1.0
	var x1 := r.end.x + 1.0
	var z0 := r.position.y - 0.5
	var z1 := r.end.y + 0.5
	# floor tiles (checker) + gutter + drain grates
	for i in int(x1 - x0):
		for j in int(z1 - z0):
			wb.slab(x0 + i, z0 + j, x0 + i + 1.0, z0 + j + 1.0, 0.065, Color("e8efef") if (i + j) % 2 == 0 else Color("7fb6b8"))
	wb.slab(x0, -51.15, x1, -50.8, 0.07, Color("4a5560"))
	for i in int((x1 - x0) / 0.5):
		wb.slab(x0 + i * 0.5 + 0.2, -51.13, x0 + i * 0.5 + 0.3, -50.82, 0.072, Color("8a95a0"))
	# posts + roof
	for px in [x0 + 0.3, x1 - 0.3]:
		for pz in [z0 + 0.3, z1 - 0.3]:
			wb.cyl(Vector3(px, 0.0, pz), 0.18, 3.2, U.c(U.DWOOD), 8, 0.16, true)
	wb.cyl(Vector3(cx, 0.0, z0 + 0.3), 0.18, 3.2, U.c(U.DWOOD), 8, 0.16, true)
	rb.bb(cx, 3.2, z0 + 0.3, x1 - x0, 0.3, 0.3, U.c(U.WOOD))
	rb.bb(cx, 3.2, z1 - 0.3, x1 - x0, 0.3, 0.3, U.c(U.WOOD))
	rb.gable(cx, 3.4, (z0 + z1) * 0.5, x1 - x0, z1 - z0, 1.6, 0.7, U.c(0x2f6f73), true)
	# The roof batch gets no physics body, so the camera arm slid inside the roof and the screen went dark teal
	# (web play-through Dec 11). A thin collider at eave height stops the camera under the roof; far above the child.
	var eave := BoxShape3D.new()
	eave.size = Vector3(x1 - x0 + 1.4, 0.12, z1 - z0 + 1.4)
	wb.collider(Transform3D(Basis(), Vector3(cx, 3.42, (z0 + z1) * 0.5)), eave)
	# tap wall (low tiled partition) with trough on the south face; taps stand-points are at z = -52
	var wz := -53.55
	wb.bb(cx, 0, wz, x1 - x0 - 0.6, 1.4, 0.3, Color("f2f4f2"), true)
	wb.bb(cx, 1.4, wz, x1 - x0 - 0.5, 0.08, 0.38, Color("2f8f63"))
	wb.bb(cx, 0, -53.1, x1 - x0 - 0.8, 0.42, 0.7, Color("c9d2d6"), true)  # trough block
	wb.slab(x0 + 0.5, -53.4, x1 - 0.5, -52.78, 0.43, Color("5a8fa0"))  # water-coloured basin surface
	# wooden ledge (low bench) for washing feet, split to keep the door gap open
	for seg in [[x0 + 0.6, cx - 1.4], [cx + 1.4, x1 - 0.6]]:
		wb.bb((seg[0] + seg[1]) * 0.5, 0, -50.25, seg[1] - seg[0], 0.38, 0.38, U.c(U.LWOOD), true)
	# taps (paip)
	W.paip.clear()
	var i := 0
	for pt: Vector2 in Map.POINTS["wudukPaip"]:
		var tap := Node3D.new()
		tap.name = "Paip_%d" % (i + 1)
		tap.position = Vector3(pt.x, 1.0, -53.0)
		tap.scale = Vector3.ONE * 1.5
		var tb := Batch.new()
		var metal := Color("b8c0c8")
		tb.box(Vector3(0, 0.1, -0.2), Vector3(0.08, 0.08, 0.44), metal)  # pipe out of the wall
		tb.box(Vector3(0, 0.03, -0.02), Vector3(0.1, 0.1, 0.1), metal)  # spout end
		tb.cyl(Vector3(0, 0.14, -0.2), 0.03, 0.12, Color("2c6bd6"), 5)  # handle stem
		tb.box(Vector3(0, 0.27, -0.2), Vector3(0.2, 0.05, 0.05), Color("2c6bd6"))  # handle
		tb.cyl(Vector3(0, 0.1, -0.42), 0.07, 0.24, metal, 6)  # riser against the wall
		tb.spawn(tap, Batch.solid_mat(), "Tap", false)
		var m := Marker3D.new()
		m.name = "Mulut"  # water leaves here
		m.position = Vector3(0, -0.02, 0)
		tap.add_child(m)
		W.add_child(tap)
		W.paip.append(tap)
		i += 1
	# sign + light + small shoe rack
	U.signboard(W, "Tempat Wuduk", Vector3(cx, 3.75, z1 - 0.2), 0.0, 3.4, 0x186a72)
	W.add_light(Vector3(cx, 3.0, -54.0), 13.0, 1.0, true)
	wb.bb(x0 + 1.0, 0, z1 - 0.6, 1.8, 0.5, 0.5, U.c(U.DWOOD), true)  # rak kasut
	U.lamp(W, x1 + 1.2, -49.5)
