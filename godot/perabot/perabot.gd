extends RefCounted
## Perabot (Daniel): detailed kampung-house furniture, built into the house's own Batch.
## Same approach as world/util.gd (vertex-coloured low-poly boxes, cylinders and spheres), so the
## furniture adds no material, no shader and no draw call: Batch.lit explains why that matters on the web.
## Every piece takes (b, x, y0, z, yaw): x, z = centre of the footprint, y0 = floor height, yaw in radians.
## Local frame: the front (where you stand to use it) is +z at yaw 0. Colliders match the old boxes.

const Batch := preload("res://world/batch.gd")
const U := preload("res://world/util.gd")

const TEAK := 0x8a5a33
const TEAK_D := 0x5e3b22
const TEAK_L := 0xb07a4a
const BRASS := 0xc9a24a
const LINEN := 0xf6f2ea
const STEEL := 0xb9c0c7


## Places boxes, cylinders and spheres in a piece's local frame.
class Rig:
	var b: Batch
	var o: Vector3
	var yaw: float
	var bs: Basis

	func _init(batch: Batch, origin: Vector3, y: float) -> void:
		b = batch
		o = origin
		yaw = y
		bs = Basis(Vector3.UP, y)

	func at(lx: float, ly: float, lz: float) -> Vector3:
		return o + bs * Vector3(lx, ly, lz)

	## box by its base centre (like Batch.bb)
	func bx(lx: float, ly0: float, lz: float, sx: float, sy: float, sz: float, col: Color, collide := false) -> void:
		b.box(at(lx, ly0 + sy * 0.5, lz), Vector3(sx, sy, sz), col, collide, yaw)

	## upright cylinder or cone by its base centre
	func cy(lx: float, ly0: float, lz: float, r0: float, h: float, col: Color, sides := 8, r1 := -1.0) -> void:
		b.cyl(at(lx, ly0, lz), r0, h, col, sides, r1)

	## ellipsoid by its centre; radii are local (x, y, z)
	func sp(lx: float, ly: float, lz: float, rx: float, ry: float, rz: float, col: Color, rings := 3, sides := 8, hemi := false) -> void:
		if absf(sin(yaw)) > 0.7:
			var t := rx
			rx = rz
			rz = t
		b.sphere(at(lx, ly, lz), rx, ry, rz, col, rings, sides, hemi)

	## one invisible box collider (local centre, size)
	func solid(lx: float, ly: float, lz: float, size: Vector3) -> void:
		var sh := BoxShape3D.new()
		sh.size = size
		b.collider(Transform3D(bs, at(lx, ly, lz)), sh)


static func _c(h: int) -> Color:
	return U.c(h)


## Katil kayu: carved teak headboard with finials, footboard, mattress, pillow, bantal peluk, striped blanket,
## selipar at the foot. 2.1 m long along local x, headboard at -x. Collider = the old 2.1 x 0.3 x 1.1 frame.
static func katil(b: Batch, x: float, y0: float, z: float, blanket: Color, yaw := 0.0) -> void:
	var r := Rig.new(b, Vector3(x, y0, z), yaw)
	var wood := _c(TEAK)
	var dark := _c(TEAK_D)
	var light := _c(TEAK_L)
	# posts with turned finials
	for s in [-1.0, 1.0]:
		r.bx(-1.02, 0.0, s * 0.51, 0.09, 0.98, 0.09, dark)
		r.sp(-1.02, 1.03, s * 0.51, 0.06, 0.06, 0.06, dark, 2, 6)
		r.bx(1.02, 0.0, s * 0.51, 0.09, 0.62, 0.09, dark)
		r.sp(1.02, 0.67, s * 0.51, 0.055, 0.055, 0.055, dark, 2, 6)
		r.bx(0.0, 0.16, s * 0.52, 1.95, 0.16, 0.05, wood)  # side rails
	r.bx(0.0, 0.22, 0.0, 1.95, 0.04, 1.0, dark)  # slat base
	# headboard: rail, raised panel with a carved inset, arched top
	r.bx(-1.02, 0.16, 0.0, 0.05, 0.2, 0.95, wood)
	r.bx(-1.03, 0.36, 0.0, 0.04, 0.42, 0.95, light)
	r.bx(-0.998, 0.43, 0.0, 0.012, 0.26, 0.62, wood)
	r.bx(-0.994, 0.5, 0.0, 0.012, 0.12, 0.3, dark)
	for i in 7:
		var hh := 0.06 + 0.13 * sin(PI * (i + 0.5) / 7.0)
		r.bx(-1.02, 0.78, -0.42 + i * 0.14, 0.07, hh, 0.145, dark)
	# footboard
	r.bx(1.02, 0.16, 0.0, 0.05, 0.4, 0.95, light)
	r.bx(1.02, 0.56, 0.0, 0.07, 0.05, 1.0, dark)
	# mattress with a ticking stripe round the sides
	r.bx(0.02, 0.26, 0.0, 1.94, 0.17, 0.98, _c(LINEN))
	r.bx(0.02, 0.3, 0.0, 1.945, 0.03, 0.985, _c(0xc9d6e6))
	# pillow + bantal peluk (bolster)
	r.sp(-0.72, 0.49, 0.0, 0.17, 0.075, 0.31, _c(0xffffff), 3, 8)
	r.bx(-0.3, 0.41, -0.3, 0.5, 0.13, 0.13, _c(0xf3d27a))
	for s in [-1.0, 1.0]:
		r.sp(-0.3 + s * 0.25, 0.475, -0.3, 0.035, 0.065, 0.065, _c(0xe3b84a), 2, 8)
	# blanket draped over the lower bed, white turn-down, light stripes
	var lite := blanket.lightened(0.35)
	r.bx(0.37, 0.43, 0.0, 1.24, 0.035, 1.03, blanket)
	for s in [-1.0, 1.0]:
		r.bx(0.37, 0.25, s * 0.515, 1.24, 0.2, 0.02, blanket)
	r.bx(0.995, 0.25, 0.0, 0.02, 0.2, 1.03, blanket)
	r.bx(-0.2, 0.433, 0.0, 0.17, 0.04, 1.035, _c(0xfaf6ee))
	for sx in [0.2, 0.55, 0.85]:
		r.bx(sx, 0.465, 0.0, 0.06, 0.004, 1.033, lite)
		for s in [-1.0, 1.0]:
			r.bx(sx, 0.25, s * 0.527, 0.06, 0.2, 0.004, lite)
	# selipar
	for s in [0.12, 0.3]:
		r.bx(1.3, 0.0, s, 0.26, 0.025, 0.1, _c(0x2f6f73))
		r.bx(1.25, 0.025, s, 0.03, 0.02, 0.1, _c(0xe3b84a))
	r.solid(0.0, 0.15, 0.0, Vector3(2.1, 0.3, 1.1))


## Almari baju: plinth, two panelled doors (one with a mirror), brass handles, a drawer, cornice, a case on top.
## 1.4 wide, 1.9 tall, 0.6 deep; front +z.
static func almari(b: Batch, x: float, y0: float, z: float, yaw := 0.0, w := 1.4, d := 0.6) -> void:
	var r := Rig.new(b, Vector3(x, y0, z), yaw)
	var h := 1.9
	var wood := _c(TEAK)
	var dark := _c(TEAK_D)
	var light := _c(TEAK_L)
	var brass := _c(BRASS)
	var f := d * 0.5
	r.bx(0.0, 0.0, 0.0, w - 0.06, 0.1, d - 0.06, dark)
	r.bx(0.0, 0.1, 0.0, w, h - 0.18, d, wood, true)
	r.bx(0.0, h - 0.08, 0.0, w + 0.08, 0.06, d + 0.06, dark)
	r.bx(0.0, h - 0.02, 0.0, w + 0.02, 0.02, d + 0.02, light)
	# drawer
	r.bx(0.0, 0.12, f + 0.012, w - 0.06, 0.22, 0.025, light)
	for s in [-1.0, 1.0]:
		r.sp(s * w * 0.22, 0.23, f + 0.035, 0.025, 0.025, 0.02, brass, 2, 6)
	# doors
	var dy := 0.36
	var dh := h - 0.12 - dy
	for s in [-1.0, 1.0]:
		var dx: float = s * w * 0.25
		r.bx(dx, dy, f + 0.012, w * 0.5 - 0.03, dh, 0.025, light)
		if s < 0.0:
			r.bx(dx, dy + 0.14, f + 0.027, w * 0.5 - 0.2, dh - 0.28, 0.008, _c(0xd6e9f0))  # mirror
			r.bx(dx - 0.08, dy + 0.5, f + 0.032, 0.03, 0.5, 0.004, _c(0xf4fbff))  # glint
		else:
			r.bx(dx, dy + 0.08, f + 0.027, w * 0.5 - 0.15, dh * 0.5 - 0.12, 0.01, wood)
			r.bx(dx, dy + dh * 0.5 + 0.04, f + 0.027, w * 0.5 - 0.15, dh * 0.5 - 0.12, 0.01, wood)
		r.bx(s * 0.06, dy + dh * 0.5 - 0.1, f + 0.04, 0.025, 0.2, 0.025, brass)
	# a woven case on top
	r.bx(w * 0.18, h, 0.0, 0.5, 0.22, 0.38, _c(0xb5683e))
	r.bx(w * 0.18, h, 0.0, 0.04, 0.225, 0.385, dark)


## Meja belajar: top, three-drawer pedestal, legs, back panel, desk lamp, books, open buku latihan, pencil cup.
## 1.2 x 0.65, 0.74 tall; the child sits on the +z side.
static func meja_belajar(b: Batch, x: float, y0: float, z: float, yaw := 0.0) -> void:
	var r := Rig.new(b, Vector3(x, y0, z), yaw)
	var w := 1.2
	var d := 0.65
	var h := 0.74
	var wood := _c(TEAK)
	var dark := _c(TEAK_D)
	var light := _c(TEAK_L)
	r.bx(0.0, h - 0.04, 0.0, w, 0.04, d, light)
	r.bx(-w * 0.5 + 0.22, 0.0, 0.0, 0.42, h - 0.04, d - 0.04, wood)
	for i in 3:
		r.bx(-w * 0.5 + 0.22, 0.04 + i * 0.22, (d - 0.04) * 0.5 + 0.008, 0.38, 0.19, 0.02, light)
		r.sp(-w * 0.5 + 0.22, 0.135 + i * 0.22, (d - 0.04) * 0.5 + 0.03, 0.022, 0.022, 0.018, _c(BRASS), 2, 6)
	for s in [-1.0, 1.0]:
		r.bx(w * 0.5 - 0.04, 0.0, s * (d * 0.5 - 0.04), 0.05, h - 0.04, 0.05, dark)
	r.bx(0.15, 0.32, -d * 0.5 + 0.03, w - 0.5, 0.36, 0.02, wood)
	# lamp
	var lx := w * 0.5 - 0.16
	var lz := -d * 0.5 + 0.15
	r.cy(lx, h, lz, 0.08, 0.03, _c(0x1f6b4a), 10)
	r.bx(lx, h + 0.03, lz, 0.02, 0.32, 0.02, _c(0x2b2b2b))
	r.cy(lx, h + 0.28, lz + 0.04, 0.12, 0.12, _c(0x2f8f63), 10, 0.05)
	r.sp(lx, h + 0.29, lz + 0.04, 0.045, 0.03, 0.045, _c(0xfff3c4), 2, 6)
	# books, open buku latihan, pencil cup
	for i in 3:
		r.bx(-w * 0.5 + 0.2, h + i * 0.05, -d * 0.5 + 0.17 + i * 0.01, 0.27 - i * 0.03, 0.045, 0.2 - i * 0.015, _c(U.BOOKS[i * 2]))
	r.bx(0.02, h, 0.06, 0.36, 0.008, 0.25, _c(0xfdfdf8))
	r.bx(0.02, h + 0.008, 0.06, 0.01, 0.003, 0.25, _c(0x9aa3ad))
	for i in 3:
		r.bx(-0.09 + (0.04 if i < 2 else 0.1), h + 0.009, 0.0 + i * 0.05, 0.12, 0.002, 0.006, _c(0x9cc7dc))
	r.cy(-0.12, h, -0.2, 0.04, 0.1, _c(0x186a72), 8)
	for p: Vector3 in [Vector3(-0.13, 0, -0.21), Vector3(-0.11, 0, -0.19), Vector3(-0.115, 0, -0.215)]:
		r.bx(p.x, h + 0.06, p.z, 0.012, 0.12, 0.012, _c(0xf2c200))
	r.solid(0.0, h * 0.5, 0.0, Vector3(w, h, d))


## Kerusi kayu with a slatted back; the back is on the +z side (the sitter faces -z).
static func kerusi(b: Batch, x: float, y0: float, z: float, yaw := 0.0) -> void:
	var r := Rig.new(b, Vector3(x, y0, z), yaw)
	var dark := _c(TEAK_D)
	var light := _c(TEAK_L)
	r.bx(0.0, 0.4, 0.0, 0.44, 0.04, 0.42, light)
	for sx in [-1.0, 1.0]:
		for sz in [-1.0, 1.0]:
			r.bx(sx * 0.19, 0.0, sz * 0.18, 0.035, 0.4, 0.035, dark)
		r.bx(sx * 0.19, 0.44, 0.19, 0.035, 0.46, 0.035, dark)
	for yy in [0.58, 0.72]:
		r.bx(0.0, yy, 0.19, 0.36, 0.05, 0.02, light)
	r.bx(0.0, 0.84, 0.19, 0.44, 0.07, 0.03, dark)


## Rak buku: open bookcase (sides, back, shelves) filled with books of varied height and lean, a pot plant on top.
## w along the wall, front +z.
static func rak_buku(b: Batch, x: float, y0: float, z: float, yaw := 0.0, w := 2.0, h := 1.9, shelves := 4) -> void:
	var r := Rig.new(b, Vector3(x, y0, z), yaw)
	var d := 0.38
	var wood := _c(TEAK)
	var dark := _c(TEAK_D)
	for s in [-1.0, 1.0]:
		r.bx(s * (w * 0.5 - 0.02), 0.0, 0.0, 0.04, h, d, wood)
	r.bx(0.0, h - 0.04, 0.0, w + 0.02, 0.04, d + 0.02, dark)
	r.bx(0.0, 0.0, 0.0, w - 0.08, 0.08, d - 0.02, dark)
	r.bx(0.0, 0.08, -d * 0.5 + 0.01, w - 0.08, h - 0.12, 0.02, _c(0xc79a6b))
	var gap := (h - 0.16) / shelves
	var rng := RandomNumberGenerator.new()
	rng.seed = int(absf(x) * 31.0 + absf(z) * 17.0)
	for i in shelves:
		var sy := 0.08 + i * gap
		if i > 0:
			r.bx(0.0, sy, 0.0, w - 0.08, 0.025, d - 0.03, wood)
		var top := sy + 0.025
		var u := -w * 0.5 + 0.07
		while u < w * 0.5 - 0.1:
			if rng.randf() < 0.1:
				u += rng.randf_range(0.1, 0.22)  # a gap
				continue
			var bw := rng.randf_range(0.035, 0.07)
			var bh := rng.randf_range(gap * 0.55, gap - 0.06)
			var bd := rng.randf_range(0.2, d - 0.08)
			if u + bw > w * 0.5 - 0.07:
				break
			r.bx(u + bw * 0.5, top, 0.03, bw, bh, bd, _c(U.BOOKS[rng.randi() % U.BOOKS.size()]))
			r.bx(u + bw * 0.5, top + bh * 0.75, 0.03 + bd * 0.5 + 0.001, bw * 0.8, 0.015, 0.002, _c(0xf4e6c8))
			u += bw + 0.004
	# pot plant on top
	r.cy(w * 0.3, h, 0.0, 0.09, 0.14, _c(0xc25b3c), 8, 0.07)
	r.sp(w * 0.3, h + 0.24, 0.0, 0.13, 0.12, 0.13, _c(0x3f8f48), 3, 7)
	r.solid(0.0, h * 0.5, 0.0, Vector3(w, h, d))


## Dapur: cream cabinets with handles, granite top, sink + tap, two-burner gas stove with a periuk,
## periuk nasi (rice cooker), tong gas beside it. 1.8 wide, front +z.
static func dapur(b: Batch, x: float, y0: float, z: float, yaw := 0.0) -> void:
	var r := Rig.new(b, Vector3(x, y0, z), yaw)
	var w := 1.8
	var d := 0.6
	var h := 0.88
	var f := d * 0.5
	var steel := _c(STEEL)
	r.bx(0.0, 0.0, -0.03, w - 0.04, 0.08, d - 0.08, _c(0x4b5563))
	r.bx(0.0, 0.08, 0.0, w, h - 0.12, d, _c(0xece3d2))
	for i in 3:
		var dx := (i - 1) * w / 3.0
		r.bx(dx, 0.12, f + 0.008, w / 3.0 - 0.04, h - 0.2, 0.018, _c(0xdccfb6))
		r.bx(dx + (w / 6.0 - 0.1) * (1.0 if i != 1 else -1.0), h - 0.3, f + 0.025, 0.02, 0.14, 0.02, steel)
	r.bx(0.0, h - 0.045, 0.02, w + 0.04, 0.045, d + 0.05, _c(0x5b6472))
	# sink and tap
	r.bx(-0.55, h, 0.04, 0.5, 0.008, 0.36, _c(0xa7b0b9))
	r.bx(-0.55, h + 0.001, 0.04, 0.42, 0.008, 0.28, _c(0x4b5563))
	r.cy(-0.55, h, -0.2, 0.02, 0.26, steel, 6)
	r.bx(-0.55, h + 0.24, -0.13, 0.03, 0.03, 0.16, steel)
	# gas stove + periuk
	r.bx(0.5, h, 0.02, 0.62, 0.07, 0.42, _c(0x1f2937))
	for s in [-1.0, 1.0]:
		r.cy(0.5 + s * 0.15, h + 0.07, 0.0, 0.08, 0.012, _c(0x4b5563), 10)
		r.bx(0.5 + s * 0.15, h + 0.015, 0.23, 0.04, 0.04, 0.02, _c(0xd1d5db))
	r.cy(0.35, h + 0.082, 0.0, 0.11, 0.14, steel, 10)
	r.cy(0.35, h + 0.222, 0.0, 0.115, 0.015, _c(0x9aa3ad), 10)
	r.sp(0.35, h + 0.245, 0.0, 0.02, 0.015, 0.02, _c(0x2b2b2b), 2, 6)
	# periuk nasi
	r.cy(-0.12, h, -0.12, 0.12, 0.15, _c(0xfafafa), 10)
	r.sp(-0.12, h + 0.15, -0.12, 0.12, 0.05, 0.12, _c(0xf3f3f3), 2, 10, true)
	r.bx(-0.12, h + 0.06, 0.0, 0.05, 0.03, 0.01, _c(0xe85d8a))
	# tong gas
	r.cy(w * 0.5 + 0.24, 0.0, 0.0, 0.16, 0.5, _c(0xe0632a), 10)
	r.sp(w * 0.5 + 0.24, 0.5, 0.0, 0.16, 0.06, 0.16, _c(0xe0632a), 2, 10, true)
	r.cy(w * 0.5 + 0.24, 0.55, 0.0, 0.05, 0.06, steel, 8)
	r.solid(0.0, h * 0.5, 0.0, Vector3(w, h, d))


## Meja kopi on the rug: thick top, turned legs, lower shelf, a dulang with a teapot and two cups.
static func meja_kopi(b: Batch, x: float, y0: float, z: float, w := 1.0, d := 0.8, h := 0.4, yaw := 0.0) -> void:
	var r := Rig.new(b, Vector3(x, y0, z), yaw)
	var dark := _c(TEAK_D)
	r.bx(0.0, h - 0.05, 0.0, w, 0.05, d, _c(TEAK_L))
	r.bx(0.0, h - 0.08, 0.0, w - 0.06, 0.03, d - 0.06, dark)
	for sx in [-1.0, 1.0]:
		for sz in [-1.0, 1.0]:
			r.cy(sx * (w * 0.5 - 0.08), 0.0, sz * (d * 0.5 - 0.08), 0.035, h - 0.08, dark, 6)
			r.sp(sx * (w * 0.5 - 0.08), (h - 0.08) * 0.5, sz * (d * 0.5 - 0.08), 0.05, 0.05, 0.05, dark, 2, 6)
	r.bx(0.0, 0.08, 0.0, w - 0.16, 0.02, d - 0.16, _c(TEAK))
	r.bx(0.0, h, 0.0, 0.5, 0.015, 0.34, _c(0xb08458))
	r.sp(-0.1, h + 0.09, 0.0, 0.08, 0.075, 0.08, _c(0xf6f1e4), 3, 8)
	r.bx(0.0, h + 0.07, 0.0, 0.09, 0.02, 0.02, _c(0xf6f1e4))
	r.sp(-0.1, h + 0.17, 0.0, 0.02, 0.015, 0.02, _c(0x186a72), 2, 6)
	for s in [-1.0, 1.0]:
		r.cy(0.13, h + 0.015, s * 0.08, 0.035, 0.06, _c(0xffffff), 8)
	r.solid(0.0, h * 0.5, 0.0, Vector3(w, h, d))


## Kusyen lantai (floor cushion)
static func kusyen(b: Batch, x: float, y0: float, z: float, col: Color) -> void:
	var r := Rig.new(b, Vector3(x, y0, z), 0.0)
	r.bx(0.0, 0.0, 0.0, 0.55, 0.08, 0.55, col)
	r.sp(0.0, 0.08, 0.0, 0.26, 0.04, 0.26, col.lightened(0.12), 2, 8, true)
	r.bx(0.0, 0.03, 0.0, 0.56, 0.015, 0.56, col.darkened(0.25))


## Jam dinding on a wall; the face points along +z at yaw 0.
static func jam_dinding(b: Batch, x: float, y: float, z: float, yaw := 0.0) -> void:
	var r := Rig.new(b, Vector3(x, y, z), yaw)
	r.sp(0.0, 0.0, 0.0, 0.22, 0.22, 0.02, _c(TEAK_D), 2, 12)
	r.sp(0.0, 0.0, 0.012, 0.19, 0.19, 0.015, _c(0xfdfaf2), 2, 12)
	r.bx(0.0, -0.01, 0.03, 0.015, 0.11, 0.004, _c(0x1f2937))
	r.bx(0.04, -0.008, 0.031, 0.1, 0.015, 0.004, _c(0x1f2937))
