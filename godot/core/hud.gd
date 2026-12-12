class_name Hud
extends Node
## Base HUD (port of web/src/features/hud.js): day/clock tag, next-prayer tag with countdown, Syiling + mata tags,
## the pause button, the start menu and the pause screen. Emits Bus "game_start" when play begins.
## Look: flat slanted tags and a frameless title-screen menu (core/menu_list.gd), no rounded pills.

const NAVY := Color("0E1A33")
const TEAL := Color("186A72")
const LAMP := Color("E0A03C")
const MenuFx := preload("res://core/menu_fx.gd")
const MenuList := preload("res://core/menu_list.gd")

var _clock: PanelContainer
var _next: PanelContainer
var _wang: PanelContainer
var _mata: PanelContainer
var _title: Control
var _paused: Control
var _hud_was := true
var _acc := 0.0


func _ready() -> void:
	_clock = _tag_chip(TEAL)
	_next = _tag_chip(Color(NAVY, 0.86))
	_wang = _tag_chip(LAMP, true)
	_mata = _tag_chip(Color(NAVY, 0.86))
	UI.add_to("top_left", _clock)
	UI.add_to("top_left", _next)
	Bus.on("clock_minute", _draw_clock)
	Bus.on("state_wang", _draw_money)
	Bus.on("state_mata", _draw_money)
	Bus.on("ilmu_naik", func(r: Dictionary):
		AudioBus.sfx("betul")
		UI.toast("Naik pangkat ilmu: %s!" % r["name"], "gold", 4.0))
	_draw_clock()
	_draw_money()
	var pause := UI.button("II", "primary", _pause)  # Jeda (Esc on a keyboard)
	pause.custom_minimum_size = Vector2(56, 56)
	for st in ["normal", "hover", "pressed"]:
		pause.add_theme_stylebox_override(st, _slant(TEAL if st == "normal" else Color("0f4c52"), 0))
	var row := HBoxContainer.new()  # same row as Syiling, so the tags stay clear of the minimap below
	row.alignment = BoxContainer.ALIGNMENT_END
	row.add_theme_constant_override("separation", 10)
	_wang.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(_wang)
	row.add_child(pause)
	UI.add_to("top_right", row)
	UI.add_to("top_right", _mata)


func _process(dt: float) -> void:
	_acc += dt
	if _acc >= 0.5:  # the prayer countdown ticks in real seconds
		_acc = 0.0
		_draw_clock()


## Flat parallelogram box (no rounded pill), used for the HUD tags and the pause button.
func _slant(bg: Color, pad: int = 14) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = bg
	s.skew = Vector2(0.25, 0)
	s.set_corner_radius_all(2)
	s.content_margin_left = pad + 4
	s.content_margin_right = pad + 4
	s.content_margin_top = 5
	s.content_margin_bottom = 5
	s.border_width_bottom = 3
	s.border_color = bg.darkened(0.35)
	return s


func _tag_chip(bg: Color, dark_text := false) -> PanelContainer:
	var p := UI.chip("", "gold" if dark_text else "")
	p.add_theme_stylebox_override("panel", _slant(bg))
	return p


func _draw_clock() -> void:
	UI.chip_set(_clock, "%s · Hari %d · %s" % [Clock.hari, Clock.day, Clock.label()])
	var w := Clock.open_window()
	if not w.is_empty() and State.solat_done(Clock.day, w["waktu"]["id"]):
		w = {}  # already prayed: stop the countdown
	var gold := not w.is_empty()
	if gold:
		UI.chip_set(_next, "Waktu %s - %ds" % [w["waktu"]["label"], ceili(w["remaining"])])
	else:
		UI.chip_set(_next, "Seterusnya: %s" % Clock.next_waktu()["label"])
	_next.add_theme_stylebox_override("panel", _slant(LAMP if gold else Color(NAVY, 0.86)))
	((_next.get_child(0)) as Label).theme_type_variation = "LabelNavy" if gold else "LabelOnDark"


func _draw_money() -> void:
	UI.chip_set(_wang, "%d Syiling" % State.get_v("wang"))
	UI.chip_set(_mata, "%d mata · %s" % [State.get_v("mata"), State.rank()["name"]])


# ------------------------------------------------------------------ shared screen pieces

## Translucent navy panel slanting down the left side (the menu sits on it) with a lamp-gold edge.
func _side_panel(frac: float) -> Control:
	var c := Control.new()
	c.set_anchors_preset(Control.PRESET_FULL_RECT)
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	c.draw.connect(func():
		var w := c.size.x
		var h := c.size.y
		c.draw_colored_polygon(PackedVector2Array([Vector2(0, 0), Vector2(w * frac, 0), Vector2(w * (frac - 0.08), h), Vector2(0, h)]), Color(NAVY, 0.62))
		c.draw_line(Vector2(w * frac, 0), Vector2(w * (frac - 0.08), h), Color(LAMP, 0.9), 4.0, true))
	c.resized.connect(c.queue_redraw)
	return c


func _logo(text: String, size: int) -> Label:
	var h := Label.new()
	h.text = text
	h.theme_type_variation = "LabelLogo"
	h.add_theme_font_size_override("font_size", size)  # titles are the deliberate exception to the type scale
	h.add_theme_constant_override("outline_size", 18)
	h.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	return h


## A MenuList pinned bottom-left on the side panel.
func _menu_at_left(parent: Control, small: bool) -> MenuList:
	var m := MenuList.new()
	m.row_w = 320.0 if small else 440.0
	m.row_h = 48.0 if small else 64.0
	var box := VBoxContainer.new()  # room for a header line above the list (start menu: "Nama anda")
	box.add_theme_constant_override("separation", 6)
	parent.add_child(box)
	box.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_LEFT, Control.PRESET_MODE_MINSIZE, 28 if small else 56)
	box.grow_vertical = Control.GROW_DIRECTION_BEGIN
	box.add_child(m)
	return m


func _small() -> bool:
	return UI.viewport_size().y < 520.0  # phone landscape


# ------------------------------------------------------------------ start menu

## Start menu (title-screen layout): the kampung picture (assets/img/menu_bg.webp, slowly drifting; the live kampung
## when it is missing) with drifting clouds and birds, the logo top-centre over the sky, and the menu on a slanted
## panel at the left: Main Sendiri / Main Bersama / Tetapan / Kredit. Main Bersama swaps the list for
## Buat Bilik / Sertai Bilik / Tukar Nama / Kembali (net/lobby.gd does the work).
## Called by main.gd once every feature is set up (the menu calls net and tetapan).
func build_menu() -> void:
	UI.hud_visible(false)
	var small := _small()
	_title = Control.new()
	_title.set_anchors_preset(Control.PRESET_FULL_RECT)
	_title.mouse_filter = Control.MOUSE_FILTER_STOP
	_title.clip_contents = true
	UI.root.add_child(_title)
	var bg := UI.tex("menu_bg")
	if bg:
		var pic := TextureRect.new()
		pic.texture = bg
		pic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		pic.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
		pic.set_anchors_preset(Control.PRESET_FULL_RECT)
		_title.add_child(pic)  # kept still: a slow zoom steps pixel by pixel and reads as shaking
	_title.add_child(MenuFx.new())
	_title.add_child(_side_panel(0.4))

	var top := VBoxContainer.new()
	top.set_anchors_preset(Control.PRESET_CENTER_TOP)
	top.grow_horizontal = Control.GROW_DIRECTION_BOTH
	top.position.y = 12 if small else 28
	top.add_theme_constant_override("separation", 2)
	top.alignment = BoxContainer.ALIGNMENT_CENTER
	_title.add_child(top)
	top.add_child(_logo("FIQH ADVENTURE", 50 if small else 78))
	var tag_wrap := CenterContainer.new()
	top.add_child(tag_wrap)
	var tag := PanelContainer.new()
	var ts := _slant(LAMP, 18)
	ts.skew = Vector2(-0.3, 0)
	tag.add_theme_stylebox_override("panel", ts)
	tag_wrap.add_child(tag)
	var sub := Label.new()
	sub.text = "DUNIA UPKK"
	sub.theme_type_variation = "LabelLogo"
	sub.add_theme_font_size_override("font_size", 22)
	sub.add_theme_color_override("font_color", NAVY)
	sub.add_theme_constant_override("outline_size", 0)
	sub.add_theme_constant_override("shadow_offset_y", 0)
	tag.add_child(sub)

	var menu := _menu_at_left(_title, small)
	var who := Label.new()
	who.theme_type_variation = "LabelOnDark"
	who.add_theme_constant_override("outline_size", 6)
	who.add_theme_color_override("font_outline_color", NAVY)
	who.visible = false
	var lobby := _feature("net")
	var tetapan := _feature("tetapan")
	var R := {}  # lambdas that re-call each other go through a reference
	R.main = func():
		who.visible = false
		var items := [{"label": "Main Sendiri", "fn": _start}]
		if lobby and lobby.available():
			items.append({"label": "Main Bersama", "fn": func():
				await _feature("kedai").ask_jantina()  # the look first: friends see it the moment we join
				R.multi.call_deferred()})  # deferred: rebuilding the list inside its own press loses the next click
		if tetapan:
			items.append({"label": "Setting", "fn": func(): tetapan.open()})
			items.append({"label": "Kredit", "fn": func(): tetapan.kredit()})
		menu.set_items(items)
	R.multi = func():
		who.text = "Nama anda: %s" % lobby._my_name()
		who.visible = true
		menu.set_items([
			{"label": "Buat Bilik", "fn": func(): lobby._connect("create", [])},  # starts the game once we are in
			{"label": "Masuk Bilik", "fn": func(): lobby._join_by_code()},
			{"label": "Tukar Nama", "fn": func():
				await lobby._name_picker()
				who.text = "Nama anda: %s" % lobby._my_name()},
			{"label": "Kembali", "fn": func(): R.main.call_deferred()}])
	menu.get_parent().add_child(who)
	menu.get_parent().move_child(who, 0)
	R.main.call()

	var hint := Label.new()
	hint.text = "Sentuh skrin untuk bergerak dan pusing kamera" if Game.is_touch else "Anak panah + Enter untuk memilih · WASD berjalan · E untuk guna · Esc pause"
	hint.theme_type_variation = "LabelSmallLight"
	hint.add_theme_constant_override("outline_size", 5)
	hint.add_theme_color_override("font_outline_color", NAVY)
	hint.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	hint.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	hint.grow_vertical = Control.GROW_DIRECTION_BEGIN
	hint.position -= Vector2(16, 12)
	_title.add_child(hint)


func _feature(fid: String) -> Node:
	return get_parent().get_node_or_null(fid)


# ------------------------------------------------------------------ pause

func _unhandled_input(e: InputEvent) -> void:
	if not Game.started or e.is_echo() or not e.is_action_pressed("ui_cancel"):
		return
	if is_instance_valid(_paused) and UI._panels.is_empty():
		get_viewport().set_input_as_handled()
		_unpause()
	elif not UI.modal_open or UI.only_dialog():
		get_viewport().set_input_as_handled()
		_pause()


## Jeda: dims the game, slanted panel at the left with JEDA + Sambung / Main Bersama / Tetapan / Kredit / Menu Utama.
## Stops the clock in solo play only (a shared room has its own time).
func _pause() -> void:
	if (UI.modal_open and not UI.only_dialog()) or not Game.started or is_instance_valid(_paused):
		return
	UI._begin_modal()
	_hud_was = UI.slot("top_left").visible
	UI.hud_visible(false)
	if Game.net == null:
		Clock.pause("jeda")
	var small := _small()
	_paused = Control.new()
	_paused.set_anchors_preset(Control.PRESET_FULL_RECT)
	_paused.mouse_filter = Control.MOUSE_FILTER_STOP
	UI.root.add_child(_paused)
	var dim := ColorRect.new()
	dim.color = Color(NAVY, 0.35)
	dim.set_anchors_preset(Control.PRESET_FULL_RECT)
	dim.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_paused.add_child(dim)
	_paused.add_child(_side_panel(0.42))
	var head := _logo("PAUSE", 46 if small else 64)
	head.horizontal_alignment = HORIZONTAL_ALIGNMENT_LEFT
	head.position = Vector2(28 if small else 56, 16 if small else 40)
	_paused.add_child(head)
	var note := Label.new()
	note.text = "Permainan anda sudah disimpan."
	note.theme_type_variation = "LabelSmallLight"
	note.position = head.position + Vector2(4, 64 if small else 88)
	_paused.add_child(note)
	var lobby := _feature("net")
	var tetapan := _feature("tetapan")
	var items := [{"label": "Sambung", "fn": _unpause}]
	if lobby and lobby.available() and not Game.player.frozen and not UI._dlg_ticket:  # not in the middle of a scene
		items.append({"label": "Pemain" if Game.net else "Main Bersama", "fn": func():
			await _unpause()
			lobby._open_menu()})
	if tetapan:
		items.append({"label": "Setting", "fn": func(): tetapan.open()})
		items.append({"label": "Kredit", "fn": func(): tetapan.kredit()})
	if OS.has_feature("web"):
		items.append({"label": "Menu Utama", "fn": func():
			if Game.net:
				if await UI.panel({"title": "Keluar bilik?", "body": "Menu Utama akan membawa kamu keluar daripada bilik ini.", "buttons": [
						{"label": "Tidak", "value": false, "kind": "ghost"}, {"label": "Ya, keluar", "value": true, "kind": "gold"}]}) != true:
					return
				if Game.net:
					Game.net.leave()
			State.write_now()
			JavaScriptBridge.eval("location.reload()")})
	_menu_at_left(_paused, small).set_items(items)
	_paused.modulate.a = 0.0
	_paused.create_tween().tween_property(_paused, "modulate:a", 1.0, 0.15)


func _unpause() -> void:
	if not is_instance_valid(_paused):
		return
	_paused.queue_free()
	_paused = null
	UI.hud_visible(_hud_was)
	Clock.resume("jeda")
	await UI._end_modal()


func _start() -> void:
	if Game.started:
		return
	Game.started = true
	UI.hud_visible(true)
	Clock.running = true
	var tw := create_tween()
	tw.tween_property(_title, "modulate:a", 0.0, 0.5)
	tw.tween_callback(_title.queue_free)
	_title.mouse_filter = Control.MOUSE_FILTER_IGNORE
	Bus.emit_event("game_start")
