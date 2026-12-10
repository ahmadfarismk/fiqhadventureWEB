extends Node
## Telefon: the phone. A dock button (bottom right, key P) slides a phone up from the bottom edge. Tapping an app
## closes the phone and runs app.open. This node IS Game.telefon, so other groups do:
##   Game.telefon.register({id: "kadilmu", label: "Kad Ilmu", icon: "app_kadilmu", open: Callable})
## `icon` is a key for res://assets/img/<key>.webp, a Texture2D, or one of the generated ones (telefon/harian/tetapan).
## `open` may be a coroutine. Re-registering the same id replaces the app.
## Also owns the shared objective: Game.telefon.set_objective(Vector2 at, label) puts the gold marker on the minimap,
## full map and in the 3D world; clear_objective() removes it. Peta, Kerja and Guide use this.
## Port of web/src/features/telefon.js.

const RP := preload("res://features/roleplay/rp_util.gd")

var id := "telefon"
var order := 5

var apps: Array = []
var objective: Dictionary = {}       # {at: Vector2, label: String} or {}
var is_open := false
var _phone: Control
var _dock: Button


func setup() -> void:
	Game.telefon = self
	RP.reg["telefon"] = self
	_dock = UI.dock("bottom_right", {"icon": "", "label": "Telefon", "on_click": toggle})
	_dock.icon = RP.icon("telefon")
	if "--selftest" in OS.get_cmdline_user_args():
		RP.selftest()


func register(app: Dictionary) -> void:
	for i in apps.size():
		if apps[i]["id"] == app["id"]:
			apps[i] = app
			return
	apps.append(app)


func set_objective(at: Vector2, label: String, marker := true) -> void:
	objective = {"at": at, "label": label}
	if marker and Game.world:
		Game.world.marker(Map.v3(at, Game.world.ground_at(at.x, at.y)))


func clear_objective() -> void:
	objective = {}
	if Game.world:
		Game.world.clear_marker()


func toggle() -> void:
	if is_open:
		close()
	else:
		open()


func _unhandled_input(e: InputEvent) -> void:
	if not Game.started or e.is_echo():
		return
	if e is InputEventKey and e.pressed and e.physical_keycode == KEY_P:
		toggle()
		get_viewport().set_input_as_handled()
	elif is_open and e.is_action_pressed("ui_cancel"):
		close()
		get_viewport().set_input_as_handled()


func open() -> void:
	if is_open or UI.modal_open or not Game.started:
		return
	is_open = true
	Game.player.freeze()
	if Game.net == null:
		Clock.pause("telefon")  # solo: reading the phone doesn't run the clock
	var vp := UI.viewport_size()
	var short := vp.y < 560.0  # phone landscape (820x460 design): go wide, 6 small tiles per row, so 11 apps fit in 2 rows
	var w := minf(600.0 if short else 330.0, vp.x - 24.0)
	var wrap := Control.new()
	wrap.set_anchors_preset(Control.PRESET_FULL_RECT)
	wrap.mouse_filter = Control.MOUSE_FILTER_STOP     # tapping outside the phone closes it
	wrap.gui_input.connect(func(ev: InputEvent):
		if ev is InputEventMouseButton and ev.pressed or ev is InputEventScreenTouch and ev.pressed:
			close())
	UI.root.add_child(wrap)
	_phone = wrap

	var p := PanelContainer.new()
	p.theme_type_variation = "Chip"
	p.custom_minimum_size.x = w
	p.mouse_filter = Control.MOUSE_FILTER_STOP
	wrap.add_child(p)
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 10)
	p.add_child(col)
	var bar := HBoxContainer.new()
	var t1 := RP.lbl("%s · %s" % [Clock.hari, Clock.label()], "LabelOnDark", false)
	t1.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	bar.add_child(t1)
	bar.add_child(RP.lbl("%d Syiling" % State.get_v("wang"), "LabelOnDark", false))
	col.add_child(bar)
	var grid := GridContainer.new()
	grid.columns = 6 if short else 3
	grid.add_theme_constant_override("h_separation", 6)
	grid.add_theme_constant_override("v_separation", 8)
	col.add_child(grid)
	for a: Dictionary in apps:
		var b := Button.new()
		b.theme_type_variation = "Dock"
		b.focus_mode = Control.FOCUS_NONE
		b.custom_minimum_size = Vector2(88, 84) if short else Vector2(96, 100)
		var ic: Variant = a.get("icon", "")
		b.icon = ic if ic is Texture2D else RP.icon(str(ic))
		b.expand_icon = true
		b.text = str(a["label"])
		b.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
		b.vertical_icon_alignment = VERTICAL_ALIGNMENT_TOP
		b.pressed.connect(_pick.bind(a))
		grid.add_child(b)
	await get_tree().process_frame
	if not is_open:
		return
	p.reset_size()
	var final_y := maxf(8.0, vp.y - p.size.y - (70.0 if short else 108.0))
	p.position = Vector2((vp.x - w) * 0.5 if short else vp.x - w - 14.0, vp.y + 10.0)  # short screens: centred, clear of the minimap
	create_tween().tween_property(p, "position:y", final_y, 0.28).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	AudioBus.sfx("buka")


func close() -> void:
	if not is_open:
		return
	is_open = false
	Game.player.unfreeze()
	Clock.resume("telefon")
	if _phone:
		_phone.queue_free()
		_phone = null


func _pick(app: Dictionary) -> void:
	AudioBus.sfx("klik")
	close()
	var cb: Callable = app.get("open", Callable())
	if cb.is_valid():
		await get_tree().process_frame
		await cb.call()
