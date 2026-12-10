extends Node3D
## THE WORLD (G-004, world agent). Warm Malaysian kampung, built procedurally around the Map anchors.
## API (kept from the core placeholder):
##   build(root) -> Node3D              creates everything under `root`
##   ground_at(x, z) -> float           exact terrain height (+ raised stilt-house floors)
##   npc(cfg) -> Node3D                 cfg {id, name, at: Vector2, look: Dictionary|String, anim}; returns the Avatar
##   marker(pos: Vector3) / clear_marker()   bouncing objective arrow + ground ring + faint beam, visible from far
##   set_time(hour: float)              sun/moon, sky colours, stars, window + lamp glow, light pool (called every frame by main)
## Additions for feature agents:
##   paip_nodes() -> Array[Node3D]      one tap per Map.POINTS.wudukPaip; node origin = water spout mouth, faces +Z (child Marker3D "Mulut")
##   papan_node() -> Node3D             sekolah whiteboard, 3.0 x 1.4 m, +Z face; child MeshInstance3D "Surface" (QuadMesh) takes your texture
##   balai_papan_node() -> Node3D       balai raya notice board, 2.6 x 1.3 m, same layout
##   get_npc(id) -> Node3D, walk_npc(node, Vector2, speed) -> await, interior_key(pos) -> String ("" outside)
##   night_factor -> float 0..1
##   set_life_level(0|1|2) / get_life_level()   villagers, kids, chickens, cat (off / low / full) - for a future "Grafik" setting
## Layout: batch.gd (mesh builder) util.gd (palette/walls/furniture) terrain.gd nature.gd buildings.gd masjid.gd penduduk.gd (villagers, kids, chickens, cat, NPC head-look/wave)
## Light budget: ONE pool of 12 OmniLight3D (nearest street lamps / interior lights to the player) + sun + moon = under the 14-light cap.
## Debug: F6 cycles screenshot vantage points; `-- --shot=NAME --hour=H --out=FILE` renders one frame to a PNG and quits.

const Batch := preload("res://world/batch.gd")
const U := preload("res://world/util.gd")
const Terrain := preload("res://world/terrain.gd")
const Nature := preload("res://world/nature.gd")
const Buildings := preload("res://world/buildings.gd")
const Penduduk := preload("res://world/penduduk.gd")
const RobloxModels := preload("res://roblox/roblox_models.gd")

const POOL := 12

# --- shared state used by the builders
var solid: Batch
var leaf: Batch
var glow: Batch
var lampb: Batch
var blocked: Array = []   # Rect2 keep-out zones for scatter
var raised: Array = []    # {rect, h} stilt-house floors
var lamps: Array = []     # Vector3 street-lamp heads
var buildings: Array = [] # {key, rect, wb, rb, roof_node}
var paip: Array = []
var papan: Node3D
var balai_papan: Node3D
var water_mat: ShaderMaterial
var mm_nodes: Array = []
var night_factor := 0.0

var _cands: Array = []
var _pool: Array = []
var _sun: DirectionalLight3D
var _moon: DirectionalLight3D
var _env: Environment
var _sky_mat: ProceduralSkyMaterial
var _stars: MeshInstance3D
var _moon_disc: MeshInstance3D
var _disc_mat: StandardMaterial3D
var _disc_node: MeshInstance3D
var _marker: Node3D
var _npcs: Dictionary = {}
var _life: Node  # Penduduk
var _pool_t := 0.0
var _roof_t := 0.0
var _hour := 12.0
var _t := 0.0
var _shot_idx := -1
var _dbg_cam: Camera3D

# hour, sky top, horizon, ground horizon, ambient colour, ambient energy, sun colour, sun energy, moon energy, fog colour
const KEYS := [
	[0.0, "0b1a3a", "1d2f55", "14203a", "86a0d8", 0.9, "ffd9a0", 0.0, 0.55, "1d2f55"],
	[5.0, "0b1a3a", "1d2f55", "14203a", "86a0d8", 0.9, "ffd9a0", 0.0, 0.5, "1d2f55"],
	[6.3, "4b7bb8", "f6b88a", "d8a07a", "ffd9c0", 0.62, "ffb27a", 0.6, 0.0, "f0c7a8"],
	[8.0, "4aa3e0", "c4e8f5", "a8d0d0", "f2f6ff", 0.44, "fff1d0", 0.72, 0.0, "cfe8ef"],
	[12.0, "3d94dd", "b8e4f7", "a8d0d0", "ffffff", 0.46, "fff6e0", 0.8, 0.0, "c6e6f2"],
	[16.5, "4a9ee0", "d2e8f0", "b8d0c8", "fff4e0", 0.44, "ffe2b0", 0.7, 0.0, "d6e6ea"],
	[18.2, "4a5fa0", "ffb070", "d88a60", "ffc9a8", 0.56, "ff9650", 0.55, 0.0, "f0b890"],
	[19.3, "232d62", "c8587a", "7a4a70", "9aa8e0", 0.72, "ff7a50", 0.0, 0.25, "8a5878"],
	[20.6, "0b1a3a", "1d2f55", "14203a", "86a0d8", 0.9, "ffd9a0", 0.0, 0.55, "1d2f55"],
	[24.0, "0b1a3a", "1d2f55", "14203a", "86a0d8", 0.9, "ffd9a0", 0.0, 0.55, "1d2f55"],
]


# ======================================================================= build
func build(root: Node) -> Node3D:
	name = "World"
	root.add_child(self)
	solid = Batch.new()
	leaf = Batch.new()
	glow = Batch.new()
	lampb = Batch.new()
	_setup_sky()
	Terrain.build(self)
	Buildings.build(self)
	RobloxModels.build(self)  # models exported from the Roblox place (godot/roblox)
	Nature.build(self)
	_finish()
	_life = Penduduk.new()
	_life.name = "Penduduk"
	add_child(_life)
	_life.setup(self)
	set_time(10.0)
	_shot_boot()
	return self


func new_building(key: String, rect: Rect2) -> Dictionary:
	var b := {"key": key, "rect": rect, "wb": Batch.new(), "rb": Batch.new(), "roof_node": null}
	buildings.append(b)
	blocked.append(rect.grow(2.0))
	return b


## real light candidate (the pool lights up the nearest ones). interior lights glow softly by day too.
func add_light(pos: Vector3, range_m: float, energy: float, interior := false) -> void:
	_cands.append({"pos": pos, "range": range_m, "energy": energy, "interior": interior})


func _finish() -> void:
	solid.spawn(self, Batch.solid_mat(), "Props")
	solid.spawn_body(self, "PropsBody")
	leaf.spawn(self, Batch.leaf_mat(), "Reeds", false)
	glow.spawn(self, Batch.glow_mat(), "Windows", false)
	lampb.spawn(self, Batch.lamp_mat(), "LampHeads", false)
	for b: Dictionary in buildings:
		var wb: Batch = b["wb"]
		var rb: Batch = b["rb"]
		wb.spawn(self, Batch.solid_mat(), str(b["key"]), true)
		wb.spawn_body(self, str(b["key"]) + "_body")
		if not rb.is_empty():
			b["roof_node"] = rb.spawn(self, Batch.solid_mat(), str(b["key"]) + "_roof", true)
	for lp: Vector3 in lamps:
		_cands.append({"pos": lp, "range": 10.0, "energy": 1.5, "interior": false})
	_build_discs()
	_build_pool()
	_boundary()


func _boundary() -> void:
	# invisible walls at the edge of the 320 m map (outdoors only; interiors never use invisible walls)
	var half := Map.HALF + 1.5
	for s in [[Vector3(0, 3, -half), Vector3(2 * half, 6, 1)], [Vector3(0, 3, half), Vector3(2 * half, 6, 1)], [Vector3(-half, 3, 0), Vector3(1, 6, 2 * half)], [Vector3(half, 3, 0), Vector3(1, 6, 2 * half)]]:
		var sb := StaticBody3D.new()
		sb.collision_layer = 1
		var cs := CollisionShape3D.new()
		var sh := BoxShape3D.new()
		sh.size = s[1]
		cs.shape = sh
		sb.position = s[0]
		sb.add_child(cs)
		add_child(sb)


# soft additive pools of light on the ground under every lamp (visible at night)
func _build_discs() -> void:
	var verts := PackedVector3Array()
	var cols := PackedColorArray()
	var idx := PackedInt32Array()
	var pts: Array = []
	for lp: Vector3 in lamps:
		pts.append(Vector3(lp.x, 0.1, lp.z))
	for pos: Vector3 in pts:
		var base := verts.size()
		verts.append(pos)
		cols.append(Color(1.0, 0.82, 0.5, 1.0))
		for i in 14:
			var a := TAU * i / 14.0
			verts.append(pos + Vector3(cos(a), 0, sin(a)) * 5.0)
			cols.append(Color(1.0, 0.82, 0.5, 0.0))
		for i in 14:
			idx.append_array([base, base + 1 + (i + 1) % 14, base + 1 + i])
	if verts.is_empty():
		return
	var arr: Array = []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = verts
	arr[Mesh.ARRAY_COLOR] = cols
	arr[Mesh.ARRAY_INDEX] = idx
	var am := ArrayMesh.new()
	am.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	_disc_mat = StandardMaterial3D.new()
	_disc_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_disc_mat.vertex_color_use_as_albedo = true
	_disc_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_disc_mat.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	_disc_mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	_disc_mat.albedo_color = Color(1, 1, 1, 0.0)
	_disc_node = MeshInstance3D.new()
	_disc_node.name = "LampPools"
	_disc_node.mesh = am
	_disc_node.material_override = _disc_mat
	_disc_node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(_disc_node)


func _build_pool() -> void:
	for i in POOL:
		var l := OmniLight3D.new()
		l.name = "PoolLight%d" % i
		l.shadow_enabled = false
		l.visible = false
		l.light_color = Color(1.0, 0.86, 0.6)
		l.omni_attenuation = 1.4
		add_child(l)
		_pool.append(l)


# ======================================================================= sky / time
func _setup_sky() -> void:
	_sky_mat = ProceduralSkyMaterial.new()
	_sky_mat.sky_curve = 0.18
	_sky_mat.ground_curve = 0.05
	_sky_mat.sun_angle_max = 6.0
	_sky_mat.sun_curve = 0.12
	var sky := Sky.new()
	sky.sky_material = _sky_mat
	sky.radiance_size = Sky.RADIANCE_SIZE_32  # ambient comes from a colour; radiance only tints specular, 256 cost a re-render each change
	_env = Environment.new()
	_env.background_mode = Environment.BG_SKY
	_env.sky = sky
	_env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	_env.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	_env.fog_enabled = true
	_env.fog_mode = Environment.FOG_MODE_DEPTH
	_env.fog_density = 1.0
	_env.fog_depth_begin = 140.0
	_env.fog_depth_end = 780.0
	_env.fog_depth_curve = 1.3
	if Game.low_end():  # matches the phone camera.far (300)
		_env.fog_depth_begin = 90.0
		_env.fog_depth_end = 290.0
	_env.fog_sky_affect = 0.0
	var we := WorldEnvironment.new()
	we.environment = _env
	add_child(we)
	_sun = DirectionalLight3D.new()
	_sun.name = "Matahari"
	_sun.shadow_enabled = true
	_sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	_sun.directional_shadow_max_distance = 70.0
	_sun.shadow_bias = 0.12
	_sun.shadow_normal_bias = 2.0
	if Game.low_end():  # phones: one shadow split over a shorter range, half-size shadow map
		_sun.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
		_sun.directional_shadow_max_distance = 40.0
		RenderingServer.directional_shadow_atlas_set_size(2048, true)
	add_child(_sun)
	_moon = DirectionalLight3D.new()
	_moon.name = "Bulan"
	_moon.light_color = Color(0.68, 0.78, 1.0)
	_moon.shadow_enabled = false
	_moon.sky_mode = DirectionalLight3D.SKY_MODE_LIGHT_ONLY
	add_child(_moon)
	# stars: unshaded dome around the camera
	var sm := SphereMesh.new()
	sm.radius = 420.0
	sm.height = 840.0
	sm.radial_segments = 24
	sm.rings = 12
	_stars = MeshInstance3D.new()
	_stars.name = "Bintang"
	_stars.mesh = sm
	var sh := Shader.new()
	sh.code = STAR_SHADER
	var m := ShaderMaterial.new()
	m.shader = sh
	_stars.material_override = m
	_stars.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_stars.visible = false
	add_child(_stars)
	var md := SphereMesh.new()
	md.radius = 12.0
	md.height = 24.0
	md.radial_segments = 16
	md.rings = 8
	_moon_disc = MeshInstance3D.new()
	_moon_disc.mesh = md
	var mm := StandardMaterial3D.new()
	mm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mm.albedo_color = Color(1.0, 0.97, 0.85)
	_moon_disc.material_override = mm
	_moon_disc.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_moon_disc.visible = false
	add_child(_moon_disc)


const STAR_SHADER := """
shader_type spatial;
render_mode unshaded, cull_front, depth_draw_never, blend_add, fog_disabled;
uniform float night = 0.0;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void fragment() {
	vec3 d = normalize((MODEL_MATRIX * vec4(VERTEX, 0.0)).xyz);
	vec3 g = d * 70.0;
	vec3 id = floor(g);
	float h = hash(id);
	float star = step(0.992, h) * smoothstep(0.34, 0.0, length(fract(g) - 0.5));
	star *= 0.6 + 0.4 * sin(TIME * 2.0 + h * 80.0);
	star *= smoothstep(0.02, 0.2, d.y);
	ALBEDO = vec3(star) * night * 1.6;
	ALPHA = 1.0;
}
"""


func _key_at(hour: float) -> Dictionary:
	var h := fposmod(hour, 24.0)
	var a: Array = KEYS[0]
	var b: Array = KEYS[1]
	for i in KEYS.size() - 1:
		if h >= KEYS[i][0] and h <= KEYS[i + 1][0]:
			a = KEYS[i]
			b = KEYS[i + 1]
			break
	var t: float = 0.0 if b[0] == a[0] else (h - a[0]) / (b[0] - a[0])
	var col := func(i: int) -> Color: return Color(a[i]).lerp(Color(b[i]), t)
	var num := func(i: int) -> float: return lerpf(a[i], b[i], t)
	return {"top": col.call(1), "hor": col.call(2), "gh": col.call(3), "amb": col.call(4), "amb_e": num.call(5), "sun_c": col.call(6), "sun_e": num.call(7), "moon_e": num.call(8), "fog": col.call(9)}


func set_time(hour: float) -> void:
	_hour = hour
	var k := _key_at(hour)
	_sky_mat.sky_top_color = k["top"]
	_sky_mat.sky_horizon_color = k["hor"]
	_sky_mat.ground_horizon_color = k["hor"]
	_sky_mat.ground_bottom_color = (k["hor"] as Color).darkened(0.12)
	_env.ambient_light_color = k["amb"]
	_env.ambient_light_energy = k["amb_e"]
	_env.fog_light_color = k["fog"]
	var a := (hour - 6.0) / 12.0 * PI
	var sp := Vector3(cos(a) * 0.85, maxf(sin(a), 0.16), 0.4).normalized()
	_sun.light_color = k["sun_c"]
	_sun.light_energy = k["sun_e"]
	_sun.visible = k["sun_e"] > 0.02
	_sun.shadow_enabled = k["sun_e"] > 0.3
	if _sun.is_inside_tree():
		_sun.look_at_from_position(sp * 100.0, Vector3.ZERO, Vector3.UP)
	var mp := Vector3(-cos(a) * 0.8, maxf(-sin(a), 0.0) + 0.5, -0.3).normalized()
	_moon.light_energy = k["moon_e"]
	_moon.visible = k["moon_e"] > 0.02
	if _moon.is_inside_tree():
		_moon.look_at_from_position(mp * 100.0, Vector3.ZERO, Vector3.UP)
	# night factor: 0 by day, 1 deep night (lamps / windows / stars)
	night_factor = clampf(inverse_lerp(18.4, 19.8, fposmod(hour, 24.0)), 0.0, 1.0) if hour >= 12.0 else clampf(inverse_lerp(6.4, 5.4, hour), 0.0, 1.0)
	Batch.glow_mat().emission_energy_multiplier = night_factor * 1.7
	Batch.lamp_mat().emission_energy_multiplier = night_factor * 2.6
	if water_mat:
		water_mat.set_shader_parameter("night", night_factor)
	if _disc_mat:
		_disc_mat.albedo_color = Color(1, 1, 1, night_factor * 0.55)
		_disc_node.visible = night_factor > 0.02
	(_stars.material_override as ShaderMaterial).set_shader_parameter("night", night_factor)
	_stars.visible = night_factor > 0.05
	_moon_disc.visible = k["moon_e"] > 0.1
	_moon_disc.set_meta("dir", mp)


# ======================================================================= per-frame
func _process(dt: float) -> void:
	_t += dt
	var cam := get_viewport().get_camera_3d()
	if cam:
		_stars.global_position = cam.global_position
		if _moon_disc.visible:
			_moon_disc.global_position = cam.global_position + (_moon_disc.get_meta("dir") as Vector3) * 380.0
	var pp := _focus()
	_pool_t -= dt
	if _pool_t <= 0.0:
		_pool_t = 0.35
		_update_pool(pp)
	_roof_t -= dt
	if _roof_t <= 0.0:
		_roof_t = 0.12
		var p2 := Vector2(pp.x, pp.z)
		for b: Dictionary in buildings:
			var n = b["roof_node"]
			if n:
				(n as Node3D).visible = not (b["rect"] as Rect2).grow(0.25).has_point(p2)
	if _marker:
		_anim_marker(dt, cam)


func _focus() -> Vector3:
	if is_instance_valid(Game.player):
		return (Game.player as Node3D).global_position
	var cam := get_viewport().get_camera_3d()
	return cam.global_position if cam else Vector3.ZERO


func _update_pool(pp: Vector3) -> void:
	var live: Array = []
	for c: Dictionary in _cands:
		var e: float = c["energy"]
		var en := e * (lerpf(0.65, 1.0, night_factor) if c["interior"] else night_factor)
		if en < 0.05:
			continue
		var pos: Vector3 = c["pos"]
		live.append([pos.distance_squared_to(pp), c, en])
	live.sort_custom(func(a: Array, b: Array): return a[0] < b[0])
	for i in POOL:
		var l: OmniLight3D = _pool[i]
		if i < live.size():
			var c: Dictionary = live[i][1]
			l.visible = true
			l.global_position = c["pos"]
			l.omni_range = c["range"]
			l.light_energy = live[i][2]
		else:
			l.visible = false


# ======================================================================= queries
func ground_at(x: float, z: float) -> float:
	var h := Terrain.height(x, z)
	for r: Dictionary in raised:
		if (r["rect"] as Rect2).has_point(Vector2(x, z)):
			return maxf(h, r["h"])
	return h


func paip_nodes() -> Array:
	return paip


func papan_node() -> Node3D:
	return papan


func balai_papan_node() -> Node3D:
	return balai_papan


func interior_key(pos: Vector3) -> String:
	for b: Dictionary in buildings:
		if (b["rect"] as Rect2).has_point(Vector2(pos.x, pos.z)):
			return str(b["key"])
	return ""


func get_npc(id: String) -> Node3D:
	return _npcs.get(id)


# ======================================================================= npc
func npc(cfg: Dictionary) -> Node3D:
	var look: Variant = cfg.get("look", cfg.get("preset", {}))
	var a: Node3D = Avatar.new_avatar(look)
	a.name = str(cfg.get("id", "npc"))
	var at: Vector2 = cfg.get("at", Vector2.ZERO)
	a.position = Vector3(at.x, ground_at(at.x, at.y), at.y)
	if cfg.has("face"):
		a.rotation.y = float(cfg["face"])
	add_child(a)
	a.play(str(cfg.get("anim", "idle")))
	if cfg.has("name") and str(cfg["name"]) != "":
		var l := Label3D.new()
		l.text = str(cfg["name"])
		l.position = Vector3(0, 2.1, 0)
		l.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		l.pixel_size = 0.006
		l.no_depth_test = false  # G-009: was true, labels showed through house walls
		l.fixed_size = false
		l.outline_size = 8
		l.outline_modulate = Color(0.06, 0.1, 0.18, 0.8)
		a.add_child(l)
	_npcs[a.name] = a
	_life.watch(a)
	return a


## Living-kampung detail: 0 = off, 1 = low (phones), 2 = full. Default 2 on desktop, 1 when Game.is_touch.
func set_life_level(l: int) -> void:
	_life.set_level(l)


func get_life_level() -> int:
	return _life.level


## walk an NPC to a ground point (awaitable); plays walk then idle
func walk_npc(a: Node3D, to: Vector2, speed := 1.6) -> void:
	a.call("play", "walk")
	while is_instance_valid(a):
		var cur := Vector2(a.position.x, a.position.z)
		var d := to - cur
		if d.length() < 0.15:
			break
		var step := minf(d.length(), speed * get_process_delta_time())
		var nxt := cur + d.normalized() * step
		a.position = Vector3(nxt.x, ground_at(nxt.x, nxt.y), nxt.y)
		a.rotation.y = lerp_angle(a.rotation.y, atan2(d.x, d.y), 0.2)
		await get_tree().process_frame
	if is_instance_valid(a):
		a.call("play", "idle")


# ======================================================================= marker
func marker(pos: Vector3) -> void:
	clear_marker()
	_marker = Node3D.new()
	_marker.name = "Penanda"
	_marker.position = pos
	var gold := StandardMaterial3D.new()
	gold.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	gold.albedo_color = Color("e0a03c")
	var arrow := Node3D.new()
	arrow.name = "Anak"
	var cone := MeshInstance3D.new()
	var cm := CylinderMesh.new()
	cm.top_radius = 0.0
	cm.bottom_radius = 0.7
	cm.height = 1.1
	cone.mesh = cm
	cone.rotation.x = PI  # point downward
	cone.position = Vector3(0, 0.55, 0)
	cone.material_override = gold
	arrow.add_child(cone)
	var shaft := MeshInstance3D.new()
	var sm := CylinderMesh.new()
	sm.top_radius = 0.22
	sm.bottom_radius = 0.22
	sm.height = 0.9
	shaft.mesh = sm
	shaft.position = Vector3(0, 1.55, 0)
	shaft.material_override = gold
	arrow.add_child(shaft)
	arrow.position = Vector3(0, 3.0, 0)
	_marker.add_child(arrow)
	var ring := MeshInstance3D.new()
	ring.name = "Cincin"
	var tm := TorusMesh.new()
	tm.inner_radius = 1.3
	tm.outer_radius = 1.65
	ring.mesh = tm
	ring.scale = Vector3(1, 0.05, 1)
	ring.position = Vector3(0, 0.12, 0)
	var rm := StandardMaterial3D.new()
	rm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	rm.albedo_color = Color(0.88, 0.63, 0.24, 0.9)
	rm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	ring.material_override = rm
	_marker.add_child(ring)
	var beam := MeshInstance3D.new()
	beam.name = "Sinar"
	var bm := CylinderMesh.new()
	bm.top_radius = 0.5
	bm.bottom_radius = 0.9
	bm.height = 40.0
	beam.mesh = bm
	beam.position = Vector3(0, 20.0, 0)
	var bmat := StandardMaterial3D.new()
	bmat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	bmat.albedo_color = Color(0.95, 0.75, 0.3, 0.14)
	bmat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	bmat.cull_mode = BaseMaterial3D.CULL_DISABLED
	beam.material_override = bmat
	beam.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_marker.add_child(beam)
	add_child(_marker)


func clear_marker() -> void:
	if _marker:
		_marker.queue_free()
		_marker = null


func _anim_marker(_dt: float, cam: Camera3D) -> void:
	var k := 1.0
	if cam:
		k = clampf(cam.global_position.distance_to(_marker.global_position) / 22.0, 1.0, 4.0)
	var arrow: Node3D = _marker.get_node("Anak")
	arrow.position.y = 3.0 * k * 0.6 + 0.4 + sin(_t * 3.2) * 0.35 * k
	arrow.scale = Vector3.ONE * k
	arrow.rotation.y = _t * 1.4
	var ring: Node3D = _marker.get_node("Cincin")
	var pulse := 1.0 + 0.18 * sin(_t * 3.2)
	ring.scale = Vector3(pulse * minf(k, 2.0), 0.05, pulse * minf(k, 2.0))


# ======================================================================= debug shots
const SHOTS := [
	{"n": "overview", "cam": Vector3(-30, 70, 95), "at": Vector3(0, 12, -15), "pl": Vector3(-38, 0.5, 30), "h": 10.0},
	{"n": "masjid", "cam": Vector3(18, 5.5, -34), "at": Vector3(0, 6, -78), "pl": Vector3(-38, 0.5, 30), "h": 10.0},
	{"n": "masjid_in", "cam": Vector3(0, 2.6, -64.5), "at": Vector3(0, 3.0, -90), "pl": Vector3(0, 0.5, -70), "h": 10.0},
	{"n": "masjid_in2", "cam": Vector3(12, 5.5, -90), "at": Vector3(-4, 1.5, -72), "pl": Vector3(0, 0.5, -72), "h": 10.0},
	{"n": "wuduk", "cam": Vector3(24, 2.4, -47.5), "at": Vector3(26, 1.0, -54), "pl": Vector3(26, 0.5, -52), "h": 10.0},
	{"n": "sekolah_in", "cam": Vector3(64, 2.4, 14.4), "at": Vector3(64, 1.6, 1.5), "pl": Vector3(64, 0.5, 10), "h": 10.0},
	{"n": "perpus_in", "cam": Vector3(64, 2.6, -32), "at": Vector3(64, 1.4, -44), "pl": Vector3(64, 0.5, -34), "h": 10.0},
	{"n": "kedai_in", "cam": Vector3(-84, 2.4, 16.4), "at": Vector3(-84, 1.0, 8), "pl": Vector3(-84, 0.5, 13), "h": 10.0},
	{"n": "rumah_in", "cam": Vector3(-35, 2.8, 36.5), "at": Vector3(-42, 1.0, 43), "pl": Vector3(-38, 1.2, 40), "h": 10.0},
	{"n": "rumah_katil", "cam": Vector3(-38.6, 1.9, 40.4), "at": Vector3(-42.4, 0.85, 43.7), "pl": Vector3(-33.2, 1.2, 38.8), "h": 10.0},
	{"n": "rumah_dapur", "cam": Vector3(-41.5, 2.5, 39.5), "at": Vector3(-33.5, 0.9, 40.5), "pl": Vector3(-43.2, 1.2, 38.0), "h": 10.0},
	{"n": "rumah_row", "cam": Vector3(-60, 6, 90), "at": Vector3(-30, 1.5, 112), "pl": Vector3(-38, 0.5, 30), "h": 17.0},
	{"n": "tasik", "cam": Vector3(-78, 6, 50), "at": Vector3(-112, 0, 62), "pl": Vector3(-38, 0.5, 30), "h": 16.0},
	{"n": "padang", "cam": Vector3(2, 8, 30), "at": Vector3(22, 0, 52), "pl": Vector3(-38, 0.5, 30), "h": 10.0},
	{"n": "penduduk", "cam": Vector3(-4, 3.2, 20), "at": Vector3(30, 1.2, 28.5), "pl": Vector3(-38, 0.5, 30), "h": 10.0},
	{"n": "kanak", "cam": Vector3(0, 4, 36), "at": Vector3(22, 0.8, 52), "pl": Vector3(-38, 0.5, 30), "h": 10.0},
	{"n": "ayam", "cam": Vector3(-30, 1.6, 100.5), "at": Vector3(-28, 0.2, 105.5), "pl": Vector3(-38, 0.5, 30), "h": 10.0},
	{"n": "kucing", "cam": Vector3(-26, 1.4, 14.5), "at": Vector3(-21, 0.2, 10.8), "pl": Vector3(-38, 0.5, 30), "h": 10.0},
	{"n": "kampung", "cam": Vector3(-10, 7, 18), "at": Vector3(20, 3, 8), "pl": Vector3(-38, 0.5, 30), "h": 10.0},
	{"n": "marker", "cam": Vector3(2, 14, -22), "at": Vector3(0, 2, -62), "pl": Vector3(-38, 0.5, 30), "h": 10.0},
	{"n": "malam_masjid", "cam": Vector3(14, 4.5, -36), "at": Vector3(0, 5, -78), "pl": Vector3(-38, 0.5, 30), "h": 21.0},
	{"n": "malam_jalan", "cam": Vector3(-20, 3, 40), "at": Vector3(0, 2, 20), "pl": Vector3(-38, 0.5, 30), "h": 21.5},
	{"n": "senja", "cam": Vector3(-20, 4, 60), "at": Vector3(30, 8, -40), "pl": Vector3(-38, 0.5, 30), "h": 18.6},
]


func _shot_by_name(n: String) -> int:
	for i in SHOTS.size():
		if SHOTS[i]["n"] == n:
			return i
	return -1


func _apply_shot(i: int) -> void:
	if i < 0:
		if _dbg_cam:
			_dbg_cam.queue_free()
			_dbg_cam = null
		if is_instance_valid(Game.camera):
			(Game.camera as Camera3D).make_current()
		return
	var s: Dictionary = SHOTS[i]
	if _dbg_cam == null:
		_dbg_cam = Camera3D.new()
		_dbg_cam.far = 800.0
		_dbg_cam.fov = 62.0
		add_child(_dbg_cam)
	_dbg_cam.global_position = s["cam"]
	_dbg_cam.look_at(s["at"], Vector3.UP)
	_dbg_cam.make_current()
	if is_instance_valid(Game.player):
		(Game.player as Node3D).global_position = s["pl"]
	if Clock:
		Clock.set_hour(s["h"])
	set_time(s["h"])


func _unhandled_input(e: InputEvent) -> void:
	if e is InputEventKey and e.pressed and not e.echo and e.keycode == KEY_F6:
		_shot_idx += 1
		if _shot_idx >= SHOTS.size():
			_shot_idx = -1
		_apply_shot(_shot_idx)


func _shot_boot() -> void:
	var args := OS.get_cmdline_user_args()
	var shot := ""
	var out := ""
	var hour := -1.0
	for a in args:
		if a.begins_with("--shot="):
			shot = a.substr(7)
		elif a.begins_with("--out="):
			out = a.substr(6)
		elif a.begins_with("--hour="):
			hour = float(a.substr(7))
	if shot == "":
		return
	_shoot(shot, out, hour)


func _shoot(shot: String, out: String, hour: float) -> void:
	await get_tree().create_timer(1.2).timeout
	var i := _shot_by_name(shot)
	if i < 0:
		push_error("unknown shot " + shot)
		get_tree().quit(1)
		return
	_apply_shot(i)
	if shot == "marker":
		marker(Vector3(0, 0, -62))
	if hour >= 0.0:
		Clock.set_hour(hour)
		set_time(hour)
	if UI:
		UI.hide()
	if Clock:
		Clock.pause("shot")
	for k in 24:
		await get_tree().process_frame
	await RenderingServer.frame_post_draw
	var img := get_viewport().get_texture().get_image()
	img.save_png(out if out != "" else "user://shot_%s.png" % shot)
	print("SHOT saved ", out, " fps=", Engine.get_frames_per_second())
	get_tree().quit()
