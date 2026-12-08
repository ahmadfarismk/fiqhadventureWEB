extends RefCounted
## Buildings (G-004): kampung houses on low stilts (rumahSaya + the 9 RUMAH plots), Surau, Sekolah KAFA, Perpustakaan,
## Kedai Baju, Kedai Runcit, Balai Raya. Every enterable building is a "building" (W.new_building): walls + furniture batch
## (collider) and a roof batch that hides while the player is inside. Doors are plain gaps (no leaf) so interiors stay walkable.
## Footprints and doors come from Map.PLACES / Map.RUMAH and are never moved.
## Exposes via W: papan (sekolah whiteboard Node3D, 3 x 1.4 m, +Z face), balai_papan (notice board), raised[] floors.

const Batch := preload("res://world/batch.gd")
const U := preload("res://world/util.gd")
const Masjid := preload("res://world/masjid.gd")
const Perabot := preload("res://perabot/perabot.gd")

const STILT := 0.6


static func build(W) -> void:
	Masjid.build(W)
	house(W, "rumahSaya", Map.PLACES["rumahSaya"], 0, 0, true)
	var i := 0
	for r: Dictionary in Map.RUMAH:
		house(W, str(r["id"]), {"c": r["c"], "size": Vector2(10, 8), "door": r["door"]}, (i * 3 + 1) % U.WALLS.size(), (i * 2) % U.ROOFS.size(), false, i + 1)
		i += 1
	surau(W)
	sekolah(W)
	perpustakaan(W)
	kedai(W)
	runcit(W)
	balai(W)


# ------------------------------------------------------------------ shared room maker
static func spread(a0: float, a1: float, n: int, skip_u := -9999.0, skip_r := 1.7) -> Array:
	var out: Array = []
	for i in n:
		var u := a0 + (a1 - a0) * (i + 0.5) / n
		if absf(u - skip_u) > skip_r:
			out.append(u)
	return out


## wins for every side of rect r; door side skips the door
static func auto_wins(r: Rect2, ds: Dictionary, nx: int, nz: int) -> Dictionary:
	var w := {
		"n": spread(r.position.x + 1.2, r.end.x - 1.2, nx),
		"s": spread(r.position.x + 1.2, r.end.x - 1.2, nx),
		"w": spread(r.position.y + 1.2, r.end.y - 1.2, nz),
		"e": spread(r.position.y + 1.2, r.end.y - 1.2, nz),
	}
	w[ds["side"]] = spread(r.position.x + 1.2, r.end.x - 1.2, nx, ds["u"]) if ds["side"] in ["n", "s"] else spread(r.position.y + 1.2, r.end.y - 1.2, nz, ds["u"])
	return w


static func room(W, key: String, p: Dictionary, o: Dictionary) -> Dictionary:
	var r := U.rect_of(p)
	var bld: Dictionary = W.new_building(key, r)
	var ds := U.door_side(p)
	var t: float = o.get("t", 0.3)
	var H: float = o.get("H", 3.6)
	var door := {"side": ds["side"], "u": ds["u"], "w": o.get("dw", 1.8), "h": o.get("dh", 2.4)}
	var wb: Batch = bld["wb"]
	var plinth := U.c(o["plinth"]) if o.has("plinth") else Color(0, 0, 0, 0)
	U.walls(W, wb, r, t, 0.0, H, U.c(o["wall"]), door, o.get("wins", auto_wins(r, ds, o.get("nx", 3), o.get("nz", 2))), plinth)
	var inner := r.grow(-t)
	wb.slab(inner.position.x, inner.position.y, inner.end.x, inner.end.y, 0.045, U.c(o.get("floor", 0xd9cdb4)))
	W.raised.append({"rect": inner, "h": 0.06})  # NPCs stand on the floor slab, not the terrain under it
	var rb: Batch = bld["rb"]
	var roof := U.c(o.get("roof", 0xc25b3c))
	if o.get("hip", false):
		rb.hip(r.get_center().x, H, r.get_center().y, r.size.x, r.size.y, o.get("rise", 2.0), o.get("over", 0.6), roof)
	else:
		rb.gable(r.get_center().x, H, r.get_center().y, r.size.x, r.size.y, o.get("rise", 2.0), o.get("over", 0.6), roof, r.size.x >= r.size.y)
	bld["ds"] = ds
	bld["door"] = door
	bld["t"] = t
	bld["H"] = H
	return bld


## board above the door on the outside
static func door_sign(W, text: String, r: Rect2, ds: Dictionary, y: float, w := 3.4, bg := U.TEAL) -> void:
	var side: String = ds["side"]
	var u: float = ds["u"]
	var pos := Vector3.ZERO
	var yaw := 0.0
	match side:
		"s":
			pos = Vector3(u, y, r.end.y + 0.12)
			yaw = 0.0
		"n":
			pos = Vector3(u, y, r.position.y - 0.12)
			yaw = PI
		"e":
			pos = Vector3(r.end.x + 0.12, y, u)
			yaw = PI * 0.5
		_:
			pos = Vector3(r.position.x - 0.12, y, u)
			yaw = -PI * 0.5
	U.signboard(W, text, pos, yaw, w, bg)


static func awning(W, r: Rect2, ds: Dictionary, w: float, col_a: int, col_b: int, y := 2.7) -> void:
	# striped shop awning over the door (solid batch), sloping out
	var d := U.side_dir(ds["side"])
	var u: float = ds["u"]
	var edge := r.end.y if ds["side"] == "s" else (r.position.y if ds["side"] == "n" else (r.end.x if ds["side"] == "e" else r.position.x))
	var stripes := int(w / 0.5)
	for i in stripes:
		var o := -w * 0.5 + (i + 0.5) * (w / stripes)
		var col := U.c(col_a if i % 2 == 0 else col_b)
		var ctr := Vector3.ZERO
		var size := Vector3.ZERO
		if ds["side"] in ["n", "s"]:
			ctr = Vector3(u + o, y, edge + d.y * 0.9)
			size = Vector3(w / stripes, 0.06, 1.8)
		else:
			ctr = Vector3(edge + d.x * 0.9, y, u + o)
			size = Vector3(1.8, 0.06, w / stripes)
		W.solid.box(ctr, size, col)


# ------------------------------------------------------------------ kampung house
static func stairs(W, wb: Batch, side: String, u: float, edge: float, fy: float, width := 1.7, steps := 3, run := 0.45) -> void:
	var d := U.side_dir(side)
	var dir := Vector3(d.x, 0, d.y)
	var L := run * (steps + 1)
	for i in steps:
		var top := fy * (1.0 - float(i + 1) / (steps + 1))
		var off := run * (i + 0.5)
		var pos := Vector3.ZERO
		var sz := Vector3.ZERO
		if side in ["n", "s"]:
			pos = Vector3(u, top * 0.5, edge + d.y * off)
			sz = Vector3(width, top, run)
		else:
			pos = Vector3(edge + d.x * off, top * 0.5, u)
			sz = Vector3(run, top, width)
		wb.box(pos, sz, U.c(0xb8b2a4))
	var th := atan2(fy, L)
	var along := dir * cos(th) + Vector3.DOWN * sin(th)
	var bx := Vector3.UP.cross(along).normalized()
	var by := along.cross(bx)
	var mid := Vector3(edge, fy * 0.5, u) + dir * (L * 0.5)
	if side in ["n", "s"]:
		mid = Vector3(u, fy * 0.5, edge) + dir * (L * 0.5)
	var sh := BoxShape3D.new()
	sh.size = Vector3(width, 0.2, sqrt(L * L + fy * fy))
	wb.collider(Transform3D(Basis(bx, by, along), mid - by * 0.1), sh)
	# side rails
	for sg in [-1.0, 1.0]:
		var o := Vector3(sg * (width * 0.5 + 0.04), 0, 0) if side in ["n", "s"] else Vector3(0, 0, sg * (width * 0.5 + 0.04))
		var p0 := (Vector3(u, 0, edge) if side in ["n", "s"] else Vector3(edge, 0, u)) + o
		wb.cyl(p0 + Vector3(0, fy, 0), 0.04, 0.8, U.c(U.DWOOD), 5)
		wb.cyl(p0 + dir * L + Vector3(0, 0, 0), 0.04, 0.8, U.c(U.DWOOD), 5)
		wb.box(p0 + dir * (L * 0.5) + Vector3(0, fy * 0.5 + 0.8, 0), Vector3(0.05, 0.05, L) if side in ["n", "s"] else Vector3(L, 0.05, 0.05), U.c(U.WOOD))


static func house(W, key: String, p: Dictionary, wall_i: int, roof_i: int, is_home: bool, number := 0) -> void:
	var fy := STILT
	var r := U.rect_of(p)
	var bld: Dictionary = W.new_building(key, r)
	var wb: Batch = bld["wb"]
	var rb: Batch = bld["rb"]
	var ds := U.door_side(p)
	var cx := r.get_center().x
	var cz := r.get_center().y
	var t := 0.2
	var wall := U.c(U.WALLS[wall_i])
	var door := {"side": ds["side"], "u": ds["u"], "w": 1.3, "h": 2.1}
	# posts + floor
	var px := r.position.x + 0.4
	while px <= r.end.x - 0.3:
		var pz := r.position.y + 0.4
		while pz <= r.end.y - 0.3:
			wb.cyl(Vector3(px, 0, pz), 0.11, fy, U.c(U.DWOOD), 6)
			pz += (r.size.y - 0.8) / 2.0
		px += (r.size.x - 0.8) / 3.0
	wb.bb(cx, fy - 0.16, cz, r.size.x + 0.1, 0.16, r.size.y + 0.1, U.c(U.DWOOD), true)
	var inner := r.grow(-t)
	wb.slab(inner.position.x, inner.position.y, inner.end.x, inner.end.y, fy + 0.012, U.c(0xb08458))
	# walls (top 2.7 m), wooden plinth band
	var wins := auto_wins(r, ds, 3, 2)
	U.walls(W, wb, r, t, fy, 2.7, wall, door, wins, U.c(U.WOOD), 1.0, 1.1)
	stairs(W, wb, ds["side"], ds["u"], (r.position.y if ds["side"] == "n" else r.end.y) if ds["side"] in ["n", "s"] else (r.end.x if ds["side"] == "e" else r.position.x), fy)
	# roof: tall gable, ridge cap, little vent gable
	var roof := U.c(U.ROOFS[roof_i])
	rb.gable(cx, fy + 2.7, cz, r.size.x, r.size.y, 1.9, 0.75, roof, true)
	rb.bb(cx, fy + 2.7 + 1.9 - 0.02, cz, r.size.x + 1.5, 0.12, 0.3, roof.darkened(0.25))
	rb.bb(cx - r.size.x * 0.5 - 0.7, fy + 2.7 + 0.0, cz, 0.06, 1.7, 0.06, roof.darkened(0.2))
	# interior
	var y0 := fy + 0.012
	var rug := U.c(0x2f6f73) if wall_i % 2 == 0 else U.c(0xa3402f)
	wb.slab(cx - 2.2, cz - 1.5, cx + 2.2, cz + 1.5, y0 + 0.01, rug)
	wb.slab(cx - 1.9, cz - 1.2, cx + 1.9, cz + 1.2, y0 + 0.012, U.c(0xf2dca0))
	# furniture: perabot/perabot.gd (Daniel). Pieces stand against the walls, clear of the windows.
	if is_home:
		# katil exactly at POINTS.rumahKatil
		var k: Vector2 = Map.POINTS["rumahKatil"]
		Perabot.katil(wb, k.x, y0, k.y, U.c(0x2c6bd6))
		Perabot.meja_belajar(wb, cx + 3.6, y0, inner.position.y + 0.35, 0.0)  # under the north window
		Perabot.kerusi(wb, cx + 3.6, y0, inner.position.y + 1.05, 0.0)
		Perabot.jam_dinding(wb, cx + 1.6, y0 + 2.05, inner.position.y + 0.03, 0.0)
		Perabot.rak_buku(wb, inner.end.x - 0.2, y0, cz, -PI * 0.5, 2.0, 1.9, 4)  # between the east windows
		Perabot.dapur(wb, cx + 3.6, y0, inner.end.y - 0.31, PI)
		Perabot.almari(wb, inner.position.x + 0.75, y0, inner.end.y - 0.31, PI)
		Perabot.meja_kopi(wb, cx - 0.5, y0, cz - 0.3)
		for kp: Vector2 in [Vector2(-0.5, 0.6), Vector2(-1.5, -0.3), Vector2(0.5, -0.3)]:
			Perabot.kusyen(wb, cx + kp.x, y0, cz + kp.y, U.c(0xc25b3c) if kp.y > 0.0 else U.c(0x2f6f73))
	else:
		Perabot.meja_kopi(wb, cx, y0, cz - 0.5, 1.1, 0.8, 0.42)
		Perabot.kusyen(wb, cx, y0, cz + 0.35, U.c(U.BOOKS[number % U.BOOKS.size()]))
		Perabot.almari(wb, inner.position.x + 0.75, y0, inner.end.y - 0.31, PI, 1.4, 0.55)
		Perabot.katil(wb, cx + 2.6, y0, cz + 2.9, U.c(0xd6455a))
	# yard: fence with a gate, pot plants, clothesline
	var yard := r.grow_individual(2.5, 3.2, 2.5, 3.0)
	U.fence_rect(W, yard, ds["side"], ds["u"], 2.6)
	W.blocked.append(yard)
	var st: Vector2 = Vector2(ds["u"], yard.position.y if ds["side"] == "n" else yard.end.y)
	U.lamp(W, st.x + 2.2, st.y - (0.6 if ds["side"] == "n" else -0.6))
	for sg in [-1.0, 1.0]:
		W.solid.sphere(Vector3(ds["u"] + sg * 1.3, 0.35, (r.position.y - 0.9) if ds["side"] == "n" else (r.end.y + 0.9)), 0.35, 0.3, 0.35, Color("3f8f48"), 2, 6)
		W.solid.sphere(Vector3(ds["u"] + sg * 1.3, 0.62, (r.position.y - 0.9) if ds["side"] == "n" else (r.end.y + 0.9)), 0.15, 0.12, 0.15, Color("e85d8a"), 1, 5)
	# jemuran at the back
	var jz := r.end.y + 1.7 if ds["side"] == "n" else r.position.y - 1.7
	for sx in [cx - 2.0, cx + 2.0]:
		W.solid.bb(sx, 0, jz, 0.08, 1.9, 0.08, U.c(U.DWOOD))
	W.solid.bb(cx, 1.85, jz, 4.1, 0.04, 0.04, U.c(0xdddddd))
	for k in 5:
		W.solid.bb(cx - 1.6 + k * 0.8, 1.2, jz, 0.5, 0.65, 0.03, U.c(U.BOOKS[(k + wall_i) % U.BOOKS.size()]))
	# door sign
	if is_home:
		door_sign(W, "Rumah Saya", r, ds, fy + 2.35, 2.2, U.TEAL)
	else:
		door_sign(W, "Rumah %d" % number, r, ds, fy + 2.35, 1.6, U.DGREEN)
	W.raised.append({"rect": inner, "h": fy})


# ------------------------------------------------------------------ surau
static func surau(W) -> void:
	var p: Dictionary = Map.PLACES["surau"]
	var o := {"wall": 0xf4efe0, "plinth": U.TEAL, "H": 3.8, "hip": true, "rise": 2.6, "roof": 0x2f8f63, "floor": 0xe8dcc0, "nx": 3, "nz": 2, "over": 0.7}
	var R := room(W, "surau", p, o)
	var wb: Batch = R["wb"]
	var rb: Batch = R["rb"]
	var r: Rect2 = R["rect"]
	var cx := r.get_center().x
	# carpet with saf rows facing north (mihrab)
	Masjid.carpet(wb, Rect2(r.position.x + 1.4, r.position.y + 2.2, r.size.x - 2.8, r.size.y - 4.0), 1.1)
	Masjid.mihrab(wb, cx, r.position.y + 0.3, 1.8, 3.0)
	U.shelf(wb, r.position.x + 0.7, 0.0, r.end.y - 1.6, 0.45, 1.8, 1.7, 0.0, true, 3)  # rak al-Quran / buku
	wb.bb(cx - 2.6, 0, r.position.y + 1.1, 0.5, 1.1, 0.5, U.c(U.DWOOD))  # rehal stand (plain)
	# small dome + finial on the hip roof
	rb.cyl(Vector3(cx, 3.8 + 2.6 - 0.2, r.get_center().y), 0.9, 0.7, U.c(0xf4efe0), 8)
	rb.sphere(Vector3(cx, 3.8 + 2.6 + 0.5, r.get_center().y), 1.0, 0.95, 1.0, U.c(0xe0a03c), 3, 8, true)
	rb.cyl(Vector3(cx, 3.8 + 2.6 + 1.4, r.get_center().y), 0.05, 0.6, U.c(0xe0a03c), 5, 0.01)
	door_sign(W, "Surau", r, R["ds"], 2.95, 1.8, U.DGREEN)
	U.lamp(W, cx + 3.2, r.end.y + 2.6)
	U.lamp(W, cx - 3.2, r.end.y + 2.6)
	U.bench(W, cx + 5.0, r.end.y + 1.4, 0.0)
	W.add_light(Vector3(cx, 3.0, r.get_center().y), 9.0, 1.1, true)


# ------------------------------------------------------------------ sekolah KAFA
static func sekolah(W) -> void:
	var p: Dictionary = Map.PLACES["sekolah"]
	var o := {"wall": 0xf2dca0, "plinth": U.GREEN, "H": 3.9, "rise": 2.3, "roof": 0xa3402f, "floor": 0xe3d9c3, "nx": 4, "nz": 2, "over": 0.8, "dw": 2.0, "dh": 2.5}
	var R := room(W, "sekolah", p, o)
	var wb: Batch = R["wb"]
	var r: Rect2 = R["rect"]
	var cx := r.get_center().x
	# tiles in two tones
	for i in int(r.size.x - 0.6):
		for j in int(r.size.y - 0.6):
			if (i + j) % 2 == 0:
				var x0 := r.position.x + 0.3 + i
				var z0 := r.position.y + 0.3 + j
				wb.slab(x0, z0, x0 + 1.0, z0 + 1.0, 0.052, U.c(0xd3c7ad))
	# whiteboard on the north wall; POINTS.kelasPapan is where the ustaz stands in front of it
	var bz := r.position.y + 0.3 + 0.04
	W.papan = U.board_node(W, 3.0, 1.4, Vector3(cx, 1.95, bz), 0.0, "Papan")
	wb.bb(cx, 1.0, bz - 0.02, 4.2, 1.9, 0.04, U.c(0x2f8f63))  # green backing panel
	W.papan.position.z = bz + 0.04
	# ustaz desk beside the board, student desks in two blocks with a centre aisle
	U.table(wb, cx + 5.2, 0.0, r.position.y + 1.6, 1.8, 0.8, 0.78)
	U.stool(wb, cx + 5.2, 0.0, r.position.y + 2.5, 0.5, U.WOOD)
	for row in 3:
		for xo in [-8.2, -5.0, 5.0, 8.2]:
			U.desk_set(wb, cx + xo, 0.0, r.position.y + 6.0 + row * 2.8)
	# shelves with books on the west wall, a notice wall on the east wall
	U.shelf(wb, r.position.x + 0.7, 0.0, r.position.y + 5.0, 0.45, 2.4, 1.9, 0.0, true, 4)
	for k in 6:
		wb.box(Vector3(r.end.x - 0.34, 1.8 + (k % 2) * 0.55, r.position.y + 2.4 + (k % 3) * 1.4 + (k / 3) * 0.1), Vector3(0.03, 0.45, 0.6), U.c(U.BOOKS[k % U.BOOKS.size()]))
	# jalur gemilang-ish flag inside corner is left out; flag pole outside by the door instead
	U.flag(W, r.position.x + 1.0, r.end.y + 3.0, 7.0, 0.0)
	door_sign(W, "Sekolah KAFA", r, R["ds"], 3.2, 4.2, U.TEAL)
	U.lamp(W, cx + 4.0, r.end.y + 2.4)
	U.lamp(W, cx - 4.0, r.end.y + 2.4)
	U.bench(W, cx + 6.5, r.end.y + 1.6, 0.0)
	U.bench(W, cx - 6.5, r.end.y + 1.6, 0.0)
	W.add_light(Vector3(cx, 3.2, r.get_center().y), 14.0, 1.2, true)


# ------------------------------------------------------------------ perpustakaan
static func perpustakaan(W) -> void:
	var p: Dictionary = Map.PLACES["perpustakaan"]
	var o := {"wall": 0xbcd9d8, "plinth": 0x2f6f73, "H": 3.9, "hip": true, "rise": 2.4, "roof": 0x2f6f73, "floor": 0xe8dcc0, "nx": 3, "nz": 2, "over": 0.8}
	var R := room(W, "perpustakaan", p, o)
	var wb: Batch = R["wb"]
	var r: Rect2 = R["rect"]
	var cx := r.get_center().x
	wb.slab(r.position.x + 1.0, r.position.y + 1.0, r.end.x - 1.0, r.end.y - 1.0, 0.055, U.c(0x2f6f73))
	# shelves around three walls, two free-standing rows
	var n := 5
	for i in n:
		U.shelf(wb, r.position.x + 2.2 + i * ((r.size.x - 4.4) / (n - 1)), 0.0, r.position.y + 0.75, 3.0 if i < n - 1 else 2.0, 0.5, 2.2, 0.0, true, 5)
	for i in 4:
		U.shelf(wb, r.position.x + 0.65, 0.0, r.position.y + 3.0 + i * 2.2, 0.5, 1.8, 2.2, 0.0, true, 5)
		U.shelf(wb, r.end.x - 0.65, 0.0, r.position.y + 3.0 + i * 2.2, 0.5, 1.8, 2.2, 0.0, true, 5)
	for sx in [-4.0, 4.0]:
		U.shelf(wb, cx + sx, 0.0, r.position.y + 5.2, 4.0, 0.5, 1.7, 0.0, true, 4)
	# kaunter at POINTS.pustakaKaunter: the counter sits just north of it, staff side
	var k: Vector2 = Map.POINTS["pustakaKaunter"]
	wb.bb(k.x, 0, k.y - 1.5, 4.2, 1.1, 0.8, U.c(U.WOOD), true)
	wb.bb(k.x, 1.1, k.y - 1.5, 4.3, 0.06, 0.9, U.c(U.LWOOD))
	wb.bb(k.x + 1.2, 1.16, k.y - 1.5, 0.5, 0.35, 0.05, U.c(0x2a2f3a))  # komputer
	wb.bb(k.x - 1.2, 1.16, k.y - 1.5, 0.35, 0.3, 0.35, U.c(0xf2c200))  # lamp book
	# reading tables with stools
	for tx in [r.position.x + 4.0, r.end.x - 4.0]:
		U.table(wb, tx, 0.0, r.end.y - 3.8, 2.0, 1.0, 0.74)
		for sx in [-0.6, 0.6]:
			U.stool(wb, tx + sx, 0.0, r.end.y - 2.7)
			U.stool(wb, tx + sx, 0.0, r.end.y - 4.9)
	door_sign(W, "Perpustakaan", r, R["ds"], 3.2, 4.0, 0x2f6f73)
	U.lamp(W, cx + 4.0, r.end.y + 2.4)
	U.bench(W, cx - 5.0, r.end.y + 1.6, 0.0)
	W.add_light(Vector3(cx, 3.3, r.get_center().y), 14.0, 1.0, true)


# ------------------------------------------------------------------ kedai baju
static func kedai(W) -> void:
	var p: Dictionary = Map.PLACES["kedai"]
	var o := {"wall": 0xf4cdb0, "plinth": 0xc25b3c, "H": 3.6, "rise": 2.0, "roof": 0xb5683e, "floor": 0xe8dcc0, "nx": 3, "nz": 2, "dw": 2.0}
	var R := room(W, "kedai", p, o)
	var wb: Batch = R["wb"]
	var r: Rect2 = R["rect"]
	var cx := r.get_center().x
	var k: Vector2 = Map.POINTS["kedaiKaunter"]
	wb.bb(k.x, 0, k.y - 1.3, 3.6, 1.0, 0.8, U.c(U.WOOD), true)
	wb.bb(k.x, 1.0, k.y - 1.3, 3.7, 0.06, 0.9, U.c(U.LWOOD))
	# clothes racks: bars with hanging baju
	for rx in [cx - 4.6, cx - 1.8, cx + 1.8, cx + 4.6]:
		for rz in [r.end.y - 2.2, r.end.y - 4.4]:
			_rack(wb, rx, rz, int(rx * 7 + rz) % 5)
	# folded stacks on a wall shelf + mirror + mannequins
	U.shelf(wb, r.position.x + 0.6, 0.0, r.get_center().y, 0.5, 4.0, 2.0, 0.0, false)
	for i in 4:
		for j in 3:
			wb.bb(r.position.x + 0.62, 0.15 + j * 0.55, r.get_center().y - 1.4 + i * 0.95, 0.4, 0.16, 0.7, U.c(U.BOOKS[(i + j) % 8]))
	W.glow.box(Vector3(r.end.x - 0.36, 1.4, r.get_center().y - 1.0), Vector3(0.03, 1.8, 1.0), U.c(0xcfe6f2))
	for mz in [r.position.y + 1.2, r.position.y + 2.6]:
		wb.cyl(Vector3(r.end.x - 1.2, 0, mz), 0.3, 1.0, U.c(U.BOOKS[int(mz) % 8]), 8, 0.22)
		wb.sphere(Vector3(r.end.x - 1.2, 1.32, mz), 0.14, 0.17, 0.14, U.c(0xe8dfd0), 2, 6)
		wb.bb(r.end.x - 1.2, 0, mz, 0.5, 0.05, 0.5, U.c(0x3a3f4a))
	awning(W, r, R["ds"], 3.6, 0xe85d8a, 0xf6f1e4)
	door_sign(W, "Kedai Baju", r, R["ds"], 3.45, 3.2, 0xc25b3c)
	U.lamp(W, cx + 3.4, r.end.y + 2.6)
	W.add_light(Vector3(cx, 3.0, r.get_center().y), 12.0, 1.0, true)


static func _rack(wb: Batch, x: float, z: float, tone: int) -> void:
	wb.bb(x - 1.0, 0, z, 0.05, 1.6, 0.05, U.c(0x8a8f99))
	wb.bb(x + 1.0, 0, z, 0.05, 1.6, 0.05, U.c(0x8a8f99))
	wb.bb(x, 1.55, z, 2.1, 0.04, 0.04, U.c(0x8a8f99))
	for i in 6:
		var col := U.c(U.BOOKS[(i + tone) % U.BOOKS.size()])
		wb.bb(x - 0.85 + i * 0.34, 0.65, z, 0.28, 0.9, 0.06, col)
		wb.bb(x - 0.85 + i * 0.34, 0.9, z, 0.5, 0.18, 0.05, col.darkened(0.1))


# ------------------------------------------------------------------ kedai runcit
static func runcit(W) -> void:
	var p: Dictionary = Map.PLACES["kedaiRuncit"]
	var o := {"wall": 0xf2dca0, "plinth": 0x1f6b4a, "H": 3.4, "rise": 1.8, "roof": 0x8a4a38, "floor": 0xd9cdb4, "nx": 2, "nz": 2, "dw": 1.8}
	var R := room(W, "kedaiRuncit", p, o)
	var wb: Batch = R["wb"]
	var r: Rect2 = R["rect"]
	var cx := r.get_center().x
	wb.bb(cx + 1.0, 0, r.position.y + 2.2, 3.0, 1.0, 0.8, U.c(U.WOOD), true)
	wb.bb(cx + 1.0, 1.0, r.position.y + 2.2, 3.1, 0.06, 0.9, U.c(U.LWOOD))
	# aisles of goods
	for sz in [r.get_center().y + 0.2, r.get_center().y + 1.8]:
		wb.bb(cx - 0.8, 0, sz, 4.2, 1.5, 0.5, U.c(0x9a6a3f), true)
		for i in 14:
			wb.bb(cx - 2.6 + i * 0.3, 0.3 + (i % 3) * 0.4, sz + 0.28, 0.22, 0.28, 0.12, U.c(U.BOOKS[(i + int(sz)) % 8]))
	wb.bb(r.end.x - 0.6, 0, r.get_center().y, 0.8, 1.9, 1.8, U.c(0xf2f2f2), true)  # peti sejuk
	W.glow.box(Vector3(r.end.x - 1.02, 1.0, r.get_center().y), Vector3(0.03, 1.5, 1.5), U.c(0xcfe6f2))
	for i in 5:
		wb.bb(r.position.x + 0.5, 0.2 + i * 0.4, r.get_center().y - 1.0 + i * 0.1, 0.3, 0.3, 0.6, U.c(U.BOOKS[i % 8]))
	awning(W, r, R["ds"], 3.4, 0x2f8f63, 0xf6f1e4)
	door_sign(W, "Kedai Runcit", r, R["ds"], 3.2, 3.0, U.DGREEN)
	# crates outside
	for i in 3:
		W.solid.bb(r.end.x + 0.8 + (i % 2) * 0.1, 0, r.end.y - 1.0 - i * 0.9, 0.7, 0.5, 0.7, U.c(0xc08a55), true)
	U.lamp(W, cx - 3.6, r.end.y + 2.4)
	W.add_light(Vector3(cx, 2.8, r.get_center().y), 10.0, 1.0, true)


# ------------------------------------------------------------------ balai raya (open pavilion)
static func balai(W) -> void:
	var p: Dictionary = Map.PLACES["balai"]
	var r := U.rect_of(p)
	var cx := r.get_center().x
	var cz := r.get_center().y
	var bld: Dictionary = W.new_building("balai", r)
	var wb: Batch = bld["wb"]
	var rb: Batch = bld["rb"]
	wb.bb(cx, 0, cz, r.size.x, 0.12, r.size.y, U.c(0xd8cfba))
	W.raised.append({"rect": r, "h": 0.125})
	for i in int(r.size.x):
		for j in int(r.size.y):
			if (i + j) % 2 == 0:
				wb.slab(r.position.x + i, r.position.y + j, r.position.x + i + 1, r.position.y + j + 1, 0.125, U.c(0xc9bfa6))
	for sx in [-1.0, 1.0]:
		for sz in [-1.0, 1.0]:
			wb.cyl(Vector3(cx + sx * (r.size.x * 0.5 - 0.5), 0.12, cz + sz * (r.size.y * 0.5 - 0.5)), 0.25, 3.2, U.c(U.DWOOD), 8, 0.22, true)
	wb.bb(cx, 3.2, cz - (r.size.y * 0.5 - 0.5), r.size.x - 0.5, 0.25, 0.3, U.c(U.WOOD))
	wb.bb(cx, 3.2, cz + (r.size.y * 0.5 - 0.5), r.size.x - 0.5, 0.25, 0.3, U.c(U.WOOD))
	wb.bb(cx - (r.size.x * 0.5 - 0.5), 3.2, cz, 0.3, 0.25, r.size.y - 0.5, U.c(U.WOOD))
	wb.bb(cx + (r.size.x * 0.5 - 0.5), 3.2, cz, 0.3, 0.25, r.size.y - 0.5, U.c(U.WOOD))
	rb.hip(cx, 3.45, cz, r.size.x, r.size.y, 2.2, 0.8, U.c(0xa3402f))
	rb.cyl(Vector3(cx, 3.45 + 2.0, cz), 0.12, 0.5, U.c(U.GOLD), 6, 0.04)
	# notice board (papan) at POINTS.balaiPapan, facing the door side (south)
	var bp: Vector2 = Map.POINTS["balaiPapan"]
	W.balai_papan = U.board_node(W, 2.6, 1.3, Vector3(bp.x, 1.55, bp.y - 0.9), 0.0, "BalaiPapan")
	wb.bb(bp.x - 1.1, 0.12, bp.y - 0.9, 0.1, 0.85, 0.1, U.c(U.DWOOD), true)
	wb.bb(bp.x + 1.1, 0.12, bp.y - 0.9, 0.1, 0.85, 0.1, U.c(U.DWOOD), true)
	wb.bb(bp.x, 0.12, bp.y - 0.92, 2.5, 0.8, 0.1, U.c(U.DWOOD))
	# benches along the sides
	wb.bb(cx - 3.0, 0.12, cz + 3.4, 3.0, 0.4, 0.5, U.c(U.LWOOD), true)
	wb.bb(cx + 3.0, 0.12, cz + 3.4, 3.0, 0.4, 0.5, U.c(U.LWOOD), true)
	U.signboard(W, "Balai Raya", Vector3(cx, 3.33, cz + r.size.y * 0.5 - 0.3 + 0.2), 0.0, 2.8, U.TEAL)
	U.lamp(W, cx + 6.2, cz + 5.5)
	U.lamp(W, cx - 6.2, cz + 5.5)
	W.add_light(Vector3(cx, 3.0, cz), 12.0, 0.9, true)
