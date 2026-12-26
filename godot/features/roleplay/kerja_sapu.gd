extends RefCounted
## Job 1: Tukang Sapu. 40 dry leaves (3D pieces) are scattered over the masjid courtyard (AREA_HALF around
## Map.POINTS.sapuStesen). The child holds a broom (`sweep` anim). Hold Space, or tap "Sapu" once to auto-sweep while walking: every sweep
## (cooldown 0.35 s) pushes the leaves in front of the child along the facing direction; they glide 1.2 m and pile up
## into a heap. The bar fills with leaves piled / 40. Levels widen the broom arc a little and change the broom colour.
##
## Co-op (in a room): every sweep is broadcast as net event "sapu_leaf" {ids}; leaves swept by others disappear here too and
## count toward the GROUP total. Pay uses groupDone/40 but only when the player swept at least MIN_OWN leaves themself;
## nothing extra for being first (no competition). id = round * 40 + leaf. The server remembers the round's swept leaves
## ("net_sapu_all" on joining and every sync), so a late starter sees the same floor. Too few left = a new round of leaves.
## Leaf placement is cosmetic randomness only (seeded per round when online so all clients see the same layout).

const RP := preload("res://features/roleplay/rp_util.gd")
const MIN_OWN := 5
const LEAVES := 40                       # ids per round, same number in server/index.js
const JOIN_MIN := 10                     # fewer leaves left than this: start the next round instead of joining
const BROOM_COLOURS := ["#8A6A43", "#B8863B", "#C9A15C", "#E0A03C", "#2C8F5F"]

var k: Node                              # the kerja node
var S: Dictionary                        # roleplay_jobs.SAPU
var _root: Node3D
var _leaf_mats: Array[StandardMaterial3D] = []
var _leaves: Array = []                  # {node, i, state: 0 idle | 1 moving | 2 gone, t, from, to, own}
var _heaps: Array = []                   # {node, n}
var _broom: Node3D
var _total := 0
var _own := 0
var _others := 0
var _cd := 0.0
var _swing := 0.0
var _held_btn := false
var _auto := false                       # one tap on Sapu = keep sweeping while you walk over the leaves
var _btn: Button
var _round := 0
var _gone: Dictionary = {}               # room: leaf id -> true, the newest round only
var _shared := false                     # these leaves are the room's; false = started alone, so joining a room does not mix them up
var _running := false


func _init(kerja: Node) -> void:
	k = kerja


func setup() -> void:
	S = k.data["SAPU"]
	Bus.on("net_sapu_leaf", func(d: Dictionary): _net_gone(d["data"]["ids"]))
	Bus.on("net_sapu_all", func(d: Dictionary): _net_gone(d["ids"]))
	Bus.on("net_left", func(): _gone.clear())
	var at: Vector2 = Map.POINTS["sapuStesen"]
	# (the world already builds a "Tempat Sapu" signboard here; G-009 removed the duplicate sign_post)
	Game.interact.add({"id": "kerja-sapu", "at": at, "radius": 2.6, "label": "Mula Kerja · Tukang Sapu",
		"enabled": func(): return k.active.is_empty(),
		"on_use": func():
			await k.intro("sapu")
			start()})


func start() -> void:
	if k.busy():
		return
	var c: Vector2 = Map.POINTS["sapuStesen"]
	var half := Vector2(float(S["AREA_HALF"][0]), float(S["AREA_HALF"][1]))
	_root = Node3D.new()
	_root.name = "SapuProps"
	Game.world.add_child(_root)
	_leaf_mats.clear()
	for cc in S["COLOURS"]:
		var m := RP.mat(RP.col(cc))  # already two-sided
		_leaf_mats.append(m)
	var rng := RandomNumberGenerator.new()
	_shared = Game.net != null
	if _shared:
		_round = 0 if _gone.is_empty() else int(_gone.keys()[0]) / LEAVES
		if LEAVES - _gone.size() < JOIN_MIN:
			_round += 1
		rng.seed = hash("sapu%d" % _round)   # same layout for everyone in the room
	else:
		rng.randomize()
	_leaves.clear()
	_heaps.clear()
	var total := int(S["TOTAL_LEAVES"])
	var tries := 0
	while _leaves.size() < total and tries < 1000:
		tries += 1
		var p := c + Vector2(rng.randf_range(-half.x, half.x), rng.randf_range(-half.y, half.y))
		if p.distance_to(c) < 1.2 or _in_building(p):
			continue
		var mi := MeshInstance3D.new()
		var q := QuadMesh.new()
		q.size = Vector2(0.5, 0.36)
		mi.mesh = q
		mi.material_override = _leaf_mats[rng.randi() % _leaf_mats.size()]
		mi.rotation = Vector3(-PI / 2.0, 0.0, rng.randf_range(0.0, TAU))
		mi.position = Vector3(p.x, Game.world.ground_at(p.x, p.y) + 0.12, p.y)  # above the courtyard paving (0.07): lower leaves were hidden under it
		_root.add_child(mi)
		_leaves.append({"node": mi, "i": _leaves.size(), "state": 0, "t": 0.0, "from": mi.position, "to": mi.position, "own": false})
	_total = _leaves.size()
	_own = 0
	_others = 0
	_cd = 0.0
	_swing = 0.0
	_running = true
	_make_broom()
	Game.player.hold_anim("sweep")
	_auto = false
	_btn = UI.button("Sapu", "gold")
	_btn.custom_minimum_size = Vector2(150, 52)
	_btn.pressed.connect(func():
		_auto = not _auto
		_btn.text = "Henti Sapu" if _auto else "Sapu")
	k.begin("sapu", self, "Tukang Sapu", "Tekan Sapu sekali, kemudian jalan di atas daun")
	k.hud_add(_btn)
	k.hud_set(0.0, "Daun: 0/%d" % _total)
	if _shared:
		_take_gone()
	UI.toast("Sapu semua daun kering di halaman!", "info")


func _in_building(p: Vector2) -> bool:
	for key: String in Map.PLACES:
		var pl: Dictionary = Map.PLACES[key]
		var s: Vector2 = pl["size"] / 2.0 + Vector2(0.8, 0.8)
		var d: Vector2 = (p - pl["c"]).abs()
		if d.x < s.x and d.y < s.y:
			return true
	return false


func _make_broom() -> void:
	var lvl := int(RP.job_level(k.jobs()["sapu"], k.shifts("sapu"))["level"])
	_broom = Node3D.new()
	_broom.position = Vector3(0.34, 0.95, 0.35)
	_broom.rotation_degrees.x = 40.0
	var stick := MeshInstance3D.new()
	var cm := CylinderMesh.new()
	cm.top_radius = 0.025
	cm.bottom_radius = 0.025
	cm.height = 1.4
	stick.mesh = cm
	stick.material_override = RP.mat(Color("8A6A43"))
	stick.position.y = -0.1
	_broom.add_child(stick)
	var head := RP.box_mesh(_broom, Vector3(0.4 + 0.04 * lvl, 0.26, 0.12), Color(BROOM_COLOURS[clampi(lvl - 1, 0, 4)]), Vector3(0, -0.8, 0))
	head.name = "Head"
	Game.player.avatar.add_child(_broom)


func process(dt: float) -> void:
	if not _running:
		return
	_cd -= dt
	_swing = maxf(0.0, _swing - dt)
	if _broom:
		_broom.rotation_degrees.x = 40.0 + (sin((1.0 - _swing / 0.28) * PI) * 45.0 if _swing > 0.0 else 0.0)
	var held := _auto or _held_btn  # Space is jump now; the Sapu button toggles sweeping
	if held and _cd <= 0.0 and not UI.modal_open:
		_sweep()
	_animate(dt)
	if _own + _others >= _total and _total > 0:
		_complete()
	elif _total - _own - _others <= 3:
		_mark_last()


func _sweep() -> void:
	_cd = float(S["SWEEP_COOLDOWN"])
	_swing = 0.28
	var lvl := int(RP.job_level(k.jobs()["sapu"], k.shifts("sapu"))["level"])
	var rad := float(S["SWEEP_RADIUS"]) * (1.0 + 0.08 * (lvl - 1))
	var yaw: float = Game.player.avatar.rotation.y
	var f := Vector3(sin(yaw), 0.0, cos(yaw))
	var p: Vector3 = Game.player.global_position
	var hit := p + f * float(S["SWEEP_REACH"])
	var caught: Array = []
	for l: Dictionary in _leaves:
		if l["state"] != 0:
			continue
		var pos: Vector3 = (l["node"] as Node3D).position
		if Vector2(pos.x - hit.x, pos.z - hit.z).length() <= rad:
			l["state"] = 1
			_unmark(l)
			l["t"] = 0.0
			l["own"] = true
			l["from"] = pos
			l["to"] = pos + f * float(S["LEAF_MOVE"])
			caught.append(_round * LEAVES + l["i"])
	if not caught.is_empty():
		AudioBus.sfx("klik")
		if _shared and Game.net:
			Game.net.broadcast("sapu_leaf", {"ids": caught})
			_net_gone(caught)


func _animate(dt: float) -> void:
	var fade := float(S["LEAF_FADE"])
	for l: Dictionary in _leaves:
		if l["state"] != 1:
			continue
		l["t"] += dt / (fade + 0.25)
		var t := minf(1.0, l["t"])
		var n: Node3D = l["node"]
		n.position = (l["from"] as Vector3).lerp(l["to"], t) + Vector3(0, sin(t * PI) * 0.25, 0)
		n.rotation.z += dt * 6.0
		if t >= 1.0:
			l["state"] = 2
			var to: Vector3 = l["to"]
			n.queue_free()
			_add_to_heap(to)
			if l["own"]:
				_own += 1
			_update_hud()


## The last few leaves get a floating arrow so nobody hunts for a hidden one.
func _mark_last() -> void:
	for l: Dictionary in _leaves:
		if l["state"] == 0 and not l.has("mark"):
			# A small down-pointing cone, not a "▼" label: no game font has that glyph and the web build drew a box.
			var m := MeshInstance3D.new()
			var cone := CylinderMesh.new()
			cone.top_radius = 0.16
			cone.bottom_radius = 0.0
			cone.height = 0.28
			cone.radial_segments = 8
			cone.rings = 1
			m.mesh = cone
			var mat := preload("res://world/batch.gd").lit(Color("E0A03C"))
			mat.emission = Color("E0A03C") * 0.6  # values only, so it keeps the shared lit shader
			m.material_override = mat
			m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			m.position = (l["node"] as Node3D).position + Vector3(0, 1.2, 0)
			_root.add_child(m)
			l["mark"] = m


func _unmark(l: Dictionary) -> void:
	if l.has("mark"):
		(l["mark"] as Node).queue_free()
		l.erase("mark")


func _add_to_heap(at: Vector3) -> void:
	for h: Dictionary in _heaps:
		if (h["node"] as Node3D).position.distance_to(Vector3(at.x, h["node"].position.y, at.z)) < 1.0:
			h["n"] += 1
			_scale_heap(h)
			return
	var mi := MeshInstance3D.new()
	var sm := SphereMesh.new()
	sm.radius = 0.5
	sm.height = 0.5
	mi.mesh = sm
	mi.material_override = _leaf_mats[0]
	mi.position = Vector3(at.x, Game.world.ground_at(at.x, at.z), at.z)
	_root.add_child(mi)
	var h := {"node": mi, "n": 1}
	_heaps.append(h)
	_scale_heap(h)


func _scale_heap(h: Dictionary) -> void:
	var s := minf(1.6, 0.35 + 0.1 * int(h["n"]))
	(h["node"] as Node3D).scale = Vector3(s, s * 0.8, s)


func _update_hud() -> void:
	var piled := _own + _others
	k.hud_set(float(piled) / maxf(1.0, float(_total)), "Daun: %d/%d" % [piled, _total])


func _net_gone(ids: Array) -> void:
	for id in ids:
		var i := int(id)
		var cur := -1 if _gone.is_empty() else int(_gone.keys()[0]) / LEAVES
		if i / LEAVES > cur:
			_gone.clear()
		if i / LEAVES >= cur:
			_gone[i] = true
	if _running and _shared:
		_take_gone()


## Clear what the room has swept from our floor. When the room is already on a later round, ours is finished.
func _take_gone() -> void:
	var over := not _gone.is_empty() and int(_gone.keys()[0]) / LEAVES > _round
	for l: Dictionary in _leaves:
		if l["state"] == 0 and (over or _gone.has(_round * LEAVES + l["i"])):
			l["state"] = 2
			_unmark(l)
			(l["node"] as Node).queue_free()
			_others += 1
	_update_hud()


func _complete() -> void:
	_running = false
	UI.toast(str(S["COPY"]["done"]).replace("✓ ", ""), "sah")
	# Group pay (spec 5): groupDone/total, but only if you did at least MIN_OWN leaves yourself.
	var counted := _own + _others if _own >= MIN_OWN else _own
	await k.finish("sapu", counted, _total)
	await RP.say(["karim.sapuselesai"])


## Called by kerja._end_shift (finish or cancel): remove every prop and release the avatar.
func stop() -> void:
	_running = false
	if _broom:
		_broom.queue_free()
		_broom = null
	if _root:
		_root.queue_free()
		_root = null
	_leaves.clear()
	_heaps.clear()
	_held_btn = false
	_auto = false
	_btn = null
	if Game.player:
		Game.player.release_anim()
