extends Node
## Ambient life (G-004): a few villagers strolling the roads and paths, and kids playing at the padang.
## RED LINE 1: they only walk, run, wave, stand. No prayer pose exists here. They sleep (hide) between 22:00 and 05:30.
## Uses only the Avatar API: Avatar.new_avatar(look) and avatar.play(anim). Looks are plain dictionaries of hex strings.

const Util := preload("res://world/util.gd")

var _w: Node3D
var _walkers: Array = []
var _kids: Array = []
var _ball: MeshInstance3D
var _pad: Rect2
var _rng := RandomNumberGenerator.new()


func setup(world: Node3D) -> void:
	_w = world
	_rng.seed = 314
	_pad = Util.rect_of(Map.PLACES["padang"]).grow(-4.0)
	var looks := [
		{"gender": "L", "age": "dewasa", "skin": "#c98e5e", "baju": "#2f8f63", "seluar": "#24324a", "kopiah": "#f4f0e6"},
		{"gender": "P", "age": "dewasa", "skin": "#e0ac7e", "baju": "#8a4fd3", "kain": "#2c3e5a", "tudung": "#f4f0e6"},
		{"gender": "L", "age": "warga", "skin": "#a66a42", "baju": "#f4f0e6", "seluar": "#3a3a3a", "kopiah": "#f4f0e6"},
		{"gender": "P", "age": "dewasa", "skin": "#f1c9a0", "baju": "#d6455a", "kain": "#6b5a3a", "tudung": "#2c6bd6"},
		{"gender": "L", "age": "remaja", "skin": "#c98e5e", "baju": "#2c6bd6", "seluar": "#24324a", "kopiah": null},
		{"gender": "P", "age": "warga", "skin": "#8a5434", "baju": "#f2c200", "kain": "#3a3a3a", "tudung": "#f4f0e6"},
		{"gender": "L", "age": "dewasa", "skin": "#e0ac7e", "baju": "#f08a24", "seluar": "#2c3e5a", "kopiah": null},
		{"gender": "P", "age": "dewasa", "skin": "#c98e5e", "baju": "#1f8a8a", "kain": "#24324a", "tudung": "#e85d8a"},
	]
	var routes := [
		[Vector2(-140, 28.5), Vector2(140, 28.5)],
		[Vector2(-138, 20), Vector2(-20, 20), Vector2(-20, 28.5)],
		[Vector2(4.5, 22), Vector2(4.5, -54)],
		[Vector2(-55.5, 28), Vector2(-55.5, 96)],
		[Vector2(-88, 38), Vector2(-88, 86)],
		[Vector2(54, 22), Vector2(54, -34)],
		[Vector2(-150, 103.5), Vector2(-20, 103.5), Vector2(130, 103.5)],
		[Vector2(40, 30), Vector2(6, 30), Vector2(6, 46), Vector2(40, 46)],
	]
	for i in looks.size():
		var route: Array = routes[i]
		var a: Node3D = Avatar.new_avatar(looks[i])
		a.name = "Warga%d" % i
		_w.add_child(a)
		var start: Vector2 = route[_rng.randi() % route.size()]
		a.position = Vector3(start.x, _w.ground_at(start.x, start.y), start.y)
		_walkers.append({"n": a, "route": route, "i": _rng.randi() % route.size(), "speed": _rng.randf_range(1.1, 1.5), "wait": 0.0, "anim": ""})
	var kid_looks := [
		{"gender": "L", "age": "kanak", "skin": "#c98e5e", "baju": "#d6455a", "seluar": "#24324a"},
		{"gender": "L", "age": "kanak", "skin": "#e0ac7e", "baju": "#2c6bd6", "seluar": "#3a3a3a"},
		{"gender": "P", "age": "kanak", "skin": "#f1c9a0", "baju": "#e85d8a", "kain": "#2c3e5a", "tudung": "#f4f0e6"},
		{"gender": "L", "age": "kanak", "skin": "#a66a42", "baju": "#f2c200", "seluar": "#24324a"},
	]
	for i in kid_looks.size():
		var k: Node3D = Avatar.new_avatar(kid_looks[i])
		k.name = "Kanak%d" % i
		_w.add_child(k)
		var p := _rand_pad()
		k.position = Vector3(p.x, 0, p.y)
		_kids.append({"n": k, "to": _rand_pad(), "wait": _rng.randf() * 2.0, "anim": ""})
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
	_w.add_child(_ball)
	_ball.position = Vector3(_pad.get_center().x, 0.2, _pad.get_center().y)


func _rand_pad() -> Vector2:
	return Vector2(_rng.randf_range(_pad.position.x, _pad.end.x), _rng.randf_range(_pad.position.y, _pad.end.y))


func _anim(d: Dictionary, name: String) -> void:
	if d["anim"] != name:
		d["anim"] = name
		(d["n"] as Node3D).call("play", name)


func _process(dt: float) -> void:
	if _w == null:
		return
	var h: float = Clock.hour
	var asleep := h >= 22.0 or h < 5.5
	for d: Dictionary in _walkers:
		var a: Node3D = d["n"]
		a.visible = not asleep
		if asleep:
			continue
		if d["wait"] > 0.0:
			d["wait"] -= dt
			_anim(d, "idle")
			continue
		var route: Array = d["route"]
		var to: Vector2 = route[d["i"]]
		var cur := Vector2(a.position.x, a.position.z)
		var dv := to - cur
		if dv.length() < 0.3:
			d["i"] = (d["i"] + 1) % route.size()
			if _rng.randf() < 0.35:
				d["wait"] = _rng.randf_range(2.0, 5.0)
			continue
		var nxt := cur + dv.normalized() * minf(dv.length(), d["speed"] * dt)
		a.position = Vector3(nxt.x, _w.ground_at(nxt.x, nxt.y), nxt.y)
		a.rotation.y = lerp_angle(a.rotation.y, atan2(dv.x, dv.y), minf(1.0, dt * 6.0))
		_anim(d, "walk")
	var ball_target := Vector2(_ball.position.x, _ball.position.z)
	for i in _kids.size():
		var d: Dictionary = _kids[i]
		var k: Node3D = d["n"]
		k.visible = not asleep
		if asleep:
			continue
		if d["wait"] > 0.0:
			d["wait"] -= dt
			_anim(d, "wave" if i % 2 == 0 else "idle")
			continue
		var to: Vector2 = d["to"]
		var cur := Vector2(k.position.x, k.position.z)
		var dv := to - cur
		if dv.length() < 0.4:
			d["wait"] = _rng.randf_range(0.8, 2.5)
			d["to"] = _rand_pad()
			continue
		var nxt := cur + dv.normalized() * minf(dv.length(), 3.4 * dt)
		k.position = Vector3(nxt.x, 0, nxt.y)
		k.rotation.y = lerp_angle(k.rotation.y, atan2(dv.x, dv.y), minf(1.0, dt * 8.0))
		_anim(d, "run")
		if i == 0:
			ball_target = nxt + dv.normalized() * 0.9
	var bp := Vector2(_ball.position.x, _ball.position.z).lerp(ball_target, minf(1.0, dt * 6.0))
	_ball.position = Vector3(bp.x, 0.2 + absf(sin(Time.get_ticks_msec() * 0.008)) * 0.15, bp.y)
	_ball.visible = not asleep
