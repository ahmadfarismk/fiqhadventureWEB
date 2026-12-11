extends Node
## KUIZ PERPUSTAKAAN (Kak Sofia): port of web/src/features/kuiz.js.
## A round = 5 MCQ + 2 Eja (letter tiles, NO text input: red line 4) + 1 Padan (match). Score = questions right at the FIRST try.
## Reward is mata only, never Syiling (red line 3), and fixed (red line 2): +MATA_BETUL per first-try right, +MATA_PENUH for a full
## round, once per bab per real day. Wrong = "Cuba lagi" in grey-blue, nothing lost (red line 6). Questions are the book's.
## Content: Data.table("ibadah_kuiz") BAB / BANK / ROUND / EJA_DECOYS / EJA_HINT_AFTER / MATA_*. State "kuiz" = {<bab>: {hari, best, bintang, kali}}.
## Presented as a quiz-show round: the child sits at the counter; the progress line shows "Soalan n / 8".

const C := preload("res://features/ibadah/common.gd")

var id := "kuiz"
var order := 56

const ABJAD := "ABCDEFGHIJKLMNOPRSTUWY"   # tile decoys: common Malay letters

var _bab: Array = []
var _bank: Dictionary = {}
var _round: Dictionary = {}
var _decoys := 3
var _hint_after := 2
var _mata_betul := 1
var _mata_penuh := 5
var _playing := false
var _lines: Dictionary = {}        # reaction lines {id: {who, text}} from voice_ibadah.json (ids reaksi.*)
var _rx := 0                       # rotates the reaction wording (cosmetic, deterministic: not a reward)
var _bab_i := 0                    # index of the bab being played; picks Ustaz Hakim / Ustazah Aminah
var _bab_ms := ""                  # the bab's page, used by the "Lihat m/s" hint
const GREYBLUE := Color(0.42, 0.53, 0.65)
var _cur: Dictionary = {}          # the question on screen now: {jenis, it, body} (read by the e2e test)


func setup() -> void:
	C.kuiz = self
	var d: Dictionary = Data.table("ibadah_kuiz")
	_bab = d.get("BAB", [])
	_bank = d.get("BANK", {})
	_round = d.get("ROUND", {"mcq": 5, "eja": 2, "padan": 1})
	_decoys = int(d.get("EJA_DECOYS", 3))
	_hint_after = int(d.get("EJA_HINT_AFTER", 2))
	_mata_betul = int(d.get("MATA_BETUL", 1))
	_mata_penuh = int(d.get("MATA_PENUH", 5))
	var vf := FileAccess.open("res://data/voice_ibadah.json", FileAccess.READ)
	if vf:
		var arr: Variant = JSON.parse_string(vf.get_as_text())
		for e in (arr if arr is Array else []):
			if str(e.get("id", "")).begins_with("reaksi."):
				_lines[str(e["id"])] = e
	var P: Vector2 = Map.POINTS["pustakaKaunter"]
	C.npc({"id": "kak_sofia", "at": P + Vector2(-2.5, 1.5), "name": "Kak Sofia", "look": "kak_sofia", "anim": "idle", "preset": "kak_sofia"})
	Game.interact.add({"id": "kuiz_kaunter", "at": P, "radius": 3.2, "label": "Kuiz Perpustakaan", "on_use": func(): await counter()})


## Kak Sofia's counter: Main Kuiz / Kamus Ibadah.
func counter() -> void:
	await UI.dialog([C.line("sofia_hello")])
	while true:
		var i := await UI.choice("Perpustakaan", "Apa kamu mahu buat?", ["Main Kuiz", "Kamus Ibadah", "Tutup"])
		if i == 0:
			await play()
		elif i == 1 and C.kamus != null:
			await C.kamus.call("open")
		else:
			break
	await UI.dialog([C.line("sofia_bye")])


## Ustaz reaction under an answer: neutral grey-blue, praise/encouragement only (red line 7), voice never blocks the quiz.
func _react(lbl: Label, id: String) -> void:
	var e: Dictionary = _lines.get(id, {})
	if e.is_empty():
		return
	var who := "Ustazah Aminah" if _bab_i % 2 == 1 else "Ustaz Hakim"
	lbl.text = "%s: %s" % [who, str(e["text"])]
	lbl.add_theme_color_override("font_color", GREYBLUE)
	AudioBus.voice(id, str(e["text"]))


func _reaksi_id(ok: bool) -> String:
	_rx += 1
	return "reaksi.betul.%d" % (1 + _rx % 4) if ok else "reaksi.cuba.%d" % (1 + _rx % 3)


func _rec(bab: String) -> Dictionary:
	return State.get_v("kuiz").get(bab, {})


func play() -> void:
	if _playing:
		return
	_playing = true
	Clock.pause("kuiz")
	Game.player.freeze()
	Game.player.set_seated(true)
	while true:
		var b := await _picker()
		if b == "":
			break
		await _play_round(b)
	Game.player.set_seated(false)
	Game.player.unfreeze()
	Clock.resume("kuiz")
	_playing = false


func _picker() -> String:
	var body := VBoxContainer.new()
	body.add_theme_constant_override("separation", 8)
	body.add_child(C.label("Pilih bab. Setiap bab ada soalan daripada buku.", "LabelBold"))
	var g := GridContainer.new()
	g.columns = 3 if UI.viewport_size().x >= 700.0 else 2
	g.add_theme_constant_override("h_separation", 8)
	g.add_theme_constant_override("v_separation", 8)
	body.add_child(g)
	for b: Dictionary in _bab:
		var rec := _rec(str(b["id"]))
		var star := "%d / 3 bintang" % int(rec.get("bintang", 0)) if rec.has("bintang") else "belum main"
		var c := Button.new()
		c.theme_type_variation = "ChoiceSah" if rec.get("kali", 0) else "ChoiceBtn"
		c.text = "%s\nm/s %s  ·  %s" % [str(b["nama"]), str(b["ms"]), star]
		c.focus_mode = Control.FOCUS_NONE
		c.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		c.custom_minimum_size = Vector2(0, 60 if UI.viewport_size().y < 560.0 else 76)  # phones: more chapters in view
		c.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var bid := str(b["id"])
		c.pressed.connect(func():
			AudioBus.sfx("klik")
			UI.panel_close(bid))
		g.add_child(c)
	var r: Variant = await UI.panel({"title": "Kuiz Perpustakaan", "body": body, "wide": true, "buttons": [{"label": "Tutup", "value": null, "kind": "ghost"}]})
	return "" if r == null else str(r)


# ---------------------------------------------------------------- building a round

func _pool(bab: String, kind: String) -> Array:
	var out: Array = []
	for k: String in _bank:
		if bab == "campuran" or k == bab:
			out.append_array(_bank[k].get(kind, []))
	return out


## n distinct items; key_idx = index of the field that must differ (so no two questions share an answer).
func _draw(list: Array, n: int, key_idx: int) -> Array:
	var out: Array = []
	var seen: Dictionary = {}
	for it: Array in C.shuffled(list):
		if out.size() >= n:
			break
		if key_idx >= 0:
			var k := str(it[key_idx])
			if seen.has(k):
				continue
			seen[k] = true
		out.append(it)
	return out


func _build_round(bab: String) -> Array:
	var items: Array = []
	for it in _draw(_pool(bab, "mcq"), int(_round["mcq"]), 0):
		items.append({"jenis": "mcq", "it": it})
	for it in _draw(_pool(bab, "eja"), int(_round["eja"]), 1):
		items.append({"jenis": "eja", "it": it})
	for it in _draw(_pool(bab, "padan"), int(_round["padan"]), -1):
		items.append({"jenis": "padan", "it": it})
	return C.shuffled(items)


func _bintang(betul: int, jumlah: int) -> int:
	var f := float(betul) / maxf(jumlah, 1.0)
	return 3 if f >= 1.0 else (2 if f >= 0.75 else (1 if f >= 0.5 else 0))


func _play_round(bab_id: String) -> void:
	var bab: Dictionary = {}
	for b: Dictionary in _bab:
		if b["id"] == bab_id:
			bab = b
	_bab_i = _bab.find(bab)
	_bab_ms = str(bab.get("ms", ""))
	var items := _build_round(bab_id)
	var body := C.flow_body(340.0)
	var f := C.Flow.new()
	C.show_panel({"title": str(bab["nama"]), "body": body, "buttons": [], "wide": true, "closable": true}, f)
	var betul := 0
	for i in items.size():
		C.clear(body)
		var jenis: String = items[i]["jenis"]
		var it: Array = items[i]["it"]
		_cur = {"jenis": jenis, "it": it, "body": body, "n": i}
		var tag := "Pilih jawapan" if jenis == "mcq" else ("Eja jawapan" if jenis == "eja" else "Padankan")
		body.add_child(C.label("Kak Sofia  ·  %s  ·  Soalan %d / %d" % [tag, i + 1, items.size()], "LabelTeal"))
		match jenis:
			"mcq": _mcq(body, it, f)
			"eja": _eja(body, it, f)
			_: _padan(body, it, f)
		var first: Variant = await f.wait()
		if f.aborted:
			return
		if first == true:
			betul += 1
		await get_tree().create_timer(0.35).timeout
	var res := _finish(bab_id, betul, items.size())
	C.clear(body)
	AudioBus.sfx("kad")
	body.add_child(C.label(str(bab["nama"]), "LabelBold"))
	# Drawn, not ★/☆ text: neither game font has those glyphs and the web build has no system font to fall back on.
	var stars := Control.new()
	stars.custom_minimum_size = Vector2(0, 48)
	var got := int(res["bintang"])
	stars.draw.connect(func():
		var gold := Color(0.95, 0.76, 0.2)
		for i in 3:
			var c := Vector2(stars.size.x * 0.5 + (i - 1) * 46.0, 24.0)
			var pts := PackedVector2Array()
			for k in 10:
				var r := 20.0 if k % 2 == 0 else 8.5
				var ang := -PI * 0.5 + k * PI / 5.0
				pts.append(c + Vector2(cos(ang), sin(ang)) * r)
			if i < got:
				stars.draw_colored_polygon(pts, gold)
			pts.append(pts[0])
			stars.draw_polyline(pts, gold.darkened(0.25), 2.0, true))
	body.add_child(stars)
	body.add_child(C.label("%d / 3 bintang" % res["bintang"], "LabelTeal"))
	body.add_child(C.label("%d / %d betul pada cubaan pertama" % [betul, items.size()]))
	body.add_child(C.label("+%d mata" % res["mata"] if res["mata"] > 0 else "Latihan", "LabelTeal"))
	if res["sudah"]:
		body.add_child(C.label("Mata bab ini sudah diambil hari ini. Cuba bab lain atau datang esok!", "LabelSmall"))
	body.add_child(C.label("Skor terbaik: %d / %d" % [res["best"], items.size()], "LabelSmall"))
	if res["baru"]:
		var ban := C.label("Rekod terbaik baharu!", "LabelBold")
		ban.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		ban.add_theme_color_override("font_color", Color(0.95, 0.76, 0.2))
		body.add_child(ban)
		ban.pivot_offset = Vector2(120, 12)
		ban.scale = Vector2(0.6, 0.6)
		var tw := ban.create_tween()
		tw.tween_property(ban, "scale", Vector2(1.15, 1.15), 0.18)
		tw.tween_property(ban, "scale", Vector2.ONE, 0.12)
		var rk := C.label("", "LabelSmall")
		body.add_child(rk)
		_react(rk, "reaksi.rekod")
	body.add_child(UI.button("Teruskan", "sah", func(): UI.panel_close(true)))
	await f.wait()


# ---------------------------------------------------------------- question kinds: send true when right at the FIRST try

func _mcq(body: VBoxContainer, it: Array, f: C.Flow) -> void:
	var soalan := str(it[0])
	body.add_child(C.label(soalan, "LabelBold"))
	if it.size() > 4 and str(it[4]) != "":
		body.add_child(C.label("m/s %s" % str(it[4]), "LabelSmall"))
	var hint := C.label("", "LabelSmall")
	var st := {"first": null, "done": false, "salah": 0}
	var chip := C.label("", "LabelSmall")
	chip.add_theme_color_override("font_color", GREYBLUE)
	var opts: Array = C.shuffled([[it[1], true], [it[2], false], [it[3], false]])
	# phones in landscape: the three answers side by side, so they all fit without scrolling (Daniel)
	var holder: Container = body
	if UI.viewport_size().y < 560.0:
		var g := GridContainer.new()
		g.columns = 3
		g.add_theme_constant_override("h_separation", 8)
		g.add_theme_constant_override("v_separation", 8)
		body.add_child(g)
		holder = g
	for n in opts.size():
		var b := Button.new()
		b.text = "%s   %s" % ["ABC"[n], str(opts[n][0])]
		b.theme_type_variation = "ChoiceBtn"
		b.focus_mode = Control.FOCUS_NONE
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		b.custom_minimum_size = Vector2(0, 64 if holder != body else 52)
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var ok: bool = opts[n][1]
		b.pressed.connect(func():
			if st["done"]:
				return
			if st["first"] == null:
				st["first"] = ok
			if ok:
				st["done"] = true
				AudioBus.sfx("betul")
				UI.style_choice(b, "sah")
				_react(hint, _reaksi_id(true))
				get_tree().create_timer(0.5).timeout.connect(func(): f.send(st["first"]))
			else:
				C.wrong_flash(b)
				_react(hint, _reaksi_id(false))
				st["salah"] += 1
				if st["salah"] >= 2:   # page hint: neutral, nothing lost
					var pg := str(it[4]) if it.size() > 4 and str(it[4]) != "" else _bab_ms
					if pg != "":
						chip.text = "Lihat m/s %s" % pg)
		holder.add_child(b)
	body.add_child(hint)
	body.add_child(chip)


func _eja(body: VBoxContainer, it: Array, f: C.Flow) -> void:
	var word := ""
	for ch in str(it[1]).to_upper():
		if ch >= "A" and ch <= "Z":
			word += ch
	var tiles: Array = []
	for ch in word:
		tiles.append(ch)
	for n in _decoys:
		tiles.append(ABJAD[randi() % ABJAD.length()])
	tiles = C.shuffled(tiles)
	body.add_child(C.label(str(it[0]), "LabelBold"))
	if it.size() > 2 and str(it[2]) != "":
		body.add_child(C.label("m/s %s" % str(it[2]), "LabelSmall"))
	var slots := HBoxContainer.new()
	slots.alignment = BoxContainer.ALIGNMENT_CENTER
	slots.add_theme_constant_override("separation", 6)
	body.add_child(slots)
	var tray := HFlowContainer.new()
	tray.alignment = FlowContainer.ALIGNMENT_CENTER
	tray.add_theme_constant_override("h_separation", 8)
	tray.add_theme_constant_override("v_separation", 8)
	body.add_child(tray)
	var hint := C.label("", "LabelSmall")
	body.add_child(hint)
	var st := {"typed": [], "salah": 0, "first": null, "hint_n": 0, "busy": false}
	var btns: Array = []
	var draw := func() -> void:
		C.clear(slots)
		for k in word.length():
			var ch := ""
			var style := ""
			if k < st["typed"].size():
				ch = str(tiles[st["typed"][k]])
				style = "sah"
			elif k < st["hint_n"]:
				ch = word[k]
			var sl := Button.new()
			sl.text = ch
			sl.disabled = true
			sl.theme_type_variation = "ChoiceSah" if style == "sah" else "ChoiceBtn"
			sl.custom_minimum_size = Vector2(46, 52)
			slots.add_child(sl)
	var add := func(idx: int) -> void:
		if st["busy"] or st["typed"].size() >= word.length():
			return
		st["typed"].append(idx)
		(btns[idx] as Button).disabled = true
		AudioBus.sfx("klik")
		(st["draw"] as Callable).call()
		if st["typed"].size() < word.length():
			return
		var said := ""
		for k: int in st["typed"]:
			said += str(tiles[k])
		if st["first"] == null:
			st["first"] = said == word
		st["busy"] = true
		if said == word:
			AudioBus.sfx("betul")
			_react(hint, _reaksi_id(true))
			get_tree().create_timer(0.6).timeout.connect(func(): f.send(st["first"]))
			return
		st["salah"] += 1
		AudioBus.sfx("salah")
		_react(hint, _reaksi_id(false))
		if st["salah"] >= _hint_after:
			st["hint_n"] = mini(st["salah"] - _hint_after + 1, word.length() - 1)
		get_tree().create_timer(0.5).timeout.connect(func():
			st["typed"] = []
			st["busy"] = false
			for bt: Button in btns:
				bt.disabled = false
			(st["draw"] as Callable).call())
	st["draw"] = draw
	for n in tiles.size():
		var b := Button.new()
		b.text = str(tiles[n])
		b.theme_type_variation = "ChoiceBtn"
		b.focus_mode = Control.FOCUS_NONE
		b.custom_minimum_size = Vector2(56, 56)
		b.pressed.connect(func(): add.call(n))
		tray.add_child(b)
		btns.append(b)
	var undo := UI.button("Padam", "ghost", func():
		if st["busy"] or st["typed"].is_empty():
			return
		var last: int = st["typed"].pop_back()
		(btns[last] as Button).disabled = false
		(st["draw"] as Callable).call())
	body.add_child(undo)
	draw.call()


func _padan(body: VBoxContainer, it: Array, f: C.Flow) -> void:
	var tajuk := str(it[0])
	var pairs: Array = it.slice(2)
	body.add_child(C.label("%s: padankan kiri dengan kanan" % tajuk, "LabelBold"))
	if str(it[1]) != "":
		body.add_child(C.label("m/s %s" % str(it[1]), "LabelSmall"))
	var cols := HBoxContainer.new()
	cols.add_theme_constant_override("separation", 12)
	body.add_child(cols)
	var L := VBoxContainer.new()
	var R := VBoxContainer.new()
	for v: VBoxContainer in [L, R]:
		v.add_theme_constant_override("separation", 8)
		v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		cols.add_child(v)
	var hint := C.label("", "LabelSmall")
	body.add_child(hint)
	var st := {"sel": -1, "sel_btn": null, "salah": 0, "done": 0}
	var make := func(box: VBoxContainer, text: String, p: int, left: bool) -> void:
		var b := Button.new()
		b.text = text
		b.theme_type_variation = "ChoiceBtn"
		b.focus_mode = Control.FOCUS_NONE
		b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		b.custom_minimum_size = Vector2(0, 52)
		b.pressed.connect(func():
			if b.disabled:
				return
			if left:
				if st["sel_btn"] != null and is_instance_valid(st["sel_btn"]):
					UI.style_choice(st["sel_btn"], "")
				st["sel"] = p
				st["sel_btn"] = b
				b.theme_type_variation = "BtnGold"
				AudioBus.sfx("klik")
				return
			if st["sel"] < 0:
				hint.text = "Pilih yang kiri dahulu"
				return
			if st["sel"] == p:
				AudioBus.sfx("betul")
				(st["sel_btn"] as Button).disabled = true
				UI.style_choice(st["sel_btn"], "sah")
				b.disabled = true
				UI.style_choice(b, "sah")
				st["sel"] = -1
				st["sel_btn"] = null
				_react(hint, _reaksi_id(true))
				st["done"] += 1
				if st["done"] == pairs.size():
					get_tree().create_timer(0.6).timeout.connect(func(): f.send(st["salah"] == 0))
			else:
				st["salah"] += 1
				C.wrong_flash(b)
				_react(hint, _reaksi_id(false)))
		box.add_child(b)
	var li: Array = []
	var ri: Array = []
	for n in pairs.size():
		li.append(n)
		ri.append(n)
	for n: int in C.shuffled(li):
		make.call(L, str(pairs[n][0]), n, true)
	for n: int in C.shuffled(ri):
		make.call(R, str(pairs[n][1]), n, false)


## Points once per bab per real day; keep the best (KuizService.tamat).
func _finish(bab_id: String, betul: int, jumlah: int) -> Dictionary:
	var r := _rec(bab_id).duplicate()
	var sudah: bool = r.get("hari", "") == C.today_key()
	var mata := 0
	if not sudah:
		mata = betul * _mata_betul + (_mata_penuh if betul == jumlah else 0)
		r["hari"] = C.today_key()
	var baru: bool = betul > int(r.get("best", -1))
	var b := _bintang(betul, jumlah)
	r["best"] = maxi(int(r.get("best", 0)), betul)
	r["bintang"] = maxi(int(r.get("bintang", 0)), b)
	r["kali"] = int(r.get("kali", 0)) + 1
	State.update("kuiz", func(k): k[bab_id] = r)
	if mata > 0:
		State.add_mata(mata, "kuiz")
	Bus.emit_event("kuiz_selesai", {"bab": bab_id, "betul": betul, "jumlah": jumlah, "bintang": b, "mata": mata})
	return {"bintang": b, "mata": mata, "sudah": sudah, "baru": baru, "best": int(r["best"])}
