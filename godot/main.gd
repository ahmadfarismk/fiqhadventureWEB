extends Node3D
## Boot: world -> player -> interact -> HUD -> feature groups (ibadah, roleplay, cerita). F3 toggles an FPS label.
## Feature contract: res://features/<group>/_group.gd has `const FEATURES := [preload("res://features/<group>/x.gd"), ...]`;
## each feature script `extends Node` with `var id`, `var order := 50` and `func setup() -> void`.

const GROUPS := ["ibadah", "roleplay", "cerita", "net"]

var _fps: Label


func _ready() -> void:
	var world: Node3D = preload("res://world/world.gd").new()
	world.build(self)
	Game.world = world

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

	_load_features()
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
		for f: GDScript in script.get_script_constant_map().get("FEATURES", []):
			var node := f.new() as Node
			if node:
				feats.append(node)
	feats.sort_custom(func(a: Node, b: Node): return int(a.get("order")) < int(b.get("order")))
	for node in feats:
		node.name = str(node.get("id"))
		add_child(node)
	for node in feats:
		if node.has_method("setup"):
			node.call("setup")


func _process(_dt: float) -> void:
	if Game.world and Game.world.has_method("set_time"):
		Game.world.set_time(Clock.hour)
	if _fps.visible:
		_fps.text = "%d fps" % Engine.get_frames_per_second()


func _unhandled_input(e: InputEvent) -> void:
	if e.is_action_pressed("toggle_debug"):
		_fps.visible = not _fps.visible
	elif e is InputEventKey and e.pressed and not e.echo and e.keycode == KEY_F4:
		_ui_demo()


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
