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
	Game.player.face_towards(Map.v3(at))


func _remove_customer() -> void:
	if _cust and is_instance_valid(_cust):
		_cust.queue_free()
	_cust = null


func _wave_off() -> void:
	if _cust and is_instance_valid(_cust) and _cust.has_method("play_once"):
		await _cust.play_once("wave")


## One customer panel. Returns "ok" when dressed, anything else when the player gives up.
func _serve(c: Dictionary, n: int, total: int) -> Variant:
	var frame: String = c["frame"]
	var eq: Dictionary = {}                           # slot -> garment
	var body := VBoxContainer.new()
	body.add_theme_constant_override("separation", 8)
	body.add_child(RP.lbl("%s (%d/%d)" % [c["nama"], n, total], "LabelBold"))
	body.add_child(RP.lbl("%s %s. Pilih pakaian yang sesuai." % [c["nama"], c["sebab"]], "LabelSmall"))
	# line of the customer's request, spoken through the dialogue box first
	await RP.say_lines([{"who": c["nama"], "text": "Assalamualaikum. Saya %s. Boleh tolong pilihkan pakaian?" % str(c["sebab"])}])

	# paper doll: head / top / bottom blocks in the chosen colours
	var doll := HBoxContainer.new()
	doll.alignment = BoxContainer.ALIGNMENT_CENTER
	doll.add_theme_constant_override("separation", 6)
	var d_head := RP.swatch(Color("d9a07a"), Vector2(36, 24))
	var d_top := RP.swatch(Color("dddddd"), Vector2(60, 44))
	var d_bot := RP.swatch(Color("dddddd"), Vector2(48, 44))
	for x: Control in [d_head, d_top, d_bot]:
		doll.add_child(x)
	body.add_child(doll)

	var btns: Dictionary = {}                         # garment id -> Button
	for s: Dictionary in W["SLOTS"]:
		var gs: Array = []
		for g: Dictionary in W["GARMENTS"]:
			if g["slot"] == s["id"] and (g["frames"] as Array).has(frame):
				gs.append(g)
		if gs.is_empty():
			continue
		body.add_child(RP.lbl(str(s["label"]), "LabelBold"))
		var fl := HFlowContainer.new()
		fl.add_theme_constant_override("h_separation", 8)
		fl.add_theme_constant_override("v_separation", 8)
		for g: Dictionary in gs:
			var b := UI.button(str(g["label"]), "primary")
			UI.style_choice(b, "")
			b.theme_type_variation = "ChoiceBtn"
			b.icon = null
			b.custom_minimum_size = Vector2(150, 48)
			b.pressed.connect(_toggle.bind(eq, g, frame, btns, doll, [d_head, d_top, d_bot], body))
			fl.add_child(b)
			btns[g["id"]] = b
		body.add_child(fl)
	var zones := HFlowContainer.new()
	var props := HFlowContainer.new()
	zones.name = "Zones"
	props.name = "Props"
	zones.add_theme_constant_override("h_separation", 6)
	props.add_theme_constant_override("h_separation", 6)
	body.add_child(zones)
	body.add_child(props)
	var msg := RP.lbl("", "LabelBold")
	msg.name = "Msg"
	body.add_child(msg)
	var row := HBoxContainer.new()
	row.alignment = BoxContainer.ALIGNMENT_END
	row.add_theme_constant_override("separation", 10)
	var quit := UI.button("Berhenti", "ghost", UI.panel_close.bind("quit"))
	var go := UI.button("Sudah Kemas", "sah", UI.panel_close.bind("ok"))
	go.name = "Go"
	go.disabled = true
	row.add_child(quit)
	row.add_child(go)
	body.set_meta("go", go)
	_refresh(eq, frame, btns, [d_head, d_top, d_bot], body)
	return await RP.panel({"title": "Pelanggan", "body": body, "footer": row, "buttons": [], "closable": false, "wide": true})


func _toggle(eq: Dictionary, g: Dictionary, frame: String, btns: Dictionary, _doll: Control, doll_parts: Array, body: Control) -> void:
	var slot: String = g["slot"]
	if eq.has(slot) and eq[slot]["id"] == g["id"]:
		eq.erase(slot)
	else:
		eq[slot] = g
	_refresh(eq, frame, btns, doll_parts, body)


func _refresh(eq: Dictionary, frame: String, btns: Dictionary, doll_parts: Array, body: Control) -> void:
	var j := RP.judge(frame, eq, W)
	(doll_parts[0] as ColorRect).color = RP.col(eq["kepala"]["warna"]) if eq.has("kepala") else Color("d9a07a")
	(doll_parts[1] as ColorRect).color = RP.col(eq["atas"]["warna"]) if eq.has("atas") else Color("dddddd")
	(doll_parts[2] as ColorRect).color = RP.col(eq["bawah"]["warna"]) if eq.has("bawah") else Color("dddddd")
	for gid: String in btns:
		var on := false
		for g: Dictionary in eq.values():
			if g["id"] == gid:
				on = true
		UI.style_choice(btns[gid], "sah" if on else "")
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


## The customer NPC wears what is picked (colours only).
func _dress_customer(eq: Dictionary, frame: String) -> void:
	if _cust == null or not is_instance_valid(_cust) or not _cust.has_method("apply_look"):
		return
	var look: Dictionary = (_cust.get("look") as Dictionary).duplicate()
	if eq.has("atas"):
		look["baju"] = RP.col(eq["atas"]["warna"])
	if eq.has("bawah"):
		look["seluar"] = RP.col(eq["bawah"]["warna"])
		look["kain"] = RP.col(eq["bawah"]["warna"])
	if eq.has("kepala"):
		look["headwear"] = "tudung" if frame == "perempuan" else "songkok"
		look["headwear_color"] = RP.col(eq["kepala"]["warna"])
	_cust.apply_look(look)


func stop() -> void:
	_running = false
	_remove_customer()
