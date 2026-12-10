class_name Avatar
extends Node3D
## Procedural low-poly chibi characters (G-003). No imported assets: every avatar is ~40-60 MeshInstance3D built from
## primitives, with shared (cached) materials/meshes, so 20 NPCs + 8 remote players stay cheap on web.
##
## PUBLIC API (stable, used by core/player.gd and world/world.gd):
##   Avatar.new_avatar(look)      look = preset id String ("ustaz_hakim") OR a look Dictionary (see avatar_presets.gd)
##   Avatar.PRESETS               id -> look dict for the whole look sheet (spec section 7)
##   apply_look(look)             rebuild with a new look (id or dict)
##   play(anim, blend = 0.2)      blend = seconds to settle; every pose change is smoothed
##   await play_once(anim)        plays ~1.2 s (one wuduk "rep"), then returns to the previous looping anim
##   set_emote("neutral"|"happy"|"think"|"surprised"|"sleepy"|"proud")   face only (no sad/failure faces, red line 6)
##   point(name) -> Node3D        "hand_r" "hand_l" "head" "foot_r" "foot_l" "mouth" "broom"/"prop" (follows sweep/read/carry)
##   lengan_gulung / kaki_gulung  sleeves rolled to the elbow / trouser or kain hem rolled up (wuduk); set_wuduk_ready(bool)
##   set_headwear("songkok"|"kopiah"|"serban"|"tudung"|"none", color)   e.g. swap songkok->kopiah in the masjid
##   auto_props                   true = show a built-in broom/book/box/paper while those anims play (default false)
## Faces +Z, feet at y = 0, character's right hand is on -X. Kid = 1.4 m, remaja ~1.6, dewasa ~1.7 (node scale).
## RED LINE 1: no prayer pose exists here; see avatar_anim.gd.

const Anim := preload("res://avatar/avatar_anim.gd")
const PRESETS: Dictionary = preload("res://avatar/avatar_presets.gd").DATA

const ANIMS := ["idle", "walk", "run", "sit", "talk", "wave", "point", "clap", "think", "sweep", "carry", "read", "write",
	"wuduk_niat", "wuduk_tangan_pergelangan", "wuduk_kumur", "wuduk_hidung", "wuduk_muka", "wuduk_tangan_kanan",
	"wuduk_tangan_kiri", "wuduk_kepala", "wuduk_telinga", "wuduk_kaki_kanan", "wuduk_kaki_kiri", "wuduk_doa"]

## Age -> [node scale, head scale, stoop degrees]
const AGES := {"kanak": [1.0, 1.0, 0.0], "remaja": [1.14, 0.94, 0.0], "dewasa": [1.215, 0.89, 0.0], "warga": [1.19, 0.9, 9.0]}
const EMOTES := {  # brow_y, brow_tilt, smile x, smile y, open
	"neutral": [0.0, 0.0, 1.0, 0.7, 0.0], "happy": [0.008, -3.0, 1.15, 1.5, 0.0], "think": [0.004, 8.0, 0.7, 0.25, 0.0],
	"surprised": [0.022, -6.0, 0.6, 0.3, 0.65], "sleepy": [-0.012, -10.0, 0.8, 0.5, 0.0], "proud": [0.006, 3.0, 1.2, 1.2, 0.0]}

static var _mc: Dictionary = {}   # shared materials + meshes (one set for the whole game)

var look: Dictionary = {}
var anim := "idle"
var auto_props := false
var lengan_gulung := false:
	set(v):
		lengan_gulung = v
		_apply_gulung()
var kaki_gulung := false:
	set(v):
		kaki_gulung = v
		_apply_gulung()

var _L: Dictionary = {}                 # normalised look
var _J: Dictionary = {}                 # joint name -> Node3D
var _cur: Dictionary = {}               # joint name -> current euler (rad), the source of truth we write to the nodes
var _pts: Dictionary = {}
var _body: Node3D
var _tunic: Node3D
var _hat_root: Node3D
var _prop: Node3D
var _prop_mesh: Node3D
var _eyes: Array = []
var _brows: Array = []
var _mouth: Node3D
var _mouth_open: MeshInstance3D
var _cloth_fore: Array = []             # [r, l] sleeve forearm meshes
var _cloth_shin: Array = []
var _skirt: MeshInstance3D
var _skirt_dims := Vector2.ONE
var _t := 0.0
var _rate := 15.0
var _snap := true
var _once_token := 0
var _prev_anim := "idle"
var _blink_at := 2.0
var _blink := 0.0
var _emote := "neutral"
var _face := [0.0, 0.0, 1.0, 0.7, 0.0]
var _eyes_shut := 0.0
var _mouth_amt := 0.0
var _y := 0.0
var _z := 0.0
var _stoop := 0.0
var _skirted := false
var _prop_kind := ""


static func new_avatar(p_look: Variant = {}) -> Node3D:
	var a := Avatar.new()
	a.apply_look(p_look)
	return a


# ---------------------------------------------------------------- shared resources

static func _col(v: Variant, fallback: Color) -> Color:
	if v is Color:
		return v
	if v is String and (v as String) != "":
		return Color(v)
	return fallback


static func _mat(c: Color, rough: float = 0.9, two_sided: bool = false) -> StandardMaterial3D:
	var key := "m%s%s%s" % [c.to_html(false), rough, two_sided]
	if not _mc.has(key):
		var m := preload("res://world/batch.gd").lit(c, rough)  # shared lit shader (always two-sided); see Batch.lit
		_mc[key] = m
	return _mc[key]


static func _mesh(key: String, maker: Callable) -> Mesh:
	if not _mc.has(key):
		_mc[key] = maker.call()
	return _mc[key]


static func _sph(r: float, seg: int = 16) -> Mesh:
	return _mesh("s%s_%s" % [r, seg], func() -> Mesh:
		var m := SphereMesh.new()
		m.radius = r
		m.height = r * 2.0
		m.radial_segments = seg
		m.rings = maxi(4, seg / 2)
		return m)


static func _capm(r: float, h: float) -> Mesh:
	return _mesh("c%s_%s" % [r, h], func() -> Mesh:
		var m := CapsuleMesh.new()
		m.radius = r
		m.height = h
		m.radial_segments = 12
		m.rings = 4
		return m)


static func _cyl(top: float, bottom: float, h: float, seg: int = 20) -> Mesh:
	return _mesh("y%s_%s_%s_%s" % [top, bottom, h, seg], func() -> Mesh:
		var m := CylinderMesh.new()
		m.top_radius = top
		m.bottom_radius = bottom
		m.height = h
		m.radial_segments = seg
		m.rings = 1
		return m)


static func _box(x: float, y: float, z: float) -> Mesh:
	return _mesh("b%s_%s_%s" % [x, y, z], func() -> Mesh:
		var m := BoxMesh.new()
		m.size = Vector3(x, y, z)
		return m)


static func _torus(inner: float, outer: float) -> Mesh:
	return _mesh("t%s_%s" % [inner, outer], func() -> Mesh:
		var m := TorusMesh.new()
		m.inner_radius = inner
		m.outer_radius = outer
		m.rings = 20
		m.ring_segments = 8
		return m)


## Spherical cap: the part of a sphere within `deg` degrees of its +Y pole. Used for hair, kopiah, tudung, turban.
static func _dome(r: float, deg: float, seg: int = 24) -> Mesh:
	return _mesh("d%s_%s" % [r, deg], func() -> Mesh:
		var rings := 8
		var v := PackedVector3Array()
		var n := PackedVector3Array()
		var idx := PackedInt32Array()
		for i in range(rings + 1):
			var th := deg_to_rad(deg) * float(i) / rings
			for j in range(seg + 1):
				var fi := TAU * float(j) / seg
				var d := Vector3(sin(th) * cos(fi), cos(th), sin(th) * sin(fi))
				v.append(d * r)
				n.append(d)
		for i in range(rings):
			for j in range(seg):
				var a := i * (seg + 1) + j
				idx.append_array([a, a + seg + 1, a + 1, a + 1, a + seg + 1, a + seg + 2])
		var arr := []
		arr.resize(Mesh.ARRAY_MAX)
		arr[Mesh.ARRAY_VERTEX] = v
		arr[Mesh.ARRAY_NORMAL] = n
		arr[Mesh.ARRAY_INDEX] = idx
		var am := ArrayMesh.new()
		am.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
		return am)


## Thin curved ribbon in the XY plane (a smile). Angles in degrees around +X, 270 = straight down.
static func _arc(r: float, a0: float, a1: float, th: float) -> Mesh:
	return _mesh("a%s_%s_%s_%s" % [r, a0, a1, th], func() -> Mesh:
		var v := PackedVector3Array()
		var n := PackedVector3Array()
		var idx := PackedInt32Array()
		var segs := 10
		for i in range(segs + 1):
			var a := deg_to_rad(lerpf(a0, a1, float(i) / segs))
			var d := Vector3(cos(a), sin(a), 0)
			v.append(d * (r + th * 0.5))
			v.append(d * (r - th * 0.5))
			n.append(Vector3.BACK)
			n.append(Vector3.BACK)
		for i in range(segs):
			var k := i * 2
			idx.append_array([k, k + 2, k + 1, k + 1, k + 2, k + 3])
		var arr := []
		arr.resize(Mesh.ARRAY_MAX)
		arr[Mesh.ARRAY_VERTEX] = v
		arr[Mesh.ARRAY_NORMAL] = n
		arr[Mesh.ARRAY_INDEX] = idx
		var am := ArrayMesh.new()
		am.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
		return am)


func _add(parent: Node, mesh: Mesh, mat: Material, pos: Vector3 = Vector3.ZERO, rot_deg: Vector3 = Vector3.ZERO,
		scl: Vector3 = Vector3.ONE) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = mat
	mi.position = pos
	mi.rotation_degrees = rot_deg
	mi.scale = scl
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(mi)
	return mi


func _node(parent: Node, pos: Vector3, nm: String = "") -> Node3D:
	var n := Node3D.new()
	n.position = pos
	if nm != "":
		n.name = nm
	parent.add_child(n)
	return n


# ---------------------------------------------------------------- look

func _norm(raw: Variant) -> Dictionary:
	var src: Dictionary = {}
	if raw is String:
		src = PRESETS.get(raw, PRESETS["extra_1"])
	elif raw is Dictionary:
		src = raw
	var l: Dictionary = src.duplicate()
	var fem: bool = str(l.get("gender", "L")) == "P"
	l["gender"] = "P" if fem else "L"
	l["age"] = str(l.get("age", "kanak"))
	if not AGES.has(l["age"]):
		l["age"] = "kanak"
	if not l.has("style"):
		l["style"] = "kurung" if fem else "melayu"
	# Headwear, with the older {tudung|kopiah: colour} keys still accepted. Females always get a tudung.
	if not l.has("headwear"):
		if l.get("tudung") != null:
			l["headwear"] = "tudung"
			l["headwear_color"] = l["tudung"]
		elif l.get("kopiah") != null:
			l["headwear"] = "kopiah"
			l["headwear_color"] = l["kopiah"]
		else:
			l["headwear"] = "tudung" if fem else "none"
	if fem and l["headwear"] != "tudung":
		l["headwear"] = "tudung"
	if not l.has("hair"):
		l["hair"] = "none" if fem else "short"
	if not l.has("seluar") and l.has("kain"):
		l["seluar"] = l["kain"]
	return l


func _stylecfg() -> Dictionary:
	var st: String = _L["style"]
	var baju := _col(_L.get("baju"), Color("#F4EFE4") if st == "melayu" else Color("#186A72"))
	var seluar := _col(_L.get("seluar"), Color("#24324A"))
	var kain := _col(_L.get("kain"), baju)
	return {"style": st, "baju": baju, "seluar": seluar, "kain": kain, "vest": _col(_L.get("vest"), baju)}


func apply_look(p_look: Variant = {}) -> void:
	_L = _norm(p_look)
	look = _L
	_build()


func set_headwear(kind: String, color: Variant = null) -> void:
	_L["headwear"] = kind
	if color != null:
		_L["headwear_color"] = color
	_build_headwear()


func set_wuduk_ready(on: bool) -> void:
	lengan_gulung = on
	kaki_gulung = on


func point(pname: String) -> Node3D:
	if pname == "broom":
		return _prop
	return _pts.get(pname, self)


func height() -> float:
	return 1.4 * scale.y


# ---------------------------------------------------------------- building

func _build() -> void:
	for c in get_children():
		remove_child(c)
		c.queue_free()
	_J.clear()
	_cur.clear()
	_pts.clear()
	_eyes.clear()
	_brows.clear()
	_cloth_fore = [null, null]
	_cloth_shin = [null, null]
	var cfg := _stylecfg()
	var st: String = cfg["style"]
	var ag: Array = AGES[_L["age"]]
	var size: float = float(_L.get("size", 1.0)) * ag[0]
	scale = Vector3.ONE * size
	_stoop = ag[2]
	var build: float = float(_L.get("build", 1.0)) * (0.82 if str(_L.get("fit_atas", "")) == "ketat" else 1.0)
	var skin := _col(_L.get("skin"), Color("#D9A07A"))
	var baju: Color = cfg["baju"]
	var torso_col: Color = cfg["vest"] if st == "vest" else baju
	var seluar: Color = cfg["seluar"]
	var long_skirt := st == "kurung" or st == "jubah"
	if _L.has("skirt"):   # Kedai Baju: a kurung top over trousers, or a kain under any top
		long_skirt = bool(_L["skirt"])
	_skirted = long_skirt
	var m_skin := _mat(skin, 0.75)
	var m_baju := _mat(baju)
	var m_torso := _mat(torso_col)
	var m_pants := _mat(cfg["kain"] if long_skirt else seluar)
	var m_shoe := _mat(_col(_L.get("shoe"), Color("#2B2B33")), 0.6)

	# blob shadow (meshes cast none, so this grounds the character)
	var blob_m := StandardMaterial3D.new()
	if not _mc.has("blob"):
		blob_m.albedo_color = Color(0, 0, 0, 0.26)
		blob_m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		blob_m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		_mc["blob"] = blob_m
	_add(self, _cyl(0.3, 0.3, 0.004, 20), _mc["blob"], Vector3(0, 0.012, 0))

	_body = _node(self, Vector3(0, Anim.HIPY, 0), "Body")
	_J["body"] = _body
	var torso := _node(_body, Vector3.ZERO, "Torso")
	_J["torso"] = torso
	# torso, pelvis, tunic
	_add(torso, _capm(0.165, 0.46), m_torso, Vector3(0, 0.17, 0), Vector3.ZERO, Vector3(build, 1, 0.8))
	_add(_body, _sph(0.15), m_pants, Vector3(0, -0.03, 0), Vector3.ZERO, Vector3(1.0 * build, 0.72, 0.85))
	var hem := {"melayu": 0.5, "kemeja": 0.54, "tshirt": 0.57, "vest": 0.54, "kurung": 0.38, "jubah": 0.5}[st] as float
	var tun_top := 0.7
	var tun_h := tun_top - hem
	var tun_r1 := 0.152 * build
	var tun_r2 := (0.22 if st == "kurung" else 0.19 if st != "kemeja" else 0.2) * build
	_tunic = _node(_body, Vector3.ZERO, "Tunic")   # hangs from the hips, follows only 40% of the torso lean
	_add(_tunic, _cyl(tun_r1, tun_r2, tun_h), m_torso, Vector3(0, (tun_top + hem) / 2.0 - Anim.HIPY, 0), Vector3.ZERO, Vector3(1, 1, 0.86))
	_add(torso, _cyl(0.062, 0.07, 0.1, 10), m_skin, Vector3(0, 0.37, 0))   # neck
	if long_skirt:
		var skirt_top := 0.52 if st == "kurung" else 0.55
		var skirt_h := skirt_top - 0.06
		var r_bot := 0.24 if st == "jubah" else 0.235
		var m_sk := _mat(cfg["kain"] if st == "kurung" or _L.has("skirt") else baju)
		_skirt = _add(_body, _cyl(0.19 * build, r_bot, skirt_h), m_sk, Vector3(0, (skirt_top + 0.06) / 2.0 - Anim.HIPY, 0), Vector3.ZERO, Vector3(1, 1, 0.9))
		_skirt_dims = Vector2(skirt_top, skirt_h)
	else:
		_skirt = null
	if _L.get("samping") != null and st == "melayu":
		var m_sam := _mat(_col(_L["samping"], Color("#E0A03C")))
		_add(_body, _cyl(0.205 * build, 0.225 * build, 0.22), m_sam, Vector3(0, 0.51 - Anim.HIPY, 0), Vector3.ZERO, Vector3(1, 1, 0.88))
	if _L.get("apron") != null:
		_add(torso, _box(0.2, 0.34, 0.03), _mat(_col(_L["apron"], Color("#F4EFE4"))), Vector3(0, 0.0, 0.158), Vector3(6, 0, 0))
	if _L.get("bag") != null:
		var m_bag := _mat(_col(_L["bag"], Color("#E0A03C")))
		_add(torso, _box(0.22, 0.28, 0.1), m_bag, Vector3(0, 0.12, -0.17))
		_add(torso, _box(0.03, 0.34, 0.03), m_bag, Vector3(-0.1 * build, 0.17, 0.0), Vector3(0, 0, 0))
		_add(torso, _box(0.03, 0.34, 0.03), m_bag, Vector3(0.1 * build, 0.17, 0.0), Vector3(0, 0, 0))
	if _L.get("lanyard") != null:
		var m_ln := _mat(_col(_L["lanyard"], Color("#F4EFE4")))
		_add(torso, _box(0.012, 0.3, 0.012), m_ln, Vector3(-0.045, 0.2, 0.134), Vector3(0, 0, -10))
		_add(torso, _box(0.012, 0.3, 0.012), m_ln, Vector3(0.045, 0.2, 0.134), Vector3(0, 0, 10))
		_add(torso, _box(0.07, 0.09, 0.012), m_ln, Vector3(0, 0.05, 0.14))
	# head
	var head := _node(torso, Vector3(0, 0.38, 0), "Head")
	_J["head"] = head
	var hs: float = ag[1]
	head.scale = Vector3.ONE * hs
	var hc := _node(head, Vector3(0, 0.18, 0), "HeadC")
	_pts["head"] = hc
	_pts["mouth"] = _node(hc, Vector3(0, -0.09, 0.2), "Mouth")
	_build_face(hc, skin)
	_hat_root = _node(hc, Vector3.ZERO, "Headwear")
	_build_headwear()
	# arms
	for si in range(2):
		var side := "r" if si == 0 else "l"
		var s := -1.0 if si == 0 else 1.0
		var sh := _node(torso, Vector3(s * 0.215 * build, 0.31, 0), "Arm_" + side)
		_J["arm_" + side] = sh
		_add(sh, _capm(0.05, Anim.UPPER + 0.06), m_baju, Vector3(0, -Anim.UPPER * 0.49, 0))
		var el := _node(sh, Vector3(0, -Anim.UPPER, 0), "Fore_" + side)
		_J["fore_" + side] = el
		_cloth_fore[si] = _add(el, _capm(0.046, Anim.FORE + 0.05), m_baju, Vector3(0, -Anim.FORE * 0.44, 0))
		_add(el, _capm(0.04, Anim.FORE + 0.03), m_skin, Vector3(0, -Anim.FORE * 0.47, 0))
		var wr := _node(el, Vector3(0, -Anim.FORE, 0), "Hand_" + side)
		_J["hand_" + side] = wr
		_add(wr, _sph(0.045, 12), m_skin, Vector3(0, -0.05, 0), Vector3.ZERO, Vector3(1.0, 1.2, 0.72))
		_add(wr, _sph(0.02, 8), m_skin, Vector3(-s * 0.04, -0.035, 0.022), Vector3(0, 0, -s * 20.0), Vector3(0.9, 1.6, 0.9))
		_pts["hand_" + side] = _node(wr, Vector3(0, -0.06, 0), "Grip_" + side)
	# legs
	for si in range(2):
		var side := "r" if si == 0 else "l"
		var s := -1.0 if si == 0 else 1.0
		var hip := _node(_body, Vector3(s * Anim.HIPX, 0, 0), "Leg_" + side)
		_J["leg_" + side] = hip
		_add(hip, _capm(0.065, 0.28), m_pants, Vector3(0, -0.1, 0))
		var kn := _node(hip, Vector3(0, -Anim.THIGH, 0), "Shin_" + side)
		_J["shin_" + side] = kn
		_cloth_shin[si] = _add(kn, _capm(0.056, 0.38), m_pants, Vector3(0, -0.15, 0))
		_add(kn, _capm(0.05, 0.36), m_skin, Vector3(0, -0.15, 0))
		var an := _node(kn, Vector3(0, -Anim.SHIN, 0), "Foot_" + side)
		_J["foot_" + side] = an
		_add(an, _sph(0.05, 12), m_shoe, Vector3(0, -0.02, 0.04), Vector3.ZERO, Vector3(1.0, 0.8, 1.9))
		_pts["foot_" + side] = _node(an, Vector3(0, -0.06, 0.04), "Sole_" + side)
	# held-prop node (broom / book / box): follows the hands, see avatar_anim.gd
	_prop = _node(self, Vector3(0, 0.9, 0.3), "Prop")
	_prop.visible = false
	_prop_mesh = null
	_prop_kind = ""
	_pts["prop"] = _prop
	_pts["broom"] = _prop
	for j in Anim.JOINTS:
		_cur[j] = Vector3.ZERO
	_cur["y"] = 0.0
	_apply_gulung()
	_set_face(EMOTES["neutral"], true)
	_snap = true
	_blink_at = randf_range(1.5, 4.5)
	_t = randf() * 6.0
	set_process(true)


func _build_face(hc: Node3D, skin: Color) -> void:
	var rnd := float(_L.get("face_round", 1.0))
	var hair_col := _col(_L.get("hair_color"), Color("#1B1B1F"))
	var dark := _mat(Color("#1B1B1F"), 0.5)
	var white := _mat(Color("#FAFAFA"), 0.4)
	_add(hc, _sph(0.2, 24), _mat(skin, 0.75), Vector3.ZERO, Vector3.ZERO, Vector3(rnd, 1.0, 1.0))
	var m_skin := _mat(skin, 0.75)
	_add(hc, _sph(0.035, 8), m_skin, Vector3(-0.195 * rnd, -0.015, 0), Vector3.ZERO, Vector3(0.55, 1.0, 0.8))
	_add(hc, _sph(0.035, 8), m_skin, Vector3(0.195 * rnd, -0.015, 0), Vector3.ZERO, Vector3(0.55, 1.0, 0.8))
	for s in [-1.0, 1.0]:
		var e := _node(hc, Vector3(s * 0.075, -0.004, 0.178), "Eye")
		_add(e, _sph(0.05, 14), white, Vector3.ZERO, Vector3.ZERO, Vector3(1, 1.12, 0.45))
		_add(e, _sph(0.031, 12), dark, Vector3(0, -0.004, 0.017), Vector3.ZERO, Vector3(1, 1.1, 0.45))
		_add(e, _sph(0.009, 6), white, Vector3(0.011, 0.013, 0.03), Vector3.ZERO, Vector3(1, 1, 0.6))
		_eyes.append(e)
		var br := _add(hc, _box(0.05, 0.011, 0.012), _mat(hair_col if str(_L["hair"]) != "none" else Color("#2A2420"), 0.8),
			Vector3(s * 0.078, 0.066, 0.186), Vector3(-6.0 * s * 0.0, 0, 0))
		_brows.append(br)
		if bool(_L.get("blush", _L["gender"] == "P" or _L["age"] == "kanak")):
			var bl := skin.lerp(Color("#E8707A"), 0.4)
			_add(hc, _sph(0.03, 8), _mat(bl, 0.9), Vector3(s * 0.12 * rnd, -0.05, 0.148), Vector3(0, s * 40.0, 0), Vector3(1, 0.6, 0.3))
	_add(hc, _sph(0.022, 8), _mat(skin.darkened(0.08), 0.75), Vector3(0, -0.035, 0.196), Vector3.ZERO, Vector3(1, 0.9, 0.9))
	var beard: String = str(_L.get("beard", "none"))
	if beard != "none":
		var bc := _col(_L.get("beard_color"), hair_col)
		if beard == "stubble":
			bc = skin.lerp(Color("#33302E"), 0.45)
		var big := 1.18 if beard == "full" else 1.0
		_add(hc, _sph(0.15, 14), _mat(bc, 0.95), Vector3(0, -0.125, 0.018), Vector3(0, 0, 0), Vector3(1.0 * big, 0.6 * big, 1.0))
	_mouth = _node(hc, Vector3(0, -0.04, 0.186), "MouthShape")
	_add(_mouth, _arc(0.06, 238.0, 302.0, 0.009), _mat(Color("#5A2A2A"), 0.6, true), Vector3.ZERO)
	_mouth_open = _add(hc, _sph(0.03, 10), _mat(Color("#6A2B33"), 0.6), Vector3(0, -0.092, 0.178), Vector3.ZERO, Vector3(1, 0.1, 0.4))
	if _L.get("moustache") != null:
		_add(hc, _capm(0.012, 0.075), _mat(_col(_L["moustache"], hair_col), 0.95), Vector3(0, -0.062, 0.192), Vector3(0, 0, 90))
	if bool(_L.get("glasses", false)):
		var gm := _mat(Color("#2E2A2A"), 0.4)
		for s in [-1.0, 1.0]:
			_add(hc, _torus(0.034, 0.05), gm, Vector3(s * 0.075, -0.004, 0.198), Vector3(90, 0, 0), Vector3(1, 1, 1.0))
			_add(hc, _box(0.006, 0.006, 0.17), gm, Vector3(s * 0.185 * rnd, 0.0, 0.105))
		_add(hc, _box(0.034, 0.008, 0.008), gm, Vector3(0, 0.012, 0.2))
	var hair: String = str(_L["hair"])
	if hair != "none":
		var hm := _mat(hair_col, 0.95, true)
		_add(hc, _dome(0.213, 96.0 if str(_L["headwear"]) == "none" else 88.0), hm, Vector3.ZERO, Vector3(-35, 0, 0), Vector3(rnd, 1, 1))
		if hair == "messy":
			_add(hc, _sph(0.055, 8), hm, Vector3(0.05, 0.205, 0.07), Vector3(0, 0, 0), Vector3(1, 0.8, 1))
			_add(hc, _sph(0.05, 8), hm, Vector3(-0.07, 0.2, 0.02), Vector3(0, 0, 0), Vector3(1, 0.8, 1))
			_add(hc, _sph(0.045, 8), hm, Vector3(0.0, 0.215, -0.05), Vector3(0, 0, 0), Vector3(1, 0.8, 1))


func _build_headwear() -> void:
	for c in _hat_root.get_children():
		_hat_root.remove_child(c)
		c.queue_free()
	var kind := str(_L.get("headwear", "none"))
	var col := _col(_L.get("headwear_color"), Color("#16202F"))
	var m := _mat(col, 0.85)
	var m2 := _mat(col, 0.9, true)
	match kind:
		"songkok":
			_add(_hat_root, _cyl(0.148, 0.165, 0.12, 20), m, Vector3(0, 0.168, -0.004), Vector3(-5, 0, 0))
		"kopiah":
			_add(_hat_root, _dome(0.222, 60.0), m2, Vector3(0, 0.0, 0), Vector3(-8, 0, 0))
		"serban":
			_add(_hat_root, _dome(0.226, 70.0), m2, Vector3(0, 0.005, 0), Vector3(-6, 0, 0))
			_add(_hat_root, _torus(0.172, 0.236), m, Vector3(0, 0.1, -0.005), Vector3(-6, 0, 0))
			_add(_hat_root, _torus(0.13, 0.2), m, Vector3(0, 0.17, -0.01), Vector3(-4, 0, 7))
			_add(_hat_root, _sph(0.06, 10), m, Vector3(0.0, 0.222, -0.02), Vector3.ZERO, Vector3(1.0, 0.7, 1.0))
		"tudung":
			_add(_hat_root, _dome(0.224, 96.0), m2, Vector3.ZERO, Vector3(-35, 0, 0))
			_add(_hat_root, _cyl(0.17, 0.2, 0.22, 20), m, Vector3(0, -0.2, -0.04), Vector3.ZERO, Vector3(1, 1, 0.92))
			# drape over the shoulders and chest (child of the torso so it leans with it)
			var tor: Node3D = _J["torso"]
			var old := tor.get_node_or_null("Drape")
			if old:
				tor.remove_child(old)
				old.queue_free()
			var dr := Node3D.new()
			dr.name = "Drape"
			tor.add_child(dr)
			match str(_L.get("tudung_len", "")):   # Kedai Baju: a short tudung stops at the neck, a labuh one covers the chest
				"pendek":
					_add(dr, _sph(0.235, 20), m, Vector3(0, 0.33, -0.012), Vector3.ZERO, Vector3(0.78, 0.42, 0.74))
				"labuh":
					_add(dr, _sph(0.235, 20), m, Vector3(0, 0.215, -0.01), Vector3.ZERO, Vector3(1.04, 0.95, 0.86))
				_:
					_add(dr, _sph(0.235, 20), m, Vector3(0, 0.255, -0.012), Vector3.ZERO, Vector3(1.0, 0.78, 0.84))
	if kind != "tudung":
		var tor2: Node3D = _J["torso"]
		var old2 := tor2.get_node_or_null("Drape")
		if old2:
			tor2.remove_child(old2)
			old2.queue_free()


func _apply_gulung() -> void:
	if _cloth_fore.size() < 2 or _cloth_fore[0] == null:
		return
	for i in range(2):
		var f: MeshInstance3D = _cloth_fore[i]
		var k := 0.3 if lengan_gulung else 1.0
		f.scale = Vector3(1, k, 1)
		var fh := Anim.FORE + 0.05
		f.position = Vector3(0, -Anim.FORE * 0.44 + fh * 0.5 * (1.0 - k), 0)
		var sh: MeshInstance3D = _cloth_shin[i]
		var kk := 0.55 if kaki_gulung else 1.0
		sh.scale = Vector3(1, kk, 1)
		sh.position = Vector3(0, 0.04 - 0.19 * kk, 0)
		sh.visible = str(_L.get("pants", "")) != "pendek"     # Kedai Baju: shorts show the shins
		f.visible = str(_L.get("sleeve", "")) != "pendek"     # short sleeves show the forearms
		if str(_L.get("fit_bawah", "")) == "ketat":
			sh.scale.x = 0.9
			sh.scale.z = 0.9
	if _skirt:
		var k2 := 0.5 if kaki_gulung else 1.0   # kain / jubah hem lifted to the knee
		var top: float = _skirt_dims.x
		var h: float = _skirt_dims.y * k2
		_skirt.scale = Vector3(1, k2, 0.9)
		_skirt.position = Vector3(0, top - h / 2.0 - Anim.HIPY, 0)


# ---------------------------------------------------------------- animation

func play(a: String, blend: float = 0.2) -> void:
	var n := a if a in ANIMS else "idle"
	if n != anim:
		_prev_anim = anim
	anim = n
	_rate = 3.0 / maxf(blend, 0.02)


## Plays one ~1.2 s repetition (a wuduk "rep" or a gesture), then returns to the previous animation. Awaitable.
func play_once(a: String) -> void:
	_once_token += 1
	var my := _once_token
	var back := anim if not (anim == a) else _prev_anim
	play(a)
	await get_tree().create_timer(1.2).timeout
	if my == _once_token and is_inside_tree():
		play(back)


func set_emote(emote: String = "") -> void:
	_emote = emote if EMOTES.has(emote) else "neutral"


func _set_face(f: Array, snap: bool) -> void:
	_face = f.duplicate()
	if snap:
		_apply_face()


func _apply_face() -> void:
	for i in range(_brows.size()):
		var b: Node3D = _brows[i]
		var s := -1.0 if i == 0 else 1.0
		b.position.y = 0.066 + _face[0]
		b.rotation_degrees.z = s * _face[1]
	if _mouth:
		_mouth.scale = Vector3(_face[2], _face[3], 1.0)
	if _mouth_open:
		var o: float = clampf(_face[4] + _mouth_amt, 0.0, 1.0)
		_mouth_open.visible = o > 0.05
		_mouth_open.scale = Vector3(1.0, 0.1 + o * 0.75, 0.4)
	var lid := clampf(maxf(_blink, _eyes_shut), 0.0, 1.0)
	for e in _eyes:
		(e as Node3D).scale.y = maxf(0.08, 1.0 - lid * 0.92)


func _process(dt: float) -> void:
	_t += dt
	var tgt := Anim.pose(anim, _t)
	var k := 1.0 if _snap else 1.0 - exp(-dt * _rate)
	_snap = false
	# arms: two-bone IK in torso space when the pose gives a wrist target
	var torso: Node3D = _J["torso"]
	var body_pos := Vector3(0, Anim.HIPY + float(tgt["y"]), float(tgt["z"]))
	var tr: Vector3 = (tgt["torso"] as Vector3) * (PI / 180.0)
	var tinv := Transform3D(Basis.from_euler(tr), Vector3.ZERO).affine_inverse()
	for side in ["r", "l"]:
		if tgt.has("ik_" + side):
			var s := -1.0 if side == "r" else 1.0
			var sh := Vector3(s * 0.215 * float(_L.get("build", 1.0)), 0.31, 0)
			var w: Vector3 = tinv * ((tgt["ik_" + side] as Vector3) * 1.0 - body_pos)
			var pole: Vector3 = tinv.basis * (tgt["pole_" + side] as Vector3)
			var sol := Anim.solve(sh, w, pole)
			var up: Vector3 = sol["up"]
			var fo: Vector3 = sol["fore"]
			tgt["arm_" + side] = Vector3(rad_to_deg(up.x), 0.0, rad_to_deg(up.z))
			tgt["fore_" + side] = Vector3(rad_to_deg(fo.x), 0.0, rad_to_deg(fo.z))
	if _stoop != 0.0:
		var tt: Vector3 = tgt["torso"]
		tt.x += _stoop
		tgt["torso"] = tt
		var hh: Vector3 = tgt["head"]
		hh.x -= _stoop * 0.7
		tgt["head"] = hh
	if _skirted and (anim == "walk" or anim == "run"):
		for j in ["leg_r", "leg_l", "shin_r", "shin_l"]:
			tgt[j] = (tgt[j] as Vector3) * 0.75
	for j in Anim.JOINTS:
		var want: Vector3 = (tgt[j] as Vector3) * (PI / 180.0)
		var cur: Vector3 = (_cur[j] as Vector3).lerp(want, k)
		_cur[j] = cur
		(_J[j] as Node3D).rotation = cur
	_tunic.rotation.x = (_cur["torso"] as Vector3).x * 0.4
	_y = lerpf(_y, float(tgt["y"]), k)
	_z = lerpf(_z, float(tgt["z"]), k)
	_body.position = Vector3(0, Anim.HIPY + _y, _z)
	(_J["torso"] as Node3D).scale = Vector3(1.0, 1.0 + float(tgt["br"]) * 0.012, 1.0 + float(tgt["br"]) * 0.018)
	# face: blink, emote, shut eyes, talking mouth
	_blink_at -= dt
	if _blink_at <= 0.0:
		_blink = 1.0
		_blink_at = randf_range(2.0, 5.5)
	_blink = maxf(0.0, _blink - dt * 8.0)
	_eyes_shut = lerpf(_eyes_shut, float(tgt["eyes"]), k)
	_mouth_amt = lerpf(_mouth_amt, float(tgt["mouth"]), minf(1.0, dt * 20.0))
	var ef: Array = EMOTES[_emote]
	for i in range(5):
		_face[i] = lerpf(_face[i], ef[i], minf(1.0, dt * 10.0))
	_apply_face()
	_update_prop(tgt, k)


func _update_prop(tgt: Dictionary, k: float) -> void:
	var kind := str(tgt.get("prop", ""))
	if kind == "":
		if _prop.visible:
			_prop.visible = false
		return
	if not _prop.visible:
		_prop.visible = true
		_prop.position = tgt["prop_pos"]
		_prop.rotation_degrees = tgt["prop_rot"]
	_prop.position = _prop.position.lerp(tgt["prop_pos"], k)
	_prop.rotation_degrees = _prop.rotation_degrees.lerp(tgt["prop_rot"], k)
	if kind != _prop_kind:
		_prop_kind = kind
		if _prop_mesh:
			_prop_mesh.queue_free()
			_prop_mesh = null
		if auto_props:
			_prop_mesh = _make_prop(kind)


func _make_prop(kind: String) -> Node3D:
	var n := _node(_prop, Vector3.ZERO, "DefaultProp")
	match kind:
		"broom":
			_add(n, _cyl(0.014, 0.014, 1.1, 8), _mat(Color("#9A7448")), Vector3(0, -0.4, 0))
			_add(n, _cyl(0.05, 0.1, 0.26, 10), _mat(Color("#D2B25E")), Vector3(0, -0.98, 0))
		"book":
			_add(n, _box(0.25, 0.18, 0.03), _mat(Color("#186A72")))
			_add(n, _box(0.22, 0.16, 0.034), _mat(Color("#F4EFE4")))
		"paper":
			_add(n, _box(0.2, 0.01, 0.27), _mat(Color("#F4EFE4")))
		"box":
			_add(n, _box(0.32, 0.22, 0.24), _mat(Color("#B88A55")))
	return n
