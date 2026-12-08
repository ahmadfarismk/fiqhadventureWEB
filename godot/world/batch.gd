extends RefCounted
## Batch: a tiny low-poly mesh builder used by every world file (G-004, world agent).
## Collect boxes / cylinders / spheres / roofs with vertex colours, then spawn() ONE MeshInstance3D (one draw call)
## and spawn_body() ONE StaticBody3D holding all the colliders. Flat shaded, hand-painted look.
## Winding is auto-corrected from a "hint" point inside the solid, so you never worry about vertex order.
## Shared materials (solid / leaf / glow / lamp) live here as statics; world.gd drives glow + lamp at night.

var v := PackedVector3Array()
var nrm := PackedVector3Array()
var col := PackedColorArray()
var shapes: Array = []  # [Transform3D, Shape3D]

static var _solid: StandardMaterial3D
static var _leaf: StandardMaterial3D
static var _glow: StandardMaterial3D
static var _lamp: StandardMaterial3D

const BOX_FACES := [[0, 2, 6, 4], [1, 3, 7, 5], [0, 1, 5, 4], [2, 3, 7, 6], [0, 1, 3, 2], [4, 5, 7, 6]]


## EVERY lit material in the game comes from here, with identical feature flags, so they all share ONE shader.
## Why: the web (Compatibility) renderer compiles a slow "all lights" version of each distinct lit shader at startup,
## ~3-4 s each on a laptop iGPU through ANGLE; 6 distinct shaders froze the page for ~40 s. Only values may differ
## (colour, roughness, emission colour/energy) -- never flags (cull, emission_enabled, vertex colours, transparency).
## Meshes without vertex colours read COLOR = white, so albedo_color alone works for them.
static func lit(c := Color.WHITE, rough := 0.9) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.vertex_color_use_as_albedo = true
	m.vertex_color_is_srgb = true
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.emission_enabled = true
	m.emission = Color.BLACK
	m.albedo_color = c
	m.roughness = rough
	m.metallic_specular = 0.25
	return m


static func _vc_mat(rough: float) -> StandardMaterial3D:
	return lit(Color.WHITE, rough)


static func solid_mat() -> StandardMaterial3D:
	if _solid == null:
		_solid = _vc_mat(0.95)
	return _solid


static func leaf_mat() -> StandardMaterial3D:
	if _leaf == null:
		_leaf = _vc_mat(0.9)
	return _leaf


## Windows: pale glass by day, warm glow at night (world.gd sets emission_energy_multiplier).
static func glow_mat() -> StandardMaterial3D:
	if _glow == null:
		_glow = _vc_mat(0.3)
		_glow.emission = Color(1.0, 0.8, 0.45)
		_glow.emission_energy_multiplier = 0.0
	return _glow


## Street lamp heads, chandeliers.
static func lamp_mat() -> StandardMaterial3D:
	if _lamp == null:
		_lamp = _vc_mat(0.5)
		_lamp.emission = Color(1.0, 0.86, 0.55)
		_lamp.emission_energy_multiplier = 0.0
	return _lamp


func is_empty() -> bool:
	return v.is_empty()


func tri(a: Vector3, b: Vector3, c: Vector3, hint: Vector3, color: Color) -> void:
	var n := (b - a).cross(c - a)
	if n.length_squared() < 1e-10:
		return
	n = n.normalized()
	if n.dot((a + b + c) / 3.0 - hint) < 0.0:
		var t := b
		b = c
		c = t
		n = -n
	# Godot front faces are clockwise: emit a, c, b
	v.append(a)
	v.append(c)
	v.append(b)
	for i in 3:
		nrm.append(n)
		col.append(color)


func quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, hint: Vector3, color: Color) -> void:
	tri(a, b, c, hint, color)
	tri(a, c, d, hint, color)


func collider(xf: Transform3D, shape: Shape3D) -> void:
	shapes.append([xf, shape])


func box(p: Vector3, s: Vector3, color: Color, collide := false, yaw := 0.0) -> void:
	var h := s * 0.5
	var bs := Basis(Vector3.UP, yaw)
	var cs: Array[Vector3] = []
	for i in 8:
		cs.append(p + bs * Vector3(h.x * (1.0 if i & 1 else -1.0), h.y * (1.0 if i & 2 else -1.0), h.z * (1.0 if i & 4 else -1.0)))
	for f: Array in BOX_FACES:
		if f[0] == 0 and f[1] == 1 and f[2] == 5 and p.y - h.y < 0.02:
			continue  # bottom face resting on the ground
		quad(cs[f[0]], cs[f[1]], cs[f[2]], cs[f[3]], p, color)
	if collide:
		var sh := BoxShape3D.new()
		sh.size = s
		shapes.append([Transform3D(bs, p), sh])


## box anchored by its base: x, y0 (bottom), z are the base centre
func bb(x: float, y0: float, z: float, sx: float, sy: float, sz: float, color: Color, collide := false, yaw := 0.0) -> void:
	box(Vector3(x, y0 + sy * 0.5, z), Vector3(sx, sy, sz), color, collide, yaw)


## flat visual rectangle facing up (floors, roads, markings): no collider
func slab(x0: float, z0: float, x1: float, z1: float, y: float, color: Color) -> void:
	var hint := Vector3((x0 + x1) * 0.5, y - 1.0, (z0 + z1) * 0.5)
	quad(Vector3(x0, y, z0), Vector3(x1, y, z0), Vector3(x1, y, z1), Vector3(x0, y, z1), hint, color)


func cyl(base: Vector3, r0: float, h: float, color: Color, sides := 10, r1 := -1.0, collide := false) -> void:
	if r1 < 0.0:
		r1 = r0
	var hint := base + Vector3(0, h * 0.5, 0)
	var top := base + Vector3(0, h, 0)
	for i in sides:
		var a0 := TAU * i / sides
		var a1 := TAU * (i + 1) / sides
		var p0 := base + Vector3(cos(a0) * r0, 0, sin(a0) * r0)
		var p1 := base + Vector3(cos(a1) * r0, 0, sin(a1) * r0)
		var q0 := top + Vector3(cos(a0) * r1, 0, sin(a0) * r1)
		var q1 := top + Vector3(cos(a1) * r1, 0, sin(a1) * r1)
		quad(p0, p1, q1, q0, hint, color)
		if r1 > 0.0:
			tri(top, q0, q1, hint, color)
	if collide:
		var sh := CylinderShape3D.new()
		sh.radius = maxf(r0, r1)
		sh.height = h
		shapes.append([Transform3D(Basis(), base + Vector3(0, h * 0.5, 0)), sh])


## ellipsoid (hemi = upper half only, e.g. domes)
func sphere(c: Vector3, rx: float, ry: float, rz: float, color: Color, rings := 4, sides := 8, hemi := false) -> void:
	var pmax := PI * 0.5 if hemi else PI
	for i in rings:
		var f0 := pmax * i / rings
		var f1 := pmax * (i + 1) / rings
		for j in sides:
			var t0 := TAU * j / sides
			var t1 := TAU * (j + 1) / sides
			quad(_sp(c, rx, ry, rz, f0, t0), _sp(c, rx, ry, rz, f0, t1), _sp(c, rx, ry, rz, f1, t1), _sp(c, rx, ry, rz, f1, t0), c, color)


func _sp(c: Vector3, rx: float, ry: float, rz: float, phi: float, th: float) -> Vector3:
	return c + Vector3(rx * sin(phi) * cos(th), ry * cos(phi), rz * sin(phi) * sin(th))


func _ru(cx: float, cz: float, ridge_x: bool, u: float, w: float, y: float) -> Vector3:
	return Vector3(cx + u, y, cz + w) if ridge_x else Vector3(cx + w, y, cz + u)


## gable roof over a w x d footprint, eave at y, ridge rise above it
func gable(cx: float, y: float, cz: float, w: float, d: float, rise: float, over: float, color: Color, ridge_x := true) -> void:
	var hu := (w if ridge_x else d) * 0.5 + over
	var hv := (d if ridge_x else w) * 0.5 + over
	var hint := Vector3(cx, y + rise * 0.3, cz)
	var e00 := _ru(cx, cz, ridge_x, -hu, -hv, y)
	var e10 := _ru(cx, cz, ridge_x, hu, -hv, y)
	var e11 := _ru(cx, cz, ridge_x, hu, hv, y)
	var e01 := _ru(cx, cz, ridge_x, -hu, hv, y)
	var r0 := _ru(cx, cz, ridge_x, -hu, 0, y + rise)
	var r1 := _ru(cx, cz, ridge_x, hu, 0, y + rise)
	quad(e00, e10, r1, r0, hint, color)
	quad(e01, e11, r1, r0, hint, color.darkened(0.08))
	var wall := color.lightened(0.15)
	tri(e00, e01, r0, hint, wall)
	tri(e10, e11, r1, hint, wall)
	quad(e00, e10, e11, e01, hint, color.darkened(0.3))


## hip roof (four slopes); ridge runs along the longer side
func hip(cx: float, y: float, cz: float, w: float, d: float, rise: float, over: float, color: Color) -> void:
	var rx := w >= d
	var hu := (w if rx else d) * 0.5 + over
	var hv := (d if rx else w) * 0.5 + over
	var rl := maxf(hu - hv, 0.0)
	var hint := Vector3(cx, y + rise * 0.3, cz)
	var e00 := _ru(cx, cz, rx, -hu, -hv, y)
	var e10 := _ru(cx, cz, rx, hu, -hv, y)
	var e11 := _ru(cx, cz, rx, hu, hv, y)
	var e01 := _ru(cx, cz, rx, -hu, hv, y)
	var r0 := _ru(cx, cz, rx, -rl, 0, y + rise)
	var r1 := _ru(cx, cz, rx, rl, 0, y + rise)
	quad(e00, e10, r1, r0, hint, color)
	quad(e01, e11, r1, r0, hint, color.darkened(0.1))
	tri(e00, e01, r0, hint, color.lightened(0.06))
	tri(e10, e11, r1, hint, color.lightened(0.06))
	quad(e00, e10, e11, e01, hint, color.darkened(0.3))


## semicircular arch band in the xy plane (opening faces +/-z), thickness `depth` along z. c = centre of the semicircle's diameter.
func arch(c: Vector3, rin: float, rout: float, depth: float, color: Color, segs := 10) -> void:
	var z := Vector3(0, 0, depth * 0.5)
	for i in segs:
		var a0 := PI * i / segs
		var a1 := PI * (i + 1) / segs
		var d0 := Vector3(cos(a0), sin(a0), 0)
		var d1 := Vector3(cos(a1), sin(a1), 0)
		var dm := (d0 + d1).normalized()
		quad(c + d0 * rin + z, c + d0 * rout + z, c + d1 * rout + z, c + d1 * rin + z, c, color)
		quad(c + d0 * rin - z, c + d0 * rout - z, c + d1 * rout - z, c + d1 * rin - z, c, color)
		quad(c + d0 * rout + z, c + d0 * rout - z, c + d1 * rout - z, c + d1 * rout + z, c, color)
		quad(c + d0 * rin + z, c + d0 * rin - z, c + d1 * rin - z, c + d1 * rin + z, c + dm * (rout + 2.0), color.darkened(0.1))


func mesh() -> ArrayMesh:
	var am := ArrayMesh.new()
	if v.is_empty():
		return am
	var arr: Array = []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = v
	arr[Mesh.ARRAY_NORMAL] = nrm
	arr[Mesh.ARRAY_COLOR] = col
	am.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	return am


func spawn(parent: Node, mat: Material, nm := "Mesh", cast := true) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.name = nm
	mi.mesh = mesh()
	mi.material_override = mat
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if cast else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(mi)
	return mi


func spawn_body(parent: Node, nm := "Body") -> StaticBody3D:
	if shapes.is_empty():
		return null
	var sb := StaticBody3D.new()
	sb.name = nm
	sb.collision_layer = 1
	sb.collision_mask = 0
	for s: Array in shapes:
		var cs := CollisionShape3D.new()
		cs.shape = s[1]
		cs.transform = s[0]
		sb.add_child(cs)
	parent.add_child(sb)
	return sb
