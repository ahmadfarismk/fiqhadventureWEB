extends Node3D
## Boot: world -> player -> interact -> HUD -> feature groups (ibadah, roleplay, cerita). F3 toggles an FPS label.
## Feature contract: res://features/<group>/_group.gd has `const FEATURES := ["res://features/<group>/x.gd", ...]` (paths, not
## preloads: main.gd compiles one script per frame so the web loader keeps animating instead of freezing for seconds);
## each feature script `extends Node` with `var id`, `var order := 50` and `func setup() -> void`.

const GROUPS := ["ibadah", "roleplay", "cerita", "net"]

var _fps: Label
var _sky_hour := -99.0


func _ready() -> void:
	await get_tree().process_frame  # let the engine's own start-up finish first: on the web each await is a fresh browser task
	var world: Node3D = preload("res://world/world.gd").new()
	world.build(self)
	Game.world = world
	await get_tree().process_frame

	var player := Player.new()
	player.name = "Player"
	add_child(player)
	Game.player = player
	Game.camera = player.camera
	player.teleport(Map.v3(Map.POINTS["spawn"], 0.5), 0.0)

	var interact := Interact.new()
	interact.name = "Interact"
	add_child(interact)
	Game.interact = interact

	var hud := Hud.new()
	hud.name = "Hud"
	add_child(hud)

	_fps = Label.new()
	_fps.theme_type_variation = "LabelSmallLight"
	_fps.visible = false
	UI.add_to("bottom_left", _fps)

	await _load_features()
	hud.build_menu()
	if OS.has_feature("web"):  # web_shell.html shows "Siap! Masuk ke kampung" only now
		JavaScriptBridge.eval("window.__fiqhReady = true; window.fiqhReady && window.fiqhReady()")
	for a in OS.get_cmdline_user_args():  # debug: `-- --probe=res://tests/x.gd` adds a script node (screenshots, scripted runs)
		if a.begins_with("--probe="):
			add_child(load(a.substr(8)).new())
	if "--selftest" in OS.get_cmdline_user_args():
		var t := preload("res://core/selftest.gd").new()
		add_child(t)
		t.run()


func _load_features() -> void:
	var feats: Array[Node] = []
	for g in GROUPS:
		var path := "res://features/%s/_group.gd" % g
		if not ResourceLoader.exists(path):
			continue
		var script: GDScript = load(path)
		for f: String in script.get_script_constant_map().get("FEATURES", []):
			var node := (load(f) as GDScript).new() as Node
			if node:
				feats.append(node)
			await get_tree().process_frame  # one script compile per frame (a no-threads web build can't do this in the background)
	feats.sort_custom(func(a: Node, b: Node): return int(a.get("order")) < int(b.get("order")))
	for node in feats:
		node.name = str(node.get("id"))
		add_child(node)
	for node in feats:
		if node.has_method("setup"):
			node.call("setup")


func _process(_dt: float) -> void:
	# only when the clock has moved ~1 game minute: every sky change re-renders the sky radiance map (costly on phones)
	if Game.world and Game.world.has_method("set_time") and absf(Clock.hour - _sky_hour) > 0.015:
		_sky_hour = Clock.hour
		Game.world.set_time(Clock.hour)
	if _fps and _fps.visible:  # _ready awaits, so this runs before _fps exists
		_fps.text = "%d fps" % Engine.get_frames_per_second()


func _unhandled_input(e: InputEvent) -> void:
	if e.is_action_pressed("toggle_debug") and _fps:
		_fps.visible = not _fps.visible
	elif not OS.is_debug_build():
		return  # F4/F7/F8/F10 are developer cheats; the exported (release) game ignores them
	elif e is InputEventKey and e.pressed and not e.echo and e.keycode == KEY_F4:
		_ui_demo()
	elif e is InputEventKey and e.pressed and not e.echo and e.keycode == KEY_F10:
		_debug_tp()
	elif e is InputEventKey and e.pressed and not e.echo and e.keycode == KEY_F7:
		State.set_v("wuduk", true)  # debug: grant wuduk
	elif e is InputEventKey and e.pressed and not e.echo and e.keycode == KEY_F8:
		var nw: Dictionary = Clock.next_waktu()  # debug: just before the next prayer time (always on the next day so the azan fires again)
		Game.debug_hour(float(nw["clock"]) - 0.02, Clock.day + 1)  # always a fresh day: azan fires once per day+waktu


## F10 (debug): teleport the player to the next place door in Map.PLACES order.
var _tp_i := -1
func _debug_tp() -> void:
	var keys: Array = Map.PLACES.keys() + ["sapu"]
	_tp_i = (_tp_i + 1) % keys.size()
	var k: String = keys[_tp_i]
	var inner := {"masjid": "masjidSaf", "surau": "surauSaf", "sekolah": "kelasPapan", "perpustakaan": "pustakaKaunter", "kedai": "kedaiKaunter", "sapu": "sapuStesen"}
	var d: Vector2
	if inner.has(k):
		d = Map.POINTS[inner[k]] + Vector2(0, 1.5)
	else:
		d = Map.PLACES[k]["door"] + Vector2(0, -2.2)
	Game.player.teleport(Vector3(d.x, Game.world.ground_at(d.x, d.y) + 0.2, d.y))
	UI.toast(k, "gold")


## F4: shows every UI widget once (toast, objective, panel with Arabic placeholder, choice, dialogue). Debug only.
func _ui_demo() -> void:
	UI.toast("Contoh toast", "sah")
	UI.objective("Pergi ke masjid untuk solat Zohor")
	UI.dock("bottom_right", {"icon": "cover_aurat", "label": "Kad Ilmu", "on_click": func(): UI.toast("Kad Ilmu", "gold")})
	var body := VBoxContainer.new()
	var rt := RichTextLabel.new()
	rt.bbcode_enabled = true
	rt.fit_content = true
	rt.text = "[b]Panel[/b] dengan teks BBCode dan imej Arab:"
	body.add_child(rt)
	body.add_child(UI.arab("wuduk"))
	await UI.panel({"title": "Contoh Panel", "body": body, "buttons": [{"label": "Teruskan", "value": 1, "kind": "gold"}, {"label": "Tutup", "value": 0, "kind": "ghost"}]})
	var i := await UI.choice("Soalan", "Pilih satu jawapan:", ["Jawapan A", "Jawapan B", "Jawapan C"])
	UI.toast("Dipilih: %d" % i, "batal")
	await UI.dialog([{"who": "Mak", "text": "Selamat pagi, sayang. Jom bersiap untuk ke masjid."}, {"who": "Mak", "text": "Jangan lupa ambil wuduk dahulu."}])
