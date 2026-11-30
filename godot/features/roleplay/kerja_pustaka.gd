extends RefCounted
## Job 2: Pustakawan (Kak Sofia's perpustakaan). 8 returned books sit on a trolley. Walk to the trolley, take a book
## (the child carries it with the `carry` anim; the title and cover colour show in the shift bar), then walk to the
## rak whose colour and name match the book (Fiqh hijau, Tauhid biru, Sirah jingga, Akhlak ungu) and put it there.
## A wrong rak is a neutral grey toast and a soft tick: nothing lost, just try another rak. Bar = shelved / 8.
## Titles and categories are the data in roleplay_jobs.PUSTAKA (verbatim from the Roblox config).
## Positions are offsets from Map.POINTS.pustakaKaunter, as in the web build (inside the perpustakaan).
## Port of web/src/features/kerja.js (Pustakawan section).

const RP := preload("res://features/roleplay/rp_util.gd")

var k: Node
var P: Dictionary                      # roleplay_jobs.PUSTAKA
var _books: Array = []                 # {rak, tajuk}
var _i := 0
var _done := 0
var _carry: Dictionary = {}
var _carry_mesh: MeshInstance3D
var _root: Node3D
var _stack: Array = []                 # book meshes still on the trolley
var _placed: Dictionary = {}           # rak id -> count
var _running := false


func _init(kerja: Node) -> void:
	k = kerja


func _troli() -> Vector2:
	return (Map.POINTS["pustakaKaunter"] as Vector2) + Vector2(-5.5, 1.0)


func _rak_at(rid: String) -> Vector2:
	var c: Vector2 = Map.POINTS["pustakaKaunter"]
	var off := {"fiqh": Vector2(-7.5, -6), "tauhid": Vector2(-3.5, -6), "sirah": Vector2(3.5, -6), "akhlak": Vector2(7.5, -6)}
	return c + off[rid]


func setup() -> void:
	P = k.data["PUSTAKA"]
	var tr := _troli()
	RP.sign_post(tr, "Troli Buku", Color("6B5A44"))
	Game.interact.add({"id": "kerja-pustaka-mula", "at": tr, "radius": 2.4, "label": "Mula Kerja · Pustakawan",
		"enabled": func(): return k.active.is_empty(),
		"on_use": func():
			await k.intro("pustaka")
			start()})
	Game.interact.add({"id": "kerja-pustaka-ambil", "at": tr, "radius": 2.4, "label": "Ambil buku dari troli",
		"enabled": func(): return _running and _carry.is_empty() and _i < _books.size(),
		"on_use": _take})
	for r: Dictionary in P["RAK"]:
		var rid: String = r["id"]
		Game.interact.add({"id": "kerja-rak-" + rid, "at": _rak_at(rid), "radius": 2.2, "label": "Letak buku di Rak %s" % r["nama"],
			"enabled": func(): return _running and not _carry.is_empty(),
			"on_use": _place.bind(rid)})


func start() -> void:
	if k.busy():
		return
	var rng := RandomNumberGenerator.new()
	rng.randomize()
	var raks: Array = P["RAK"]
	_books.clear()
	for n in int(k.jobs()["pustaka"]["units"]):
		var r: Dictionary = raks[rng.randi() % raks.size()]
		var titles: Array = P["TAJUK"][r["id"]]
		_books.append({"rak": r["id"], "tajuk": titles[rng.randi() % titles.size()]})
	_i = 0
	_done = 0
	_carry = {}
	_placed.clear()
	_running = true
	_build_props()
	k.begin("pustaka", self, "Pustakawan", "Ambil buku di troli")
	k.hud_set(0.0, "Buku: 0/%d" % _books.size())
	RP.say(["sofia.start"])


func _rak_colour(rid: String) -> Color:
	for r: Dictionary in P["RAK"]:
		if r["id"] == rid:
			return RP.col(r["colour"])
	return Color.GRAY


func _build_props() -> void:
	_root = Node3D.new()
	_root.name = "PustakaProps"
	Game.world.add_child(_root)
	for r: Dictionary in P["RAK"]:
		var a := _rak_at(r["id"])
		var y: float = Game.world.ground_at(a.x, a.y)
		RP.box_mesh(_root, Vector3(1.8, 1.7, 0.5), RP.col(r["colour"]), Vector3(a.x, y + 0.85, a.y))
		var l := RP.label3d("Rak %s" % r["nama"])
		l.position = Vector3(a.x, y + 2.2, a.y + 0.6)
		_root.add_child(l)
	var tr := _troli()
	var ty: float = Game.world.ground_at(tr.x, tr.y)
	RP.box_mesh(_root, Vector3(1.4, 0.7, 0.8), Color("6B5A44"), Vector3(tr.x, ty + 0.4, tr.y - 0.9))
	_stack.clear()
	for n in _books.size():
		var m := RP.box_mesh(_root, Vector3(0.3, 0.09, 0.4), _rak_colour(_books[n]["rak"]),
			Vector3(tr.x - 0.5 + (n % 4) * 0.33, ty + 0.8 + 0.1 * (n / 4), tr.y - 0.9))
		_stack.append(m)


func _info() -> String:
	if _carry.is_empty():
		return "Ambil buku di troli"
	var cn: String = P["COLOUR_NAME"][_carry["rak"]]
	return "“%s” · kulit %s, letak di rak %s" % [_carry["tajuk"], cn, cn]


func _take() -> void:
	_carry = _books[_i]
	if _i < _stack.size():
		(_stack[_i] as Node3D).visible = false
	if _carry_mesh:
		_carry_mesh.queue_free()
	_carry_mesh = MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = Vector3(0.34, 0.1, 0.44)
	_carry_mesh.mesh = bm
	_carry_mesh.material_override = RP.mat(_rak_colour(_carry["rak"]))
	_carry_mesh.position = Vector3(0, 1.0, 0.42)
	Game.player.avatar.add_child(_carry_mesh)
	Game.player.hold_anim("carry")
	AudioBus.sfx("buka")
	k.hud_set(float(_done) / _books.size(), _info())


func _place(rid: String) -> void:
	if _carry["rak"] != rid:
		AudioBus.sfx("salah")
		UI.toast("Bukan rak ini. Lihat warna kulit buku.", "batal")     # neutral, free retry
		return
	AudioBus.sfx("betul")
	var n: int = _placed.get(rid, 0)
	_placed[rid] = n + 1
	var a := _rak_at(rid)
	var y: float = Game.world.ground_at(a.x, a.y)
	RP.box_mesh(_root, Vector3(0.18, 0.55, 0.3), _rak_colour(rid).lightened(0.25),
		Vector3(a.x - 0.7 + 0.2 * (n % 8), y + 0.5 + 0.7 * (n / 8), a.y + 0.3))
	_carry = {}
	_carry_mesh.queue_free()
	_carry_mesh = null
	Game.player.release_anim()
	_i += 1
	_done += 1
	k.hud_set(float(_done) / _books.size(), "Buku: %d/%d" % [_done, _books.size()])
	if _done >= _books.size():
		var total := _books.size()
		_running = false
		await k.finish("pustaka", total, total)
		await RP.say(["sofia.done"])


func stop() -> void:
	_running = false
	_carry = {}
	if _carry_mesh:
		_carry_mesh.queue_free()
		_carry_mesh = null
	if _root:
		_root.queue_free()
		_root = null
	_stack.clear()
	if Game.player:
		Game.player.release_anim()
