extends RefCounted
## Job 3: Pembantu Kedai Baju (Abang Faiz's shop). Three customers arrive one at a time. Each one (PELANGGAN: name and
## reason, verbatim from the data) walks up as an NPC; the child picks garments slot by slot (Kepala / Atas / Bawah).
## The customer NPC puts the chosen colours on right away, and the panel shows which body zones are covered and which
## properties (longgar, labuh, tidak jarang, tidak ketat) are still unmet. RP.judge() is the DuniaConfig.judge port and the
## messages ("Baju ini terlalu ketat...") are verbatim from WARDROBE.MESSAGES. Feedback is neutral; retry the same
## customer as long as you like. "Sudah Kemas" only unlocks when judge says done. Bar = customers dressed / 3.
## ⚠ The garment catalogue is a ruling applied to objects (REVIEW_REQUIRED in the Roblox config): flagged for sign-off.
## Port of web/src/features/kerja.js (Pembantu Kedai Baju section).

const RP := preload("res://features/roleplay/rp_util.gd")

var k: Node
var W: Dictionary                      # roleplay_jobs.WARDROBE
var _cust: Node3D
var _running := false
var _base_look: Dictionary = {}
var _btns: Dictionary = {}             # garment id -> tile Button (tests press these)
var _view: Control

signal _closed(value: Variant)


func _init(kerja: Node) -> void:
	k = kerja


func setup() -> void:
	W = k.data["WARDROBE"]
	var at: Vector2 = k.site("baju")["at"]
	RP.sign_post(at, "Kerja: Kedai Baju", Color("2E8B57"))
	Game.interact.add({"id": "kerja-baju", "at": at, "radius": 2.6, "label": "Mula Kerja · Kedai Baju",
		"enabled": func(): return k.active.is_empty(),
		"on_use": func():
			await k.intro("baju")
			await start()})


func start() -> void:
	if k.busy():
		return
	_running = true
	k.begin("baju", self, "Pembantu Kedai Baju", "Pilih pakaian yang sesuai untuk pelanggan")
	await RP.say(["faiz.job1"])
	var list: Array = (k.data["PELANGGAN"] as Array).duplicate()
	list.shuffle()                                    # cosmetic order only
	var n := int(k.jobs()["baju"]["units"])
	list = list.slice(0, n)
	var done := 0
	for i in list.size():
		if not _running:
			return
		var c: Dictionary = list[i]
		_spawn_customer(c)
		var r: Variant = await _serve(c, i + 1, list.size())
		if not (r is String and r == "ok"):
			_remove_customer()
			if _running:
				k.cancel()
			return
		done += 1
		AudioBus.sfx("betul")
		UI.toast("%s dah kemas!" % c["nama"], "sah")
		await _wave_off()
	if not _running:
		return
	await k.finish("baju", done, list.size())
	await RP.say(["faiz.job2"])


func _spawn_customer(c: Dictionary) -> void:
	_remove_customer()
	var at: Vector2 = (k.site("baju")["at"] as Vector2) + Vector2(2.2, 0.0)
	var cfg := {"id": "pelanggan_baju", "name": c["nama"], "at": at, "face": -1.5,
		"look": RP.CUSTOMER_PRESET[c["frame"]]}
	_cust = Game.world.npc(cfg)
	if _cust:
		_cust.rotation.y = -1.5
		var lk: Variant = _cust.get("look")
		_base_look = (lk as Dictionary).duplicate() if lk is Dictionary else {}
	Game.player.face_towards(Map.v3(at))


func _remove_customer() -> void:
	if _cust and is_instance_valid(_cust):
		_cust.queue_free()
	_cust = null


func _wave_off() -> void:
	if _cust and is_instance_valid(_cust) and _cust.has_method("play_once"):
		await _cust.play_once("wave")


## One customer panel. Returns "ok" when dressed, anything else when the player gives up.
## Layout (Danial, Dec 10): the card sits on the left, the camera frames the customer on the right, and every garment is a
## picture tile, so the child sees what each choice is and the customer puts it on at once (shape and colour).
func _serve(c: Dictionary, n: int, total: int) -> Variant:
	var frame: String = c["frame"]
	await RP.say_lines([{"who": c["nama"], "text": "Assalamualaikum. Saya %s. Boleh tolong pilihkan pakaian?" % str(c["sebab"])}])
	var eq: Dictionary = {}                           # slot -> garment
	var vp := UI.viewport_size()
	var short := vp.y < 560.0
	var tile := Vector2(104, 72) if short else Vector2(112, 112)   # phones: wide, short tiles so all three rows fit
	_btns = {}

	_view = Control.new()
	_view.name = "KedaiBaju"
	_view.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_view.set_anchors_preset(Control.PRESET_FULL_RECT)
	var card := PanelContainer.new()
	card.theme_type_variation = "ModalPanel"
	var w := clampf(vp.x * 0.52, 420.0, 600.0)
	var m := 8.0 if short else 16.0
	card.anchor_left = 0.0
	card.anchor_right = 0.0
	card.anchor_top = 0.0
	card.anchor_bottom = 1.0
	card.offset_left = m
	card.offset_right = m + w
	card.offset_top = m
	card.offset_bottom = -m
	_view.add_child(card)
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 0)
	card.add_child(col)
	var head := PanelContainer.new()
	head.theme_type_variation = "PanelHead"
	var tl := RP.lbl("Pelanggan · %s (%d/%d)" % [c["nama"], n, total], "LabelTitle")
	head.add_child(tl)
	col.add_child(head)
	var scroll := ScrollContainer.new()
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	col.add_child(scroll)
	var mc := MarginContainer.new()
	mc.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	for side in ["left", "right"]:
		mc.add_theme_constant_override("margin_" + side, 16)
	mc.add_theme_constant_override("margin_top", 8 if short else 12)
	mc.add_theme_constant_override("margin_bottom", 6)
	scroll.add_child(mc)
	var body := VBoxContainer.new()
	body.add_theme_constant_override("separation", 4 if short else 6)
	mc.add_child(body)
	body.add_child(RP.lbl("%s %s. Pilih pakaian yang sesuai." % [c["nama"], c["sebab"]], "LabelSmall"))

	for s: Dictionary in W["SLOTS"]:
		var gs: Array = []
		for g: Dictionary in W["GARMENTS"]:
			if g["slot"] == s["id"] and (g["frames"] as Array).has(frame):
				gs.append(g)
		if gs.is_empty():
			continue
		var sl := RP.lbl(str(s["label"]), "LabelBold", false)
		var fl := HFlowContainer.new()
		fl.add_theme_constant_override("h_separation", 8)
		fl.add_theme_constant_override("v_separation", 8)
		for g: Dictionary in gs:
			var b := _tile(g, tile, short)
			b.pressed.connect(_toggle.bind(eq, g, frame, body))
			fl.add_child(b)
			_btns[g["id"]] = b
		if short:   # phones: the slot name sits beside its row, so all three rows fit without scrolling
			var hr := HBoxContainer.new()
			hr.add_theme_constant_override("separation", 6)
			sl.custom_minimum_size.x = 56
			sl.size_flags_vertical = Control.SIZE_SHRINK_CENTER
			sl.add_theme_font_size_override("font_size", 14)
			fl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			hr.add_child(sl)
			hr.add_child(fl)
			body.add_child(hr)
		else:
			body.add_child(sl)
			body.add_child(fl)
	body.add_child(RP.lbl("Mesti ditutup:", "LabelBold"))
	var zones := HFlowContainer.new()
	zones.name = "Zones"
	zones.add_theme_constant_override("h_separation", 6)
	zones.add_theme_constant_override("v_separation", 6)
	body.add_child(zones)
	var props := HFlowContainer.new()
	props.name = "Props"
	props.add_theme_constant_override("h_separation", 6)
	props.add_theme_constant_override("v_separation", 6)
	var props_l := RP.lbl("Pakaian mesti:", "LabelBold")
	body.add_child(props_l)
	body.add_child(props)
	props_l.visible = frame == "perempuan"   # the four properties only apply to the women's frame (RP.judge)
	props.visible = props_l.visible
	var msg := RP.lbl("", "LabelBold")
	msg.name = "Msg"
	body.add_child(msg)

	var fm := MarginContainer.new()
	for side in ["left", "right"]:
		fm.add_theme_constant_override("margin_" + side, 16)
	fm.add_theme_constant_override("margin_bottom", 10 if short else 14)
	fm.add_theme_constant_override("margin_top", 6)
	var row := HBoxContainer.new()
	row.alignment = BoxContainer.ALIGNMENT_END
	row.add_theme_constant_override("separation", 10)
	var quit := UI.button("Berhenti", "ghost", func(): _closed.emit("quit"))
	var go := UI.button("Sudah Kemas", "sah", func(): _closed.emit("ok"))
	go.name = "Go"
	go.disabled = true
	row.add_child(quit)
	row.add_child(go)
	fm.add_child(row)
	col.add_child(fm)
	body.set_meta("go", go)

	UI.root.add_child(_view)
	UI.hud_visible(false)
	UI._begin_modal()
	Clock.pause("rp_panel")
	Game.player.freeze()
	_frame_customer(w + m)
	_refresh(eq, frame, body)
	var r: Variant = await _closed
	_close_view()
	return r


## Picture tile for one garment: drawn icon in the garment's colour + its name.
func _tile(g: Dictionary, size: Vector2, short: bool) -> Button:
	var b := Button.new()
	b.focus_mode = Control.FOCUS_NONE
	b.custom_minimum_size = size
	UI.style_choice(b, "")
	b.set_meta("gid", g["id"])
	b.tooltip_text = str(g["label"])
	var v := VBoxContainer.new()
	v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	v.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT, Control.PRESET_MODE_MINSIZE, 4 if short else 6)
	v.add_theme_constant_override("separation", 0)
	b.add_child(v)
	var ic := GarmentIcon.new()
	ic.gid = g["id"]
	ic.col = RP.col(g["warna"])
	ic.mouse_filter = Control.MOUSE_FILTER_IGNORE
	ic.size_flags_vertical = Control.SIZE_EXPAND_FILL
	v.add_child(ic)
	var l := RP.lbl(str(g["label"]), "LabelSmall")
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	if short:
		l.add_theme_font_size_override("font_size", 12)
		l.autowrap_mode = TextServer.AUTOWRAP_OFF
		l.clip_text = true
	v.add_child(l)
	return b


## Camera on the customer, shifted so they stand in the free right part of the screen (the card covers the left).
func _frame_customer(card_w: float) -> void:
	if _cust == null or not is_instance_valid(_cust):
		return
	var yaw: float = _cust.rotation.y - 0.45                 # a 3/4 view from the shop floor: clear of the player and the racks
	var dist := 2.6
	var right := Vector3(cos(yaw), 0.0, -sin(yaw))
	var free_mid := (card_w + UI.viewport_size().x) * 0.5 / UI.viewport_size().x   # 0..1 across the screen
	var shift := (free_mid - 0.5) * 2.0 * dist * 0.62       # ~tan(half fov) * aspect
	var focus: Vector3 = _cust.global_position + Vector3(0, 0.95, 0) - right * shift
	Game.player.camera_focus(focus, dist, 0.12, yaw)


func _close_view() -> void:
	if _view == null:
		return
	_view.queue_free()
	_view = null
	UI.hud_visible(true)
	UI._end_modal()
	Clock.resume("rp_panel")
	Game.player.unfreeze()
	Game.player.camera_release()


func _toggle(eq: Dictionary, g: Dictionary, frame: String, body: Control) -> void:
	var slot: String = g["slot"]
	if eq.has(slot) and eq[slot]["id"] == g["id"]:
		eq.erase(slot)
	else:
		eq[slot] = g
	AudioBus.sfx("klik")
	_refresh(eq, frame, body)


func _refresh(eq: Dictionary, frame: String, body: Control) -> void:
	var j := RP.judge(frame, eq, W)
	for gid: String in _btns:
		var on := false
		for g: Dictionary in eq.values():
			if g["id"] == gid:
				on = true
		UI.style_choice(_btns[gid], "sah" if on else "")
	var zones := body.get_node("Zones") as Container
	var props := body.get_node("Props") as Container
	for c in zones.get_children():
		c.queue_free()
	for c in props.get_children():
		c.queue_free()
	for z: Dictionary in W["ZONES"][frame]:
		var ok: bool = j["covered"].get(z["id"], "") == "ok"
		zones.add_child(RP.tag(("✓ " if ok else "· ") + str(z["label"]), ok))
	for p: Dictionary in W["PROPERTIES"]:
		var ok2: bool = not j["unmet"].has(p["id"])
		props.add_child(RP.tag(("✓ " if ok2 else "· ") + str(p["label"]), ok2))
	var msg := body.get_node("Msg") as Label
	msg.text = str(j["message"])
	(body.get_meta("go") as Button).disabled = not j["done"]
	_dress_customer(eq, frame)


## The customer NPC wears what is picked: the shape (sleeve and trouser length, tight fit, tudung length, kain or
## trousers) and the colour, so the choice is visible on the character, not only in the words.
func _dress_customer(eq: Dictionary, frame: String) -> void:
	if _cust == null or not is_instance_valid(_cust) or not _cust.has_method("apply_look"):
		return
	var look: Dictionary = _base_look.duplicate()
	for k2 in ["sleeve", "pants", "fit_atas", "fit_bawah", "tudung_len", "skirt"]:
		look.erase(k2)
	var skin := Color(str(look.get("skin", "#D9A07A")))
	if frame == "lelaki":
		look["headwear"] = "none"
	if eq.has("kepala"):
		var gk: Dictionary = eq["kepala"]
		look["headwear"] = "tudung" if frame == "perempuan" else "songkok"
		look["headwear_color"] = RP.col(gk["warna"])
		if frame == "perempuan":
			look["tudung_len"] = "labuh" if gk["id"] == "tudung_labuh" else "pendek"
	if eq.has("atas"):
		var ga: Dictionary = eq["atas"]
		var c := RP.col(ga["warna"])
		match str(ga["id"]):
			"baju_kurung":
				look["style"] = "kurung"
			"baju_ketat":
				look["style"] = "kemeja"
				look["fit_atas"] = "ketat"
			"baju_nipis":
				look["style"] = "kurung"
				c = c.lerp(skin, 0.45)       # see-through: the skin shows through the cloth
			"baju_pendek":
				look["style"] = "tshirt"
				look["sleeve"] = "pendek"
			"kemeja_longgar":
				look["style"] = "kemeja"
		look["baju"] = c
	if eq.has("bawah"):
		var gb: Dictionary = eq["bawah"]
		var cb := RP.col(gb["warna"])
		look["seluar"] = cb
		look["kain"] = cb
		look["skirt"] = gb["id"] == "kain_labuh"
		if gb["id"] == "seluar_pendek":
			look["pants"] = "pendek"
		if gb["id"] == "seluar_ketat":
			look["fit_bawah"] = "ketat"
	elif frame == "perempuan":
		look["skirt"] = true
	_cust.apply_look(look)
	if _cust.has_method("play"):
		_cust.play("idle")


func stop() -> void:
	_running = false
	if _view:
		_closed.emit("quit")
	_remove_customer()


## Small drawn picture of a garment (canvas only: no textures, no new 3D shaders). 100x100 design space, centred.
class GarmentIcon extends Control:
	var gid := ""
	var col := Color.WHITE
	const SKIN := Color("D9A07A")

	func _draw() -> void:
		var k := minf(size.x, size.y) / 100.0
		var o := Vector2((size.x - 100.0 * k) * 0.5, (size.y - 100.0 * k) * 0.5)
		var line := col.darkened(0.45)
		match gid:
			"songkok":
				_poly([28, 70, 72, 70, 69, 36, 31, 36], col, line, k, o)
				draw_line(o + Vector2(31, 46) * k, o + Vector2(69, 46) * k, col.lightened(0.25), 2.0)
			"tudung_labuh":
				_poly([50, 6, 70, 12, 79, 30, 94, 94, 6, 94, 21, 30, 30, 12], col, line, k, o)
				draw_circle(o + Vector2(50, 34) * k, 12.0 * k, SKIN)
			"tudung_pendek":
				_poly([26, 64, 74, 64, 90, 94, 10, 94], Color("D5D7DB"), Color("A8ACB3"), k, o)   # bare shoulders below
				_poly([50, 6, 70, 12, 77, 32, 73, 60, 27, 60, 23, 32, 30, 12], col, line, k, o)
				draw_circle(o + Vector2(50, 34) * k, 12.0 * k, SKIN)
			"baju_kurung":
				_poly([36, 10, 24, 14, 8, 64, 19, 68, 33, 34], col, line, k, o)
				_poly([64, 10, 76, 14, 92, 64, 81, 68, 67, 34], col, line, k, o)
				_poly([36, 8, 64, 8, 73, 94, 27, 94], col, line, k, o)
				draw_line(o + Vector2(44, 8) * k, o + Vector2(50, 18) * k, line, 2.0)
				draw_line(o + Vector2(56, 8) * k, o + Vector2(50, 18) * k, line, 2.0)
			"baju_ketat":
				_poly([41, 10, 34, 13, 22, 62, 29, 64, 41, 28], col, line, k, o)
				_poly([59, 10, 66, 13, 78, 62, 71, 64, 59, 28], col, line, k, o)
				_poly([41, 8, 59, 8, 58, 30, 61, 50, 60, 82, 40, 82, 39, 50, 42, 30], col, line, k, o)
				for y in [36, 46, 56]:
					draw_line(o + Vector2(43, y) * k, o + Vector2(57, y - 4) * k, line, 1.5)
			"baju_nipis":
				_poly([40, 8, 60, 8, 62, 88, 38, 88], SKIN, SKIN.darkened(0.2), k, o)          # body under the cloth
				var see := Color(col, 0.45)
				_poly([36, 10, 24, 14, 8, 64, 19, 68, 33, 34], see, line, k, o)
				_poly([64, 10, 76, 14, 92, 64, 81, 68, 67, 34], see, line, k, o)
				_poly([36, 8, 64, 8, 73, 94, 27, 94], see, line, k, o)
			"baju_pendek":
				draw_line(o + Vector2(22, 40) * k, o + Vector2(15, 74) * k, SKIN, 9.0 * k)
				draw_line(o + Vector2(78, 40) * k, o + Vector2(85, 74) * k, SKIN, 9.0 * k)
				_poly([36, 12, 20, 20, 14, 40, 30, 44, 36, 32], col, line, k, o)
				_poly([64, 12, 80, 20, 86, 40, 70, 44, 64, 32], col, line, k, o)
				_poly([36, 10, 64, 10, 67, 84, 33, 84], col, line, k, o)
			"kemeja_longgar":
				_poly([33, 12, 21, 16, 8, 66, 20, 70, 32, 36], col, line, k, o)
				_poly([67, 12, 79, 16, 92, 66, 80, 70, 68, 36], col, line, k, o)
				_poly([32, 10, 68, 10, 73, 90, 27, 90], col, line, k, o)
				_poly([40, 8, 50, 20, 44, 26], Color.WHITE, line, k, o)
				_poly([60, 8, 50, 20, 56, 26], Color.WHITE, line, k, o)
				for y in [34, 50, 66, 80]:
					draw_circle(o + Vector2(50, y) * k, 2.2 * k, line)
			"kain_labuh":
				_poly([34, 6, 66, 6, 82, 94, 18, 94], col, line, k, o)
				for x in [42, 58]:
					draw_line(o + Vector2(x, 12) * k, o + Vector2(x + (x - 50) * 0.8, 90) * k, line, 1.5)
			"seluar_panjang":
				_poly([29, 6, 71, 6, 74, 94, 55, 94, 50, 32, 45, 94, 26, 94], col, line, k, o)
			"seluar_ketat":
				_poly([38, 6, 62, 6, 60, 94, 52, 94, 50, 32, 48, 94, 40, 94], col, line, k, o)
			"seluar_pendek":
				draw_line(o + Vector2(37, 52) * k, o + Vector2(37, 92) * k, SKIN, 11.0 * k)
				draw_line(o + Vector2(63, 52) * k, o + Vector2(63, 92) * k, SKIN, 11.0 * k)
				_poly([29, 6, 71, 6, 74, 54, 54, 54, 50, 30, 46, 54, 26, 54], col, line, k, o)
			_:
				draw_rect(Rect2(o + Vector2(25, 25) * k, Vector2(50, 50) * k), col)

	func _poly(pts: Array, fill: Color, edge: Color, k: float, o: Vector2) -> void:
		var pv := PackedVector2Array()
		for i in range(0, pts.size(), 2):
			pv.append(o + Vector2(pts[i], pts[i + 1]) * k)
		draw_colored_polygon(pv, fill)
		var loop := pv.duplicate()
		loop.append(pv[0])
		draw_polyline(loop, edge, 2.0, true)
