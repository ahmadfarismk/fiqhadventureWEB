extends RefCounted
## Shared helpers for the world builders (G-004): palette, door sides, walls with door gaps, furniture, props, signs.
## Everything here is static and takes the world node `W` (world.gd) so it can reach W.solid / W.glow / W.lampb batches.
## Colours are hand-picked warm kampung tones (cream walls, terracotta roofs, teak wood, teal accents).

const Batch := preload("res://world/batch.gd")


static func c(h: int) -> Color:
	return Color.hex((h << 8) | 0xff)


const WOOD := 0x9a6a3f
const DWOOD := 0x6b4a2f
const LWOOD := 0xc08a55
const CREAM := 0xf4e6c8
const WHITE := 0xf6f1e4
const GREEN := 0x2f8f63
const DGREEN := 0x1f6b4a
const TEAL := 0x186a72
const GOLD := 0xe3b84a
const NAVY := 0x0e1a33
const ROOFS := [0xc25b3c, 0x8a4a38, 0xa3402f, 0x2f6f73, 0xb5683e]
const WALLS := [0xf4e6c8, 0xf2dca0, 0xbcd9d8, 0xc9e4c5, 0xf4cdb0, 0xe8a98b, 0xd9e6f2]
const BOOKS := [0xd33b3b, 0x2c6bd6, 0xf2c200, 0x2f8f63, 0x8a4fd3, 0xf08a24, 0x1f3a8f, 0xe85d8a]
const GLASS := 0x9cc7dc


## Where is the door of a place? -> {side: "n"|"s"|"e"|"w", u: coordinate along that wall}
static func door_side(p: Dictionary) -> Dictionary:
	var cc: Vector2 = p["c"]
	var sz: Vector2 = p["size"]
	var d: Vector2 = p["door"]
	var dx := (d.x - cc.x) / (sz.x * 0.5)
	var dz := (d.y - cc.y) / (sz.y * 0.5)
	if absf(dz) >= absf(dx):
		return {"side": "s" if dz > 0.0 else "n", "u": d.x}
	return {"side": "e" if dx > 0.0 else "w", "u": d.y}


static func rect_of(p: Dictionary) -> Rect2:
	var cc: Vector2 = p["c"]
	var sz: Vector2 = p["size"]
	return Rect2(cc - sz * 0.5, sz)


## outward unit vector (x, z) of a wall side
static func side_dir(side: String) -> Vector2:
	match side:
		"n":
			return Vector2(0, -1)
		"s":
			return Vector2(0, 1)
		"e":
			return Vector2(1, 0)
	return Vector2(-1, 0)


## four walls of rect r, wall thickness t, from height y0 up by H. door = {side,u,w,h} or {}.
## wins = {"n":[u..],"s":[..],"e":[..],"w":[..]}  window centres along the wall; windows glow at night.
static func walls(W, b: Batch, r: Rect2, t: float, y0: float, H: float, color: Color, door: Dictionary, wins := {}, plinth := Color(0, 0, 0, 0), win_y := 1.0, win_h := 1.1) -> void:
	var x0 := r.position.x
	var x1 := r.end.x
	var z0 := r.position.y
	var z1 := r.end.y
	_wall(W, b, true, z0 + t * 0.5, x0, x1, t, y0, H, color, door if door.get("side", "") == "n" else {}, wins.get("n", []), -1.0, plinth, win_y, win_h)
	_wall(W, b, true, z1 - t * 0.5, x0, x1, t, y0, H, color, door if door.get("side", "") == "s" else {}, wins.get("s", []), 1.0, plinth, win_y, win_h)
	_wall(W, b, false, x0 + t * 0.5, z0 + t, z1 - t, t, y0, H, color, door if door.get("side", "") == "w" else {}, wins.get("w", []), -1.0, plinth, win_y, win_h)
	_wall(W, b, false, x1 - t * 0.5, z0 + t, z1 - t, t, y0, H, color, door if door.get("side", "") == "e" else {}, wins.get("e", []), 1.0, plinth, win_y, win_h)


static func _seg(b: Batch, ax: bool, fixed: float, s0: float, s1: float, t: float, ya: float, yb: float, color: Color, collide := true) -> void:
	if s1 - s0 < 0.02:
		return
	var mid := (s0 + s1) * 0.5
	var len := s1 - s0
	var cy := (ya + yb) * 0.5
	if ax:
		b.box(Vector3(mid, cy, fixed), Vector3(len, yb - ya, t), color, collide)
	else:
		b.box(Vector3(fixed, cy, mid), Vector3(t, yb - ya, len), color, collide)


static func _wall(W, b: Batch, ax: bool, fixed: float, a0: float, a1: float, t: float, y0: float, H: float, color: Color, door: Dictionary, wins: Array, out: float, plinth: Color, win_y: float, win_h: float) -> void:
	var segs: Array = []
	if door.is_empty():
		segs.append([a0, a1, y0, y0 + H])
	else:
		var du: float = door["u"]
		var dw: float = door["w"]
		var dh: float = door["h"]
		segs.append([a0, du - dw * 0.5, y0, y0 + H])
		segs.append([du + dw * 0.5, a1, y0, y0 + H])
		segs.append([du - dw * 0.5, du + dw * 0.5, y0 + dh, y0 + H])
		# door frame posts (visual)
		var frame := c(DWOOD)
		_seg(b, ax, fixed + out * (t * 0.5 + 0.02), du - dw * 0.5 - 0.06, du - dw * 0.5 + 0.06, 0.06, y0, y0 + dh, frame, false)
		_seg(b, ax, fixed + out * (t * 0.5 + 0.02), du + dw * 0.5 - 0.06, du + dw * 0.5 + 0.06, 0.06, y0, y0 + dh, frame, false)
	for s: Array in segs:
		_seg(b, ax, fixed, s[0], s[1], t, s[2], s[3], color)
		if plinth.a > 0.0 and s[2] == y0 and s[3] == y0 + H:
			_seg(b, ax, fixed, s[0] - 0.03, s[1] + 0.03, t + 0.08, y0, y0 + 0.5, plinth, false)
	for u: float in wins:
		_window(W, b, ax, fixed, u, t, y0 + win_y, win_h, out)


static func _window(W, b: Batch, ax: bool, fixed: float, u: float, t: float, y: float, h: float, out: float) -> void:
	var frame := c(WHITE)
	var glass := c(GLASS)
	for side in [-1.0, 1.0]:
		var f: float = fixed + side * (t * 0.5 + 0.01)
		var f2: float = fixed + side * (t * 0.5 + 0.03)
		if ax:
			b.box(Vector3(u, y + h * 0.5, f), Vector3(1.3, h + 0.2, 0.04), frame)
			W.glow.box(Vector3(u, y + h * 0.5, f2), Vector3(1.1, h, 0.03), glass)
			b.box(Vector3(u, y + h * 0.5, f2 + side * 0.01), Vector3(0.06, h, 0.04), frame)
		else:
			b.box(Vector3(f, y + h * 0.5, u), Vector3(0.04, h + 0.2, 1.3), frame)
			W.glow.box(Vector3(f2, y + h * 0.5, u), Vector3(0.03, h, 1.1), glass)
			b.box(Vector3(f2 + side * 0.01, y + h * 0.5, u), Vector3(0.04, h, 0.06), frame)


# ---------- furniture (all in the batch of the building so it hides/shows with it) ----------

static func table(b: Batch, x: float, y0: float, z: float, w: float, d: float, h := 0.72, color := WOOD) -> void:
	b.bb(x, y0 + h - 0.06, z, w, 0.06, d, c(color), true)
	for sx in [-1.0, 1.0]:
		for sz in [-1.0, 1.0]:
			b.bb(x + sx * (w * 0.5 - 0.06), y0, z + sz * (d * 0.5 - 0.06), 0.07, h - 0.06, 0.07, c(DWOOD))


static func stool(b: Batch, x: float, y0: float, z: float, h := 0.42, color := WOOD, yaw := 0.0) -> void:
	b.bb(x, y0 + h - 0.05, z, 0.42, 0.05, 0.42, c(color), false, yaw)
	b.bb(x, y0, z, 0.08, h - 0.05, 0.08, c(DWOOD))


## school desk + chair facing -z (toward the board)
static func desk_set(b: Batch, x: float, y0: float, z: float) -> void:
	b.bb(x, y0 + 0.62, z, 0.95, 0.05, 0.55, c(LWOOD), true)
	b.bb(x - 0.4, y0, z, 0.06, 0.62, 0.5, c(0x5a5f6b))
	b.bb(x + 0.4, y0, z, 0.06, 0.62, 0.5, c(0x5a5f6b))
	b.bb(x, y0 + 0.4, z + 0.62, 0.4, 0.05, 0.38, c(0xd0883a))
	b.bb(x, y0 + 0.4, z + 0.8, 0.4, 0.4, 0.05, c(0xd0883a))
	b.bb(x, y0, z + 0.62, 0.05, 0.4, 0.05, c(0x5a5f6b))


static func shelf(b: Batch, x: float, y0: float, z: float, w: float, d: float, h: float, yaw := 0.0, books := true, shelves := 4) -> void:
	var bs := Basis(Vector3.UP, yaw)
	var wood := c(DWOOD)
	b.box(Vector3(x, y0 + h * 0.5, z), Vector3(w, h, d), wood, true, yaw)  # carcass (solid block, books painted on the front)
	if not books:
		return
	var rng := RandomNumberGenerator.new()
	rng.seed = int(x * 31.0 + z * 17.0)
	for s in shelves:
		var sy := y0 + 0.25 + s * (h - 0.4) / shelves
		var cx := -w * 0.5 + 0.12
		while cx < w * 0.5 - 0.12:
			var bw := rng.randf_range(0.06, 0.14)
			var bh := rng.randf_range(0.22, (h - 0.4) / shelves - 0.06)
			var off := bs * Vector3(cx + bw * 0.5, 0, d * 0.5 + 0.02)
			var col_b := c(BOOKS[rng.randi() % BOOKS.size()])
			b.box(Vector3(x + off.x, sy + bh * 0.5, z + off.z), Vector3(bw, bh, 0.05), col_b, false, yaw)
			cx += bw + 0.015


## bed (long along x): frame, mattress, pillow, blanket
static func bed(b: Batch, x: float, y0: float, z: float, blanket: Color) -> void:
	b.bb(x, y0, z, 2.1, 0.3, 1.1, c(WOOD), true)
	b.bb(x, y0 + 0.3, z, 2.0, 0.16, 1.0, c(0xf4efe4))
	b.bb(x - 0.8, y0 + 0.46, z, 0.4, 0.1, 0.7, c(0xffffff))
	b.bb(x + 0.2, y0 + 0.46, z, 1.4, 0.07, 1.0, blanket)
	b.bb(x - 1.08, y0, z, 0.08, 0.8, 1.1, c(DWOOD))


## sign board with text (not Arabic), faces direction `yaw` (0 = +z / south)
static func signboard(W, text: String, pos: Vector3, yaw: float, w := 3.0, bg := TEAL, fg := Color.WHITE) -> void:
	W.solid.box(pos, Vector3(w, 0.7, 0.1), c(bg), true, yaw)  # collides so the camera arm stops in front of it instead of filling the screen with it
	W.solid.box(pos, Vector3(w + 0.16, 0.78, 0.07), c(0xf4efe4), false, yaw)
	var l := Label3D.new()
	l.text = text
	l.font_size = 46
	l.pixel_size = minf(0.0105, w * 0.9 / (maxf(text.length(), 4) * 0.52 * 46.0))
	l.modulate = fg
	l.outline_size = 6
	l.outline_modulate = Color(0, 0, 0, 0.45)
	l.double_sided = false
	l.rotation.y = yaw
	l.position = pos + Basis(Vector3.UP, yaw) * Vector3(0, 0, 0.065)
	W.add_child(l)
	var l2 := l.duplicate() as Label3D
	l2.rotation.y = yaw + PI
	l2.position = pos + Basis(Vector3.UP, yaw) * Vector3(0, 0, -0.065)
	W.add_child(l2)


# ---------- outdoor props ----------

## street lamp (LampuJalan): pole + arm + glowing head. Registers a lamp for the night light pool.
static func lamp(W, x: float, z: float, y0 := 0.0, h := 4.2) -> void:
	W.solid.cyl(Vector3(x, y0, z), 0.07, h, c(0x3a3f4a), 6, 0.05, true)
	W.solid.bb(x, y0 + h - 0.05, z, 0.5, 0.06, 0.5, c(0x3a3f4a))
	W.lampb.box(Vector3(x, y0 + h - 0.22, z), Vector3(0.34, 0.3, 0.34), c(0xfff2c0))
	W.solid.hip(x, y0 + h + 0.0, z, 0.55, 0.55, 0.2, 0.05, c(0x3a3f4a))
	W.lamps.append(Vector3(x, y0 + h - 0.3, z))


## wooden paling fence between two points (posts every ~2 m, two rails). gap = optional [u0,u1] opening along the run.
static func fence(W, a: Vector2, bpt: Vector2, h := 0.9, color := LWOOD) -> void:
	var len := a.distance_to(bpt)
	if len < 0.5:
		return
	var n := maxi(1, int(round(len / 2.0)))
	var dir := (bpt - a) / len
	var yaw := atan2(-dir.y, dir.x)
	var col_f := c(color)
	for i in n + 1:
		var p := a + dir * (len * i / n)
		W.solid.bb(p.x, 0, p.y, 0.1, h, 0.1, c(DWOOD))
	for ry in [h * 0.35, h * 0.8]:
		var mid := (a + bpt) * 0.5
		W.solid.box(Vector3(mid.x, ry, mid.y), Vector3(len, 0.07, 0.05), col_f, false, yaw)
	# thin collider along the whole run
	var mid2 := (a + bpt) * 0.5
	var sh := BoxShape3D.new()
	sh.size = Vector3(len, h, 0.12)
	W.solid.collider(Transform3D(Basis(Vector3.UP, yaw), Vector3(mid2.x, h * 0.5, mid2.y)), sh)


## fence around a rect with an opening on one side (side letter) around coordinate u of width gap
static func fence_rect(W, r: Rect2, side := "", u := 0.0, gap := 2.2) -> void:
	var x0 := r.position.x
	var x1 := r.end.x
	var z0 := r.position.y
	var z1 := r.end.y
	var runs := {"n": [Vector2(x0, z0), Vector2(x1, z0)], "s": [Vector2(x0, z1), Vector2(x1, z1)], "w": [Vector2(x0, z0), Vector2(x0, z1)], "e": [Vector2(x1, z0), Vector2(x1, z1)]}
	for k: String in runs:
		var a: Vector2 = runs[k][0]
		var bp: Vector2 = runs[k][1]
		if k == side:
			var horiz := k == "n" or k == "s"
			var ua := a.x if horiz else a.y
			var ub := bp.x if horiz else bp.y
			var g0 := u - gap * 0.5
			var g1 := u + gap * 0.5
			var p0 := Vector2(g0, a.y) if horiz else Vector2(a.x, g0)
			var p1 := Vector2(g1, a.y) if horiz else Vector2(a.x, g1)
			if g0 > ua:
				fence(W, a, p0)
			if g1 < ub:
				fence(W, p1, bp)
		else:
			fence(W, a, bp)


static func bench(W, x: float, z: float, yaw := 0.0) -> void:
	var bs := Basis(Vector3.UP, yaw)
	W.solid.box(Vector3(x, 0.45, z), Vector3(1.6, 0.07, 0.45), c(LWOOD), true, yaw)
	W.solid.box(Vector3(x, 0.75, z) + bs * Vector3(0, 0, -0.2), Vector3(1.6, 0.4, 0.06), c(LWOOD), false, yaw)
	for sx in [-0.65, 0.65]:
		var o := bs * Vector3(sx, 0, 0)
		W.solid.bb(x + o.x, 0, z + o.z, 0.08, 0.45, 0.4, c(0x3a3f4a), false, yaw)


static func bin(W, x: float, z: float, color := GREEN) -> void:
	W.solid.cyl(Vector3(x, 0, z), 0.28, 0.75, c(color), 8, 0.32, true)


## tiny flag pole with the Jalur Gemilang-style stripes (red/white) and blue canton
static func flag(W, x: float, z: float, h := 7.0, yaw := 0.0) -> void:
	W.solid.cyl(Vector3(x, 0, z), 0.06, h, c(0xd8d8d8), 6, 0.04, true)
	var bs := Basis(Vector3.UP, yaw)
	var fw := 1.8
	var fh := 0.9
	for i in 14:
		var y := h - 0.1 - (i + 0.5) * fh / 14.0
		var o := bs * Vector3(0.05 + fw * 0.5, 0, 0)
		W.solid.box(Vector3(x + o.x, y, z + o.z), Vector3(fw, fh / 14.0, 0.02), c(0xcc2233 if i % 2 == 0 else 0xf8f8f8), false, yaw)
	var o2 := bs * Vector3(0.05 + fw * 0.25, 0, 0)
	W.solid.box(Vector3(x + o2.x, h - 0.1 - fh * 0.285, z + o2.z), Vector3(fw * 0.5, fh * 0.57, 0.05), c(0x1b2f7a), false, yaw)  # thicker than the stripes: blue on both faces
	# gold crescent + star on the blue canton, on BOTH faces (one-sided it read as the US flag from the road)
	for sd in [1.0, -1.0]:
		var o3 := bs * Vector3(0.05 + fw * 0.2, 0, 0.03 * sd)
		W.solid.sphere(Vector3(x + o3.x, h - 0.1 - fh * 0.285, z + o3.z), 0.16, 0.16, 0.012, c(0xf2c200), 1, 8)
		var o4 := bs * Vector3(0.05 + fw * 0.2 + 0.05, 0, 0.038 * sd)
		W.solid.sphere(Vector3(x + o4.x, h - 0.1 - fh * 0.285, z + o4.z), 0.13, 0.13, 0.012, c(0x1b2f7a), 1, 8)
		var o5 := bs * Vector3(0.05 + fw * 0.34, 0, 0.034 * sd)
		W.solid.sphere(Vector3(x + o5.x, h - 0.1 - fh * 0.285, z + o5.z), 0.07, 0.07, 0.012, c(0xf2c200), 1, 5)
	W.solid.sphere(Vector3(x, h + 0.05, z), 0.09, 0.09, 0.09, c(GOLD), 2, 6)


## A free-standing display board (papan): returns a Node3D whose +Z face is the writable surface (QuadMesh child "Surface").
static func board_node(W, w: float, h: float, pos: Vector3, yaw: float, nm: String) -> Node3D:
	var n := Node3D.new()
	n.name = nm
	n.position = pos
	n.rotation.y = yaw
	var surf := MeshInstance3D.new()
	surf.name = "Surface"
	var q := QuadMesh.new()
	q.size = Vector2(w, h)
	surf.mesh = q
	var m := Batch.lit(Color(0.97, 0.97, 0.94), 0.6)
	surf.material_override = m
	surf.position = Vector3(0, 0, 0.035)
	n.add_child(surf)
	var frame := Batch.new()
	var fc := c(0x8a8f99)
	frame.box(Vector3(0, h * 0.5 + 0.04, 0), Vector3(w + 0.16, 0.08, 0.07), fc)
	frame.box(Vector3(0, -h * 0.5 - 0.04, 0), Vector3(w + 0.16, 0.08, 0.07), fc)
	frame.box(Vector3(-w * 0.5 - 0.04, 0, 0), Vector3(0.08, h, 0.07), fc)
	frame.box(Vector3(w * 0.5 + 0.04, 0, 0), Vector3(0.08, h, 0.07), fc)
	frame.box(Vector3(0, -h * 0.5 - 0.14, 0.06), Vector3(w * 0.8, 0.04, 0.1), fc)
	frame.spawn(n, Batch.solid_mat(), "Frame", false)
	W.add_child(n)
	return n
