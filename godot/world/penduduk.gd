extends Node
## PENDUDUK (G-013): the living kampung. Replaces ambient.gd. Port of the Roblox graphics pass phase 2.
##   - 6 villagers pacing the road sides, 3 kids running on the padang (+ a ball), 6 chickens pecking by house porches
##     (ONE MultiMesh = one draw call), a cat on the shop street.
##   - Every NPC made by World.npc() is registered with watch(): idle head-turn toward the player within 6 m, and a
##     wave or a nod when the player walks up. It never fights features: it only adds to the Head joint AFTER the avatar's
##     own _process (process_priority 100) and only waves when the NPC is "idle", then restores "idle" only if still "wave".
##   - Villagers go home at night (staggered 21:25-23:05, back 05:30-06:30). When the azan opens a prayer window up to 3
##     of them walk to the masjid door and vanish inside (they are never shown praying - RED LINE 1) and come out after.
## Performance: agents > far_r from the camera are hidden + process-disabled; mid-range agents step at 8-10 Hz; level
## 0/1/2 (off/low/full) via World.set_life_level(). Default 2, or 1 on touch devices.
## Points are Vector2(x, z). Only the Avatar API (play, anim) is used.

const Batch := preload("res://world/batch.gd")
const Util := preload("res://world/util.gd")

const MOSQUE_DOOR := Vector2(0, -63.2)  # just inside the arch line; the walker is hidden here

var level := 2
var _auto := true          # level not set by hand yet -> may drop to 1 on touch
var _w: Node3D
var _rng := RandomNumberGenerator.new()
var _agents: Array = []
var _react: Dictionary = {}   # instance id -> reactor dict
var _pad: Rect2
var _ball: MeshInstance3D
var _t := 0.0
var _tick := 0.0
var _wid := ""             # id of the open prayer window ("" = none)
var _chk: MultiMeshInstance3D
var _chickens: Array = []
var _chk_t := 0.0
var _cat: Dictionary = {}
var _spawn := Vector2.ZERO
var _cam_p := Vector3.ZERO
var _pl_p := Vector3.ZERO
var problems := 0          # route validation warnings from setup() (0 = clean)


func setup(world: Node3D) -> void:
	_w = world
	process_priority = 100
	_rng.seed = 1313
	_spawn = Map.POINTS["spawn"]
	_pad = Util.rect_of(Map.PLACES["padang"]).grow(-4.0)
	_build_villagers()
	_build_kids()
	_build_chickens()
	_build_cat()
	problems = validate()
	if _auto and Game.is_touch:
		level = 1
	_apply_level()


# ================================================================== public
func set_level(l: int) -> void:
	_auto = false
	level = clampi(l, 0, 2)
	_apply_level()


## Register an NPC (called by World.npc) for head-look + wave/nod.
func watch(a: Node3D) -> void:
	var head := a.find_child("Head", true, false)
	_react[a.get_instance_id()] = {"n": a, "head": head, "yaw": 0.0, "nod": 0.0, "act": false, "far": true, "cd": 0.0, "wave_t": 0.0}


# ================================================================== villagers
func _build_villagers() -> void:
	var looks := [
		{"gender": "L", "age": "dewasa", "skin": "#c98e5e", "baju": "#2f8f63", "seluar": "#24324a", "kopiah": "#f4f0e6"},
		{"gender": "P", "age": "dewasa", "skin": "#e0ac7e", "baju": "#8a4fd3", "kain": "#2c3e5a", "tudung": "#f4f0e6"},
		{"gender": "L", "age": "warga", "skin": "#a66a42", "baju": "#f4f0e6", "seluar": "#3a3a3a", "kopiah": "#f4f0e6"},
		{"gender": "P", "age": "dewasa", "skin": "#f1c9a0", "baju": "#d6455a", "kain": "#6b5a3a", "tudung": "#2c6bd6"},
		{"gender": "L", "age": "remaja", "skin": "#c98e5e", "baju": "#2c6bd6", "seluar": "#24324a", "kopiah": null},
		{"gender": "P", "age": "warga", "skin": "#8a5434", "baju": "#f2c200", "kain": "#3a3a3a", "tudung": "#f4f0e6"},
	]
	# route = ping-pong waypoints on the road verges (never through the spawn yard, the wuduk pavilion or any building).
	# mosque = optional walk to the masjid door (only routes that touch the main road / x=4.5 / x=46.5 qualify).
	# lv = lowest life level that shows this villager.
	var defs := [
		{"route": [Vector2(-28, 28.5), Vector2(140, 28.5)], "mosque": [Vector2(4.5, 28.5), Vector2(4.5, -58)], "lv": 1},
		{"route": [Vector2(-148, 28.5), Vector2(-50, 28.5)], "mosque": [], "lv": 2},
		{"route": [Vector2(4.5, 22), Vector2(4.5, -54)], "mosque": [Vector2(4.5, -58)], "lv": 1},
		{"route": [Vector2(-55.5, 28), Vector2(-55.5, 96)], "mosque": [], "lv": 2},
		{"route": [Vector2(46.5, 22), Vector2(46.5, -34)], "mosque": [Vector2(46.5, 28.5), Vector2(4.5, 28.5), Vector2(4.5, -58)], "lv": 2},
		{"route": [Vector2(-148, 103.5), Vector2(-30, 103.5)], "mosque": [], "lv": 1},
	]
	var homes: Array = []
	for k in ["kedai", "kedaiRuncit", "balai", "sekolah", "perpustakaan", "surau"]:
		homes.append(Map.PLACES[k]["door"])
	for r: Dictionary in Map.RUMAH:
		homes.append(r["door"])
	for i in defs.size():
		var d: Dictionary = defs[i]
		var route: Array = d["route"]
		var a: Node3D = Avatar.new_avatar(looks[i])
		a.name = "Warga%d" % i
		_w.add_child(a)
		var s: Vector2 = route[_rng.randi() % route.size()]
		a.position = Vector3(s.x, _w.ground_at(s.x, s.y), s.y)
		var home: Vector2 = homes[0]
		for h: Vector2 in homes:  # nearest door to the route start
			if h.distance_to(route[0]) < home.distance_to(route[0]):
				home = h
		var ag := {"n": a, "kind": "v", "lv": d["lv"], "route": route, "i": _rng.randi() % route.size(), "dir": 1, "speed": _rng.randf_range(1.1, 1.5),
			"wait": 0.0, "state": "route", "path": [], "after": "route", "home": home, "mosque": d["mosque"],
			"leave": 21.4 + i * 0.28, "wake": 5.5 + i * 0.17, "far": false, "shown": true, "acc": 0.0, "dist": 0.0, "go_at": -1.0, "out_at": -1.0}
		_agents.append(ag)
		watch(a)


# ================================================================== kids + ball
func _build_kids() -> void:
	var looks := [
		{"gender": "L", "age": "kanak", "skin": "#c98e5e", "baju": "#d6455a", "seluar": "#24324a"},
		{"gender": "P", "age": "kanak", "skin": "#f1c9a0", "baju": "#e85d8a", "kain": "#2c3e5a", "tudung": "#f4f0e6"},
		{"gender": "L", "age": "kanak", "skin": "#a66a42", "baju": "#f2c200", "seluar": "#24324a"},
	]
	for i in looks.size():
		var k: Node3D = Avatar.new_avatar(looks[i])
		k.name = "Kanak%d" % i
		_w.add_child(k)
		var p := _rand_pad()
		k.position = Vector3(p.x, _w.ground_at(p.x, p.y), p.y)
		_agents.append({"n": k, "kind": "k", "lv": 1 if i < 2 else 2, "to": _rand_pad(), "i": i, "speed": 3.2 + i * 0.25, "wait": _rng.randf() * 2.0,
			"state": "route", "path": [], "after": "route", "home": Vector2(_pad.get_center().x + i * 3.0 - 3.0, _pad.position.y - 3.5),
			"leave": 19.9, "wake": 6.6, "far": false, "shown": true, "acc": 0.0, "dist": 0.0, "go_at": -1.0, "out_at": -1.0, "mosque": []})
		watch(k)
	_ball = MeshInstance3D.new()
	var sm := SphereMesh.new()
	sm.radius = 0.2
	sm.height = 0.4
	sm.radial_segments = 10
	sm.rings = 6
	_ball.mesh = sm
	var m := StandardMaterial3D.new()
	m.albedo_color = Color("f6f1e4")
	_ball.material_override = m
	_ball.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_w.add_child(_ball)
	_ball.position = Vector3(_pad.get_center().x, 0.2, _pad.get_center().y)


func _rand_pad() -> Vector2:
	return Vector2(_rng.randf_range(_pad.position.x, _pad.end.x), _rng.randf_range(_pad.position.y, _pad.end.y))


# ================================================================== chickens (one MultiMesh) + cat
func _hen_mesh() -> ArrayMesh:
	var b := Batch.new()
	var w := Color(1, 1, 1)
	b.sphere(Vector3(0, 0.22, 0), 0.12, 0.11, 0.17, w, 3, 7)                    # body
	b.sphere(Vector3(0, 0.34, 0.15), 0.055, 0.06, 0.055, w.darkened(0.04), 3, 6)  # head
	b.bb(0, 0.34, 0.2, 0.025, 0.02, 0.05, Color("#e8a030"))                       # beak (tinted by instance colour)
	b.bb(0, 0.4, 0.15, 0.02, 0.045, 0.06, Color("#d93a2a"))                       # comb
	b.bb(0, 0.25, -0.2, 0.03, 0.15, 0.09, w.darkened(0.12))                       # tail
	b.bb(-0.04, 0.0, 0.0, 0.015, 0.12, 0.015, Color("#e8b030"))                   # legs
	b.bb(0.04, 0.0, 0.0, 0.015, 0.12, 0.015, Color("#e8b030"))
	return b.mesh()


func _build_chickens() -> void:
	var spots: Array = []
	for i in [1, 3, 3, 5, 7]:
		var dr: Vector2 = Map.RUMAH[i]["door"]
		spots.append(Vector2(dr.x + (1.7 if spots.size() % 2 == 0 else -1.7), dr.y - 1.5))
	spots.append(Map.PLACES["rumahSaya"]["door"] + Vector2(2.6, -1.4))
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.mesh = _hen_mesh()
	mm.instance_count = spots.size()
	var tints := [Color("#fff6e8"), Color("#d9b88a"), Color("#f2e2c4"), Color("#b98c5a"), Color("#ffffff"), Color("#cfa070")]
	for i in spots.size():
		var s: Vector2 = spots[i]
		_chickens.append({"home": s, "p": s, "yaw": _rng.randf() * TAU, "to": s, "state": "peck", "t": _rng.randf() * 2.0, "ph": _rng.randf() * 6.0})
		mm.set_instance_color(i, tints[i % tints.size()])
	_chk = MultiMeshInstance3D.new()
	_chk.name = "Ayam"
	_chk.multimesh = mm
	_chk.material_override = Batch.solid_mat()
	_chk.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_chk.custom_aabb = AABB(Vector3(-170, -1, -170), Vector3(340, 3, 340))
	_w.add_child(_chk)
	_poke_chickens(0.0)


func _build_cat() -> void:
	var b := Batch.new()
	var c := Color("#c98a45")
	b.bb(0, 0.1, 0, 0.14, 0.14, 0.34, c)                                  # body
	b.sphere(Vector3(0, 0.25, 0.2), 0.075, 0.07, 0.07, c, 3, 7)           # head
	b.bb(-0.05, 0.3, 0.2, 0.03, 0.045, 0.02, c.darkened(0.2))             # ears
	b.bb(0.05, 0.3, 0.2, 0.03, 0.045, 0.02, c.darkened(0.2))
	for x in [-0.045, 0.045]:
		for z in [-0.11, 0.11]:
			b.bb(x, 0.0, z, 0.04, 0.11, 0.04, c.darkened(0.12))           # legs
	var tb := Batch.new()
	tb.bb(0, 0.0, -0.09, 0.035, 0.035, 0.2, c.darkened(0.1))               # tail (own node so it can swish)
	var root := Node3D.new()
	root.name = "Kucing"
	var mi := MeshInstance3D.new()
	mi.mesh = b.mesh()
	mi.material_override = Batch.solid_mat()
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	root.add_child(mi)
	var tail := Node3D.new()
	tail.position = Vector3(0, 0.2, -0.17)
	var tm := MeshInstance3D.new()
	tm.mesh = tb.mesh()
	tm.material_override = Batch.solid_mat()
	tm.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	tail.add_child(tm)
	root.add_child(tail)
	var door: Vector2 = Map.PLACES["kedaiRuncit"]["door"]
	var home := door + Vector2(3.0, 1.8)
	_w.add_child(root)
	root.position = Vector3(home.x, _w.ground_at(home.x, home.y), home.y)
	_cat = {"n": root, "tail": tail, "home": home, "to": home, "state": "sit", "t": 3.0}


# ================================================================== validation (also used in setup)
## Count route waypoints/segments that touch the spawn yard, any building footprint or the wuduk/masjid zone.
func validate() -> int:
	var bad := 0
	var rects: Array = []
	for b: Dictionary in _w.buildings:
		rects.append((b["rect"] as Rect2).grow(0.8))
	for ag: Dictionary in _agents:
		if ag["kind"] != "v":
			continue
		var r: Array = ag["route"]
		for i in r.size() - 1:
			var a: Vector2 = r[i]
			var c: Vector2 = r[i + 1]
			var n := int(a.distance_to(c))
			for s in n + 1:
				var p := a.lerp(c, float(s) / maxf(1.0, n))
				var hit := p.distance_to(_spawn) < 7.0
				for rc: Rect2 in rects:
					if rc.has_point(p):
						hit = true
				if hit:
					push_warning("penduduk: %s route point %s is blocked" % [(ag["n"] as Node).name, p])
					bad += 1
					break
	return bad


# ================================================================== level
func _apply_level() -> void:
	for d: Dictionary in _agents:
		d["shown"] = not (d["state"] in ["home", "inside"]) and level >= d["lv"] and not d["far"] and level > 0
		_vis(d, d["shown"])
	_ball.visible = level > 0
	_chk.visible = level > 0
	(_cat["n"] as Node3D).visible = level > 0
	(_chk.multimesh as MultiMesh).visible_instance_count = 0 if level == 0 else (3 if level == 1 else _chickens.size())


func _vis(d: Dictionary, on: bool) -> void:
	var a: Node3D = d["n"]
	if a.visible != on:
		a.visible = on
		a.process_mode = Node.PROCESS_MODE_INHERIT if on else Node.PROCESS_MODE_DISABLED


func _anim(d: Dictionary, nm: String) -> void:
	var a: Node3D = d["n"]
	if str(a.get("anim")) != nm:
		a.call("play", nm)


# ================================================================== per frame
func _process(dt: float) -> void:
	if _w == null or level == 0:
		return
	_t += dt
	_tick -= dt
	if _tick <= 0.0:
		_tick = 0.25
		_slow()
	for d: Dictionary in _agents:
		if not d["shown"] or d["state"] in ["home", "inside"]:
			continue
		d["acc"] += dt
		var gap := 0.0 if d["dist"] < 16.0 else (0.1 if level == 2 else 0.18)
		if d["acc"] >= gap:
			var step: float = d["acc"]
			d["acc"] = 0.0
			if d["kind"] == "k":
				_step_kid(d, step)
			else:
				_step_villager(d, step)
	if _ball.visible:
		_update_ball(dt)
	_chk_t -= dt
	if _chk_t <= 0.0 and _chk.visible and _near_any(_chickens_pos(), 60.0):
		_chk_t = 0.05
		_update_chickens(0.05)
	if (_cat["n"] as Node3D).visible and _cam_p.distance_squared_to((_cat["n"] as Node3D).position) < 3600.0:
		_update_cat(dt)
	_apply_reactions(dt)


func _slow() -> void:
	var cam := get_viewport().get_camera_3d()
	_cam_p = cam.global_position if cam else Vector3.ZERO
	_pl_p = (Game.player as Node3D).global_position if is_instance_valid(Game.player) else _cam_p
	if _auto and Game.is_touch and level == 2:
		level = 1
		_apply_level()
	var h: float = Clock.hour
	var far_r := 40.0 if level == 2 else 28.0
	# azan window edges
	var ow: Dictionary = Clock.open_window()
	var wid: String = str(ow["waktu"]["id"]) if not ow.is_empty() else ""
	if wid != _wid:
		var opened := wid != "" and _wid == ""
		_wid = wid
		if opened:
			_azan_open()
		elif wid == "":
			var n := 0
			for d: Dictionary in _agents:
				if d["state"] == "inside":
					d["out_at"] = _t + 1.0 + n * 3.0
					n += 1
	for d: Dictionary in _agents:
		if level < d["lv"]:
			_vis(d, false)
			d["shown"] = false
			continue
		var a: Node3D = d["n"]
		var dd := Vector2(a.position.x - _cam_p.x, a.position.z - _cam_p.z).length()
		d["dist"] = dd
		d["far"] = dd > (far_r - 4.0 if d["far"] else far_r)
		var asleep: bool = h >= d["leave"] or h < d["wake"]
		var st: String = d["state"]
		if asleep and st != "home" and not (st == "path" and d["after"] == "home"):
			_send_home(d)
		elif not asleep and st == "home":
			_emerge(d, false)
		elif st == "inside" and d["out_at"] > 0.0 and _t >= d["out_at"]:
			_emerge(d, true)
		elif d["go_at"] > 0.0 and _t >= d["go_at"] and st == "route":
			d["go_at"] = -1.0
			_go_mosque(d)
		st = d["state"]
		d["shown"] = not (st in ["home", "inside"]) and not d["far"]
		_vis(d, d["shown"])
	_react_tick()


func _azan_open() -> void:
	var n := 0
	for d: Dictionary in _agents:
		if n >= 3:
			break
		if d["kind"] == "v" and d["state"] == "route" and not (d["mosque"] as Array).is_empty() and d["lv"] <= level:
			d["go_at"] = _t + 0.5 + n * 5.0
			n += 1


func _go_mosque(d: Dictionary) -> void:
	var p: Array = (d["mosque"] as Array).duplicate()
	p.append(MOSQUE_DOOR)
	if d["far"]:  # nobody is looking: skip the walk
		d["state"] = "inside"
		d["out_at"] = -1.0
		return
	d["state"] = "path"
	d["path"] = p
	d["after"] = "inside"


func _send_home(d: Dictionary) -> void:
	if d["far"] or d["kind"] == "k" and d["dist"] > 60.0:
		d["state"] = "home"
		return
	var p: Array = []
	if d["kind"] == "v":
		p.append((d["route"] as Array)[d["i"]])
	p.append(d["home"])
	d["state"] = "path"
	d["path"] = p
	d["after"] = "home"


func _emerge(d: Dictionary, from_mosque: bool) -> void:
	var a: Node3D = d["n"]
	d["out_at"] = -1.0
	var route: Array = d["route"] if d["kind"] == "v" else []
	if d["kind"] == "k":
		var hm: Vector2 = d["home"]
		a.position = Vector3(hm.x, _w.ground_at(hm.x, hm.y), hm.y)
		d["state"] = "route"
		d["wait"] = 0.5
		return
	if d["far"]:
		var r: Vector2 = route[d["i"]]
		a.position = Vector3(r.x, _w.ground_at(r.x, r.y), r.y)
		d["state"] = "route"
		return
	var from: Vector2 = MOSQUE_DOOR if from_mosque else d["home"]
	a.position = Vector3(from.x, _w.ground_at(from.x, from.y), from.y)
	var back: Array = []
	if from_mosque:
		back = (d["mosque"] as Array).duplicate()
		back.reverse()
	back.append(route[d["i"]])
	d["path"] = back
	d["after"] = "route"
	d["state"] = "path"


func _arrive(d: Dictionary) -> void:
	match d["after"]:
		"home":
			d["state"] = "home"
			_vis(d, false)
			d["shown"] = false
		"inside":
			d["state"] = "inside"
			d["out_at"] = -1.0  # set when the window closes (or at once if it is already closed)
			if _wid == "":
				d["out_at"] = _t + 2.0
			_vis(d, false)
			d["shown"] = false
		_:
			d["state"] = "route"


# ================================================================== movement
func _walk_to(d: Dictionary, to: Vector2, dt: float, speed: float, anim: String) -> bool:
	var a: Node3D = d["n"]
	var cur := Vector2(a.position.x, a.position.z)
	var dv := to - cur
	var l := dv.length()
	if l < 0.25:
		return true
	var nxt := cur + dv / l * minf(l, speed * dt)
	a.position = Vector3(nxt.x, _w.ground_at(nxt.x, nxt.y), nxt.y)
	a.rotation.y = lerp_angle(a.rotation.y, atan2(dv.x, dv.y), minf(1.0, dt * 6.0))
	_anim(d, anim)
	return false


func _step_villager(d: Dictionary, dt: float) -> void:
	if d["state"] == "path":
		var p: Array = d["path"]
		if p.is_empty():
			_arrive(d)
		elif _walk_to(d, p[0], dt, d["speed"], "walk"):
			p.pop_front()
			if p.is_empty():
				_arrive(d)
		return
	if d["wait"] > 0.0:
		d["wait"] -= dt
		_anim(d, "idle")
		return
	var route: Array = d["route"]
	if _walk_to(d, route[d["i"]], dt, d["speed"], "walk"):
		var n: int = d["i"] + d["dir"]
		if n < 0 or n >= route.size():
			d["dir"] = -d["dir"]
			n = d["i"] + d["dir"]
		d["i"] = n
		if _rng.randf() < 0.4:
			d["wait"] = _rng.randf_range(2.0, 6.0)


func _step_kid(d: Dictionary, dt: float) -> void:
	if d["state"] == "path":
		var p: Array = d["path"]
		if p.is_empty() or _walk_to(d, p[0], dt, 2.0, "walk"):
			if not p.is_empty():
				p.pop_front()
			if p.is_empty():
				_arrive(d)
		return
	if d["wait"] > 0.0:
		d["wait"] -= dt
		_anim(d, "wave" if d["i"] % 2 == 0 and d["wait"] > 0.6 else "idle")
		return
	if _walk_to(d, d["to"], dt, d["speed"], "run"):
		d["wait"] = _rng.randf_range(0.8, 2.5)
		d["to"] = _rand_pad()


func _update_ball(dt: float) -> void:
	var tgt := Vector2(_ball.position.x, _ball.position.z)
	for d: Dictionary in _agents:
		if d["kind"] == "k" and d["i"] == 0 and d["shown"] and d["state"] == "route":
			var a: Node3D = d["n"]
			var f := Vector2(sin(a.rotation.y), cos(a.rotation.y))
			tgt = Vector2(a.position.x, a.position.z) + f * 0.9
	var bp := Vector2(_ball.position.x, _ball.position.z).lerp(tgt, minf(1.0, dt * 6.0))
	_ball.position = Vector3(bp.x, _w.ground_at(bp.x, bp.y) + 0.2 + absf(sin(_t * 8.0)) * 0.12, bp.y)


# ================================================================== chickens
func _chickens_pos() -> Array:
	return _chickens


func _near_any(list: Array, r: float) -> bool:
	for c: Dictionary in list:
		var p: Vector2 = c["p"]
		if Vector2(p.x - _cam_p.x, p.y - _cam_p.z).length_squared() < r * r:
			return true
	return false


func _update_chickens(dt: float) -> void:
	_poke_chickens(dt)


func _poke_chickens(dt: float) -> void:
	var mm: MultiMesh = _chk.multimesh
	for i in _chickens.size():
		var c: Dictionary = _chickens[i]
		c["t"] -= dt
		var pitch := 0.0
		var bob := 0.0
		if c["state"] == "peck":
			# quick head-dips: pitch swings 0..38 degrees
			pitch = maxf(0.0, sin(_t * 7.0 + c["ph"])) * 0.66
			if c["t"] <= 0.0:
				c["state"] = "walk"
				var hm: Vector2 = c["home"]
				c["to"] = hm + Vector2(_rng.randf_range(-1.3, 1.3), _rng.randf_range(-0.9, 0.9))
		else:
			var p: Vector2 = c["p"]
			var dv: Vector2 = (c["to"] as Vector2) - p
			if dv.length() < 0.06:
				c["state"] = "peck"
				c["t"] = _rng.randf_range(2.0, 5.0)
			else:
				p += dv.normalized() * minf(dv.length(), 0.5 * dt)
				c["p"] = p
				c["yaw"] = lerp_angle(c["yaw"], atan2(dv.x, dv.y), minf(1.0, dt * 8.0))
				bob = absf(sin(_t * 12.0 + c["ph"])) * 0.02
		var pp: Vector2 = c["p"]
		var basis := Basis(Vector3.UP, c["yaw"]) * Basis(Vector3.RIGHT, pitch)
		mm.set_instance_transform(i, Transform3D(basis, Vector3(pp.x, _w.ground_at(pp.x, pp.y) + bob - pitch * 0.05, pp.y)))


# ================================================================== cat
func _update_cat(dt: float) -> void:
	var n: Node3D = _cat["n"]
	var tail: Node3D = _cat["tail"]
	_cat["t"] -= dt
	var p := Vector2(n.position.x, n.position.z)
	var bob := 0.0
	if _cat["state"] == "sit":
		tail.rotation = Vector3(-0.5, sin(_t * 2.2) * 0.5, 0)  # tail up, slow swish
		n.scale = Vector3(1, 1.0 + sin(_t * 1.8) * 0.02, 1)
		if _cat["t"] <= 0.0:
			_cat["state"] = "walk"
			var hm: Vector2 = _cat["home"]
			_cat["to"] = hm + Vector2(_rng.randf_range(-3.5, 3.5), _rng.randf_range(-1.0, 1.2))
	else:
		var dv: Vector2 = (_cat["to"] as Vector2) - p
		tail.rotation = Vector3(-0.2, 0, 0)
		if dv.length() < 0.08:
			_cat["state"] = "sit"
			_cat["t"] = _rng.randf_range(5.0, 11.0)
		else:
			p += dv.normalized() * minf(dv.length(), 0.9 * dt)
			n.rotation.y = lerp_angle(n.rotation.y, atan2(dv.x, dv.y), minf(1.0, dt * 6.0))
			bob = absf(sin(_t * 10.0)) * 0.025
	n.position = Vector3(p.x, _w.ground_at(p.x, p.y) + bob, p.y)


# ================================================================== NPC reactions (head-look, wave, nod)
func _react_tick() -> void:
	for id in _react.keys():
		var r: Dictionary = _react[id]
		var a: Node3D = r["n"] if is_instance_valid(r["n"]) else null
		if a == null:
			_react.erase(id)
			continue
		if not a.visible or not a.is_inside_tree():
			r["act"] = false
			continue
		var d := Vector2(a.global_position.x - _pl_p.x, a.global_position.z - _pl_p.z).length()
		r["act"] = d < 6.0
		if d > 5.5:
			r["far"] = true
		elif d < 3.4 and r["far"]:
			r["far"] = false
			if _t >= r["cd"] and str(a.get("anim")) == "idle":
				r["cd"] = _t + 25.0
				if (id as int) % 2 == 0:
					a.call("play", "wave")
					r["wave_t"] = 1.6
				else:
					r["nod"] = 0.9


func _apply_reactions(dt: float) -> void:
	for r: Dictionary in _react.values():
		var a: Node3D = r["n"] if is_instance_valid(r["n"]) else null
		if not is_instance_valid(a):
			continue
		if r["wave_t"] > 0.0:
			r["wave_t"] -= dt
			if r["wave_t"] <= 0.0 and str(a.get("anim")) == "wave":
				a.call("play", "idle")  # only if nobody changed it meanwhile
		if typeof(r["head"]) == TYPE_OBJECT and not is_instance_valid(r["head"]):  # (a freed object == null) apply_look rebuilds the body (kedai baju customers): find the new head
			r["head"] = a.find_child("Head", true, false)
		var head: Node3D = r["head"]
		if head == null:
			continue
		var tgt := 0.0
		if r["act"]:
			var l: Vector3 = a.global_transform.orthonormalized().affine_inverse() * _pl_p
			var yaw := atan2(l.x, l.z)
			if absf(yaw) < 2.2:  # not when the player is behind
				tgt = clampf(yaw, -1.0, 1.0)
		r["yaw"] = lerpf(r["yaw"], tgt, 1.0 - exp(-dt * 5.0))
		var nod := 0.0
		if r["nod"] > 0.0:
			r["nod"] -= dt
			nod = sin((1.0 - maxf(r["nod"], 0.0) / 0.9) * TAU) * 0.28
		if absf(r["yaw"]) > 0.003 or nod != 0.0:
			head.rotation.y += r["yaw"]
			head.rotation.x += nod
