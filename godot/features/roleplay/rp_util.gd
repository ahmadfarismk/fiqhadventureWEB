extends RefCounted
## Shared helpers for the roleplay group (G-006). Every roleplay feature does
##   const RP := preload("res://features/roleplay/rp_util.gd")
## and calls the static functions below. Nothing here is a node; it only builds nodes for the callers.
##
## Contents: feature registry (RP.reg), colour helpers, dialogue lines (voice_roleplay.json), clock-pausing
## panels, NPC presets, 3D sign posts, generated app icons, list rows, and the pure job maths + garment judge
## (those two are unit-checked by RP.selftest(), run from telefon.gd when `-- --selftest` is passed).

## Features register themselves here so they can reach each other: RP.reg["kedai"].apply()
static var reg: Dictionary = {}
static var _lines: Dictionary = {}
static var _icons: Dictionary = {}

const TEAL := Color("186A72")
const NAVY := Color("0E1A33")
const GOLD := Color("E0A03C")
const SAH := Color("2C8F5F")
const BATAL := Color("7A879B")
const CREAM := Color("F4EFE4")


# ------------------------------------------------------------------ colours

## 0xRRGGBB int (JSON gives floats) -> Color.
static func col(n: Variant) -> Color:
	var v := int(n)
	return Color8((v >> 16) & 255, (v >> 8) & 255, v & 255)


# ------------------------------------------------------------------ dialogue

static func _line_table() -> Dictionary:
	if _lines.is_empty():
		for e: Dictionary in Data.table("voice_roleplay"):
			_lines[str(e["id"])] = e
		var old: Dictionary = Data.table("roleplay_lines").get("LINES", {})
		for k: String in old:
			if not _lines.has(k):
				_lines[k] = {"id": k, "who": old[k]["who"], "text": old[k]["text"]}
	return _lines


## Dialogue by line ids (voice_roleplay.json / roleplay_lines.json). The clock is paused while it shows.
static func say(ids: Array) -> void:
	var t := _line_table()
	var arr: Array = []
	for id: String in ids:
		if t.has(id):
			arr.append({"who": t[id]["who"], "text": t[id]["text"], "voice": id})
	if arr.is_empty():
		return
	Clock.pause("rp_say")
	await UI.dialog(arr)
	Clock.resume("rp_say")


## Dialogue for lines built at run time (customer requests ...). Each entry {who, text, voice?}.
static func say_lines(arr: Array) -> void:
	Clock.pause("rp_say")
	await UI.dialog(arr)
	Clock.resume("rp_say")


## UI.panel that also pauses the game clock while it is open.
static func panel(o: Dictionary) -> Variant:
	Clock.pause("rp_panel")
	var r: Variant = await UI.panel(o)
	Clock.resume("rp_panel")
	return r


# ------------------------------------------------------------------ NPCs

## NPC looks are Avatar.PRESETS ids (the character look sheet, spec section 7): "mak", "pak_long", "abang_faiz",
## "kak_sofia", "extra_1" (man), "extra_2" (woman) ... pass cfg.preset and it is forwarded as the look.
const CUSTOMER_PRESET := {"lelaki": "extra_1", "perempuan": "extra_2"}


## Get or create an NPC through Game.world.npc. If another agent already placed a node with this id
## (cerita builds the same cast), that node is reused so there are never two Pak Long Karims.
## cfg {id, name, at: Vector2, face (yaw, radians), preset (Avatar.PRESETS id), anim}
static func npc(cfg: Dictionary) -> Node3D:
	var w := Game.world
	if w == null:
		return null
	var ex := w.get_node_or_null(NodePath(str(cfg["id"])))
	if ex is Node3D:
		return ex
	var c := cfg.duplicate()
	if c.has("preset") and not c.has("look"):
		c["look"] = c["preset"]
	var a: Node3D = w.npc(c)
	if a and c.has("face"):
		a.rotation.y = float(c["face"])
	return a


# ------------------------------------------------------------------ 3D bits

static func label3d(text: String, size := 0.0055) -> Label3D:
	var l := Label3D.new()
	l.text = text
	l.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	l.no_depth_test = false  # G-009: true made labels show through walls (double 'Mak')
	l.pixel_size = size
	l.font_size = 48
	l.outline_size = 12
	l.outline_modulate = NAVY
	l.render_priority = 10
	return l


static func mat(c: Color, unshaded := false) -> StandardMaterial3D:
	if not unshaded:
		return preload("res://world/batch.gd").lit(c)  # shared lit shader; see Batch.lit
	var m := StandardMaterial3D.new()
	m.albedo_color = c
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	return m


static func box_mesh(parent: Node3D, size: Vector3, c: Color, pos: Vector3) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = size
	mi.mesh = bm
	mi.material_override = mat(c)
	mi.position = pos
	parent.add_child(mi)
	return mi


## Pole + coloured disc + floating label at a ground point. Returns the Node3D (add to Game.world).
static func sign_post(at: Vector2, text: String, colour: Color, h := 1.6) -> Node3D:
	var g := Node3D.new()
	g.position = Vector3(at.x, Game.world.ground_at(at.x, at.y), at.y)
	var pole := MeshInstance3D.new()
	var cm := CylinderMesh.new()
	cm.top_radius = 0.05
	cm.bottom_radius = 0.06
	cm.height = h
	pole.mesh = cm
	pole.material_override = mat(Color("8A6A43"))
	pole.position.y = h / 2.0
	g.add_child(pole)
	var disc := MeshInstance3D.new()
	var dm := CylinderMesh.new()
	dm.top_radius = 0.5
	dm.bottom_radius = 0.5
	dm.height = 0.05
	disc.mesh = dm
	disc.material_override = mat(colour)
	disc.position.y = 0.03
	g.add_child(disc)
	var l := label3d(text)
	l.position.y = h + 0.3
	g.add_child(l)
	Game.world.add_child(g)
	return g


# ------------------------------------------------------------------ icons (the font has no emoji)

## App icon: a String key (res://assets/img/<key>.webp) or a generated one: telefon | harian | tetapan | latihan.
static func icon(key: String) -> Texture2D:
	if key in ["telefon", "harian", "tetapan", "latihan"]:
		return _gen_icon(key)
	var own := "res://assets/roleplay/%s.png" % key      # static copies: some app_*.webp fail to import (valid=false)
	if ResourceLoader.exists(own):
		return load(own) as Texture2D
	return UI.tex(key)


## White line-art icon on a teal tile, for rows on cream panels (the bare icon is near-invisible there).
static func icon_tile(key: String) -> Control:
	var p := PanelContainer.new()
	p.theme_type_variation = "ChipTeal"
	var tr := TextureRect.new()
	tr.texture = icon(key)
	tr.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	tr.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	tr.custom_minimum_size = Vector2(48, 48)
	p.add_child(tr)
	return p


static func _gen_icon(kind: String) -> Texture2D:
	if _icons.has(kind):
		return _icons[kind]
	const S := 96
	var img := Image.create(S, S, false, Image.FORMAT_RGBA8)
	var bg: Color = {"telefon": NAVY, "harian": TEAL, "tetapan": Color("5B6B84"), "latihan": Color("C9772E")}[kind]
	for y in S:
		for x in S:
			var dx := maxf(absf(x - 47.5) - 28.0, 0.0)
			var dy := maxf(absf(y - 47.5) - 28.0, 0.0)
			if sqrt(dx * dx + dy * dy) <= 20.0:
				img.set_pixel(x, y, bg)
	match kind:
		"telefon":
			img.fill_rect(Rect2i(30, 14, 36, 68), CREAM)
			img.fill_rect(Rect2i(34, 22, 28, 46), NAVY.lightened(0.25))
			img.fill_rect(Rect2i(42, 72, 12, 5), GOLD)
		"harian":
			img.fill_rect(Rect2i(20, 22, 56, 54), CREAM)
			img.fill_rect(Rect2i(20, 22, 56, 14), GOLD)
			for r in 2:
				for c in 3:
					img.fill_rect(Rect2i(27 + c * 17, 44 + r * 14, 10, 8), TEAL if (r * 3 + c) != 4 else SAH)
		"tetapan":
			for y in S:
				for x in S:
					var d := Vector2(x - 47.5, y - 47.5)
					var ang := fposmod(atan2(d.y, d.x), TAU / 8.0)
					var teeth := absf(ang - TAU / 16.0) < 0.28
					if (d.length() < 22.0 and d.length() > 9.0) or (teeth and d.length() < 31.0 and d.length() > 18.0):
						img.set_pixel(x, y, CREAM)
		"latihan":   # worksheet: three lines, each with a tick box (no app_latihan art yet)
			img.fill_rect(Rect2i(24, 16, 48, 64), CREAM)
			for r in 3:
				var y0 := 26 + r * 17
				img.fill_rect(Rect2i(31, y0, 10, 10), TEAL)
				img.fill_rect(Rect2i(46, y0 + 3, 20, 4), NAVY.lightened(0.35))
				if r < 2:
					img.fill_rect(Rect2i(33, y0 + 2, 6, 6), CREAM)
	var t := ImageTexture.create_from_image(img)
	_icons[kind] = t
	return t


# ------------------------------------------------------------------ small widgets

static func lbl(text: String, variation := "", wrap := true) -> Label:
	var l := Label.new()
	l.text = text
	if variation != "":
		l.theme_type_variation = variation
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART if wrap else TextServer.AUTOWRAP_OFF
	return l


static func swatch(c: Color, size := Vector2(36, 36)) -> ColorRect:
	var r := ColorRect.new()
	r.color = c
	r.custom_minimum_size = size
	r.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	return r


## A white list row: [icon] title / sub .... [action]. icon and action may be null.
static func row(ico: Control, title: String, sub: String, action: Control) -> PanelContainer:
	var p := PanelContainer.new()
	p.theme_type_variation = "ArabBox"
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 12)
	p.add_child(h)
	if ico:
		h.add_child(ico)
	var v := VBoxContainer.new()
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	v.add_theme_constant_override("separation", 2)
	v.add_child(lbl(title, "LabelBold"))
	if sub != "":
		v.add_child(lbl(sub, "LabelSmall"))
	h.add_child(v)
	if action:
		action.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		h.add_child(action)
	return p


## Bar for progress rows (0..1).
static func bar(frac: float) -> ProgressBar:
	var b := ProgressBar.new()
	b.min_value = 0.0
	b.max_value = 1.0
	b.value = clampf(frac, 0.0, 1.0)
	b.show_percentage = false
	b.custom_minimum_size = Vector2(0, 12)
	return b


## Plain white tag chip used for "ok / not yet" property lists.
static func tag(text: String, ok: bool) -> PanelContainer:
	var p := UI.chip(text, "teal" if ok else "")
	return p


# ------------------------------------------------------------------ job maths (red line 2: fixed formulas only)

## J = one entry of roleplay_jobs.JOBS. Returns {level, title, mult, shifts, next (Dictionary or {})}.
static func job_level(J: Dictionary, shifts: int) -> Dictionary:
	var lv := 1
	var levels: Array = J["levels"]
	for i in levels.size():
		if shifts >= int(levels[i]["shifts"]):
			lv = i + 1
	var cur: Dictionary = levels[lv - 1]
	return {"level": lv, "title": cur["title"], "mult": float(cur["mult"]), "shifts": int(cur["shifts"]),
		"next": levels[lv] if lv < levels.size() else {}}


## pay = floor(base * done/total * levelMult + 0.5). Deterministic. No bonus, no chance.
static func pay_for(J: Dictionary, shifts: int, done: int, total: int) -> int:
	var frac := clampf(float(done) / float(maxi(1, total)), 0.0, 1.0)
	return floori(float(J["pay"]) * frac * float(job_level(J, shifts)["mult"]) + 0.5)


## Port of DuniaConfig.judge. equipped = {slot: garment Dictionary}. -> {covered, missing, unmet, message, done}
static func judge(frame: String, equipped: Dictionary, W: Dictionary) -> Dictionary:
	var zones: Array = W["ZONES"].get(frame, [])
	var need_props: bool = W["REQUIRE_PROPERTIES"].get(frame, false)
	var msgs: Dictionary = W["MESSAGES"]
	var covered: Dictionary = {}
	var unmet: Dictionary = {}
	var message := ""
	for g: Dictionary in equipped.values():
		var clean: bool = (g["fails"] as Array).is_empty()
		for z: String in g["covers"]:
			covered[z] = ("fail" if covered.get(z, "") == "fail" else "ok") if clean else "fail"
		for p: String in g["fails"]:
			if not unmet.has(p):
				unmet[p] = true
				if need_props and message == "":
					message = str(msgs.get(p, ""))
	var bare := ""
	for s: String in W["REQUIRED_SLOTS"]:
		if not equipped.has(s) and bare == "":
			bare = s
	if bare != "":
		message = str(W["SLOT_PROMPT"][bare])
	var missing: Array = []
	for z: Dictionary in zones:
		if not covered.has(z["id"]):
			missing.append(z)
	if message == "" and not missing.is_empty():
		message = str(msgs["uncovered"]).replace("%s", str(missing[0]["label"]).to_lower())
	var done: bool = missing.is_empty() and not covered.values().has("fail") and bare == ""
	if need_props:
		for p: Dictionary in W["PROPERTIES"]:
			if unmet.has(p["id"]):
				done = false
	return {"covered": covered, "missing": missing, "unmet": unmet, "message": str(msgs["ready"]) if done else message, "done": done}


## Unit checks for the maths above. Prints one line; asserts via push_error so a failure shows in the headless run.
static func selftest() -> bool:
	var jobs: Dictionary = Data.table("roleplay_jobs")
	var J: Dictionary = jobs["JOBS"]
	var ok := true
	var cases := [["sapu", 0, 40, 40, 25], ["sapu", 0, 20, 40, 13], ["sapu", 5, 40, 40, 28], ["pustaka", 0, 8, 8, 30],
		["pustaka", 12, 8, 8, 36], ["baju", 0, 3, 3, 35], ["baju", 35, 3, 3, 53], ["sapu", 0, 0, 40, 0]]
	for c: Array in cases:
		var got := pay_for(J[c[0]], c[1], c[2], c[3])
		if got != c[4]:
			push_error("roleplay selftest: pay %s shifts=%d %d/%d = %d, expected %d" % [c[0], c[1], c[2], c[3], got, c[4]])
			ok = false
	var lv := job_level(J["sapu"], 22)
	if lv["level"] != 4 or lv["title"] != "Penyelia Kebersihan":
		push_error("roleplay selftest: job_level")
		ok = false
	var W: Dictionary = jobs["WARDROBE"]
	var by := {}
	for g: Dictionary in W["GARMENTS"]:
		by[g["id"]] = g
	var good_m := judge("lelaki", {"atas": by["kemeja_longgar"], "bawah": by["seluar_panjang"]}, W)
	var bad_m := judge("lelaki", {"atas": by["kemeja_longgar"], "bawah": by["seluar_pendek"]}, W)
	var good_f := judge("perempuan", {"kepala": by["tudung_labuh"], "atas": by["baju_kurung"], "bawah": by["kain_labuh"]}, W)
	var bad_f := judge("perempuan", {"kepala": by["tudung_labuh"], "atas": by["baju_ketat"], "bawah": by["kain_labuh"]}, W)
	if not good_m["done"] or bad_m["done"] or not good_f["done"] or bad_f["done"]:
		push_error("roleplay selftest: judge")
		ok = false
	print("[roleplay] selftest ", "ok" if ok else "FAILED")
	return ok
