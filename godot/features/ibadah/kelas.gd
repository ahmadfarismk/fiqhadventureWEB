extends Node
## KELAS (G-005): a lesson that feels like a class, not a text dump. Port of web/src/features/kelas.js.
## The child enters the classroom at Map.POINTS.kelasPapan, sits at a desk (Player.set_seated), the camera looks at the board and the
## Ustaz (Ustaz Hakim, or Ustazah Aminah for a girl player) talks. Each slide = ONE point of the lesson, with its picture on the left.
## A check comes at least every 3 slides, then the lesson's own quiz / gate (hold to stamp) / sort (drag a card to a bin) / order.
## Wrong answers are neutral: grey-blue, soft 'salah', "Cuba lagi", nothing lost (red line 6). Kad Ilmu cards are fixed per lesson
## (the data's `awards`, red line 2). Mata: once per lesson, MATA_PELAJARAN (my own fixed number, carried from the web build).
##
## Content: Data.table("ibadah_kelas") LESSONS / HEADING (verbatim), ibadah_gambar COVER / PEL (pictures), ibadah_kad (cards).
## Slides render in a UI board panel over the 3D classroom. If the world later offers world.papan_node() a SubViewport mirror can be
## added (see report); this file only reads world.kelas_nodes() {seat, board} when it exists.
## G-016: lessons over LONG_LESSON slides are split into parts (chapters) at existing segment boundaries (nothing reordered or edited).
## Between parts a "Rehat" screen offers Teruskan / Simpan & keluar; State kelas[lid].bahagian = parts finished (resumable from the picker).
## Mata + cards are unchanged: mata once at the very end (_finish), cards as before. No extra reward per part.
## Right/wrong answers get an Ustaz reaction (voice ids reaksi.betul.1-4 / reaksi.cuba.1-3 from voice_ibadah.json, fallback text here).
## Public: open_board() (picker), run_lesson(id, speaker := "", staged := true). Event: Bus "kelas_selesai" {lessonId, first}.

const C := preload("res://features/ibadah/common.gd")
const TB := preload("res://ui/theme_builder.gd")
const Pad := preload("res://features/ibadah/gesture_pad.gd")
const DragCard := preload("res://features/ibadah/drag_card.gd")
const DropBin := preload("res://features/ibadah/drop_bin.gd")

var id := "kelas"
var order := 55

const MATA_PELAJARAN := 5
const VENUE := {"kelas": "Di kelas", "ceramah": "Ceramah", "jeti": "Cerita musafir", "pustaka": "Perpustakaan"}
const CHECK_EVERY := 3

signal _go(d: Dictionary)

var _lessons: Array = []
var _by_id: Dictionary = {}
var _heading: Dictionary = {}
var _cover: Dictionary = {}
var _pel: Dictionary = {}
var _cards: Dictionary = {}
var _all_texts: Dictionary = {}     # lesson id -> Array of plain slide texts (for attention-check decoys)
var _hakim: Node3D
var _aminah: Node3D
var _running := false
var _aborted := false
var _teacher: Node3D = null
var _talk_token := 0
var _earned: Array = []
# overlay
var _ov: Control
var _board: PanelContainer
var _head_who: Label
var _head_tag: Label
var _head_prog: Label
var _content: VBoxContainer
var _staged := true
var _cam_target := Vector3.ZERO
var _cam_flip := false
var _cur: Dictionary = {}          # the item on the board now (read by the e2e test)
var _plans: Dictionary = {}        # lesson id -> {items, parts: [[lo, hi), ...]} (G-016)
var _part_lo := 0
var _part_hi := 0
var _part_i := 0
var _part_n := 1
var _page := ""                    # page ref of the running lesson, for the "Lihat m/s N" hint
var _vo: Dictionary = {}           # voice id -> text, lazily read from voice_ibadah.json

const LONG_LESSON := 25            # more slides than this -> chapters
const PART_SIZE := 16.0            # aim for ~this many slides per part
const REAKSI_BETUL := ["Betul, bagus!", "Tepat sekali!", "Pandai!", "Syabas, teruskan!"]
const REAKSI_CUBA := ["Cuba lagi, ya.", "Hampir. Fikir sekali lagi.", "Tidak mengapa, cuba lagi."]


func setup() -> void:
	C.kelas = self
	var d: Dictionary = Data.table("ibadah_kelas")
	_lessons = d.get("LESSONS", [])
	_heading = d.get("HEADING", {})
	var g: Dictionary = Data.table("ibadah_gambar")
	_cover = g.get("COVER", {})
	_pel = g.get("PEL", {})
	for c: Dictionary in Data.table("ibadah_kad").get("CARDS", []):
		_cards[str(c["id"])] = c
	for l: Dictionary in _lessons:
		_by_id[str(l["id"])] = l
		var texts: Array = []
		for seg: Dictionary in l["segments"]:
			if seg["kind"] == "read":
				for s: Dictionary in _steps(seg, l):
					if not s.get("sensitive", false) and not s.has("dalil") and str(s["text"]).length() > 8:
						texts.append(str(s["text"]))
		_all_texts[str(l["id"])] = texts
	_hakim = C.npc({"id": "ustaz_hakim", "at": _stand_at(-3.0), "name": "Ustaz Hakim", "look": "ustaz_hakim", "anim": "idle", "preset": "ustaz_hakim"})
	_aminah = C.npc({"id": "ustazah_aminah", "at": _stand_at(3.0), "name": "Ustazah Aminah", "look": "ustazah_aminah", "anim": "idle", "preset": "ustazah_aminah"})
	for n in [_hakim, _aminah]:
		if n:
			(n as Node3D).rotation.y = 0.0  # facing +z, towards the desks
	Game.interact.add({"id": "kelas_papan", "at": Map.POINTS["kelasPapan"], "radius": 3.2, "label": "Masuk kelas",
		"on_use": func(): await open_board()})


## Where the teachers stand, beside the board (x offset from the board point).
func _stand_at(dx: float) -> Vector2:
	var b: Vector2 = Map.POINTS["kelasPapan"]
	return Vector2(b.x + dx, b.y + 0.5)


## {seat: Vector3, board: Vector3 (camera target)}; the world may override with kelas_nodes() = {seat: Node3D, board: Node3D}.
func _scene() -> Dictionary:
	var b: Vector2 = Map.POINTS["kelasPapan"]
	var seat := Vector3(b.x, C.ground(Vector2(b.x, b.y + 4.5)), b.y + 4.5)
	var board := Vector3(b.x, 2.0, b.y - 2.0)
	if C.world_has("kelas_nodes"):
		var k: Dictionary = Game.world.kelas_nodes()
		if k.get("seat") is Node3D:
			seat = (k["seat"] as Node3D).global_position
		if k.get("board") is Node3D:
			board = (k["board"] as Node3D).global_position
	return {"seat": seat, "board": board}


## The 12 chairs in front of the board, nearest first (world/buildings.gd sekolah + util.gd desk_set).
func _desks() -> Array:
	var c: Vector2 = Map.PLACES["sekolah"]["c"]
	var z0: float = c.y - Map.PLACES["sekolah"]["size"].y / 2.0 + 6.0 + 0.62
	var out: Array = []
	for row in 3:
		for xo: float in [-5.0, 5.0, -8.2, 8.2]:
			var at := Vector2(c.x + xo, z0 + row * 2.8)
			out.append(Map.v3(at, C.ground(at)))
	return out


func lesson(lid: String) -> Dictionary:
	return _by_id.get(lid, {})


## the cards a lesson can award
func lesson_cards(l: Dictionary) -> Array:
	var out: Array = []
	for seg: Dictionary in l["segments"]:
		for c: String in seg.get("awards", []):
			if not out.has(c):
				out.append(c)
	return out


# ---------------------------------------------------------------- picker + classroom

## The board: pick a lesson, run it, come back for another. The child sits for the whole visit.
func open_board() -> void:
	if _running:
		return
	_running = true
	var p: Player = Game.player
	Clock.pause("kelas")
	p.freeze()
	preload("res://features/roleplay/kenderaan.gd").park()
	var origin := p.global_position
	var yaw := p.avatar.rotation.y
	var sc := _scene()
	await UI.dialog([C.line("hakim_hello")])
	await UI.fade(true, 0.25)
	p.teleport(sc["seat"], PI)
	p.set_seated(true)
	if Game.net:  # everyone gets a desk of their own
		var desks := _desks()
		var go := func(i: int): p.teleport(desks[i], PI)
		var i := NetClient.free_spot(desks, 0)
		go.call(i)
		NetClient.hold_spot(desks, i, func(): return _running and p.seated, go)
	_cam_target = sc["board"]
	p.camera_focus(_cam_target, 6.0, 0.08, 0.0)
	UI.hud_visible(false)  # the lesson board sat on top of the objective + Harian chips, and the compass kept pointing
	UI._begin_modal()      # at the door; modal hides the compass (playtest Dec 11)
	await UI.fade(false, 0.25)
	while true:
		var pick := await _picker()
		if pick == "":
			break
		await _run(pick, "", true)
	await UI.fade(true, 0.25)
	UI.hud_visible(true)
	UI._end_modal()
	p.set_seated(false)
	p.camera_release()
	NetClient.settle(NetClient.around(origin), yaw)
	await UI.fade(false, 0.25)
	Clock.resume("kelas")
	p.unfreeze()
	_running = false
	await UI.dialog([C.line("hakim_bye")])


func _picker() -> String:
	var body := VBoxContainer.new()
	body.add_theme_constant_override("separation", 8)
	body.add_child(C.label("Pilih pelajaran. Setiap pelajaran memberi Kad Ilmu.", "LabelBold"))
	for v: String in VENUE:
		var list: Array = _lessons.filter(func(l): return l["venue"] == v)
		if list.is_empty():
			continue
		body.add_child(C.label(VENUE[v], "LabelTeal"))
		var grid := GridContainer.new()
		grid.columns = 3 if UI.viewport_size().x >= 700.0 else 2
		grid.add_theme_constant_override("h_separation", 8)
		grid.add_theme_constant_override("v_separation", 8)
		body.add_child(grid)
		for l: Dictionary in list:
			var lid := str(l["id"])
			var done: bool = State.get_v("kelas").get(lid, {}).get("done", false)
			var cards := lesson_cards(l)
			var have := cards.filter(func(c): return C.kad_has(c)).size()
			var plan := _plan(l)
			var parts: Array = plan["parts"]
			var sv := mini(_saved_part(lid), parts.size() - 1)
			var mins: String
			if parts.size() > 1:
				mins = "%d bahagian  ·  ≈%d min setiap bahagian" % [parts.size(), maxi(1, roundi(_secs(plan["items"], parts[0][0], parts[0][1]) / 60.0))]
			else:
				mins = "≈%d min" % maxi(1, roundi(_secs(plan["items"], 0, plan["items"].size()) / 60.0))
			var prog := ""
			if sv > 0:
				prog = "\nBahagian %d/%d  ·  Sambung bahagian %d" % [sv, parts.size(), sv + 1]
			var b := Button.new()
			b.theme_type_variation = "ChoiceSah" if done else "ChoiceBtn"
			b.focus_mode = Control.FOCUS_NONE
			b.custom_minimum_size = Vector2(0, 150)
			b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			b.clip_text = false
			b.text = "%s%s\nm/s %s  ·  %d/%d kad\n%s%s" % ["√ " if done else "", str(l["title"]), str(l.get("pages", l.get("page", ""))), have, cards.size(), mins, prog]
			b.icon = C.tex(C.img_key(str(_cover.get(lid, ""))))
			b.expand_icon = false  # an icon sized from the button height fed back into the text wrap and looped the layout
			b.vertical_icon_alignment = VERTICAL_ALIGNMENT_CENTER
			b.add_theme_constant_override("icon_max_width", 110)
			b.add_theme_constant_override("h_separation", 14)
			b.add_theme_font_size_override("font_size", 16)
			b.alignment = HORIZONTAL_ALIGNMENT_LEFT
			b.pressed.connect(func():
				AudioBus.sfx("klik")
				UI.panel_close(lid))
			grid.add_child(b)
	var r: Variant = await UI.panel({"title": "Papan Pelajaran", "body": body, "wide": true, "buttons": [{"label": "Tutup", "value": null, "kind": "ghost"}]})
	return "" if r == null else str(r)


## Run one lesson by id. staged=false: no seat / camera move (e.g. the kamus quiz at the library).
func run_lesson(lid: String, speaker: String = "", staged: bool = true) -> void:
	if _running:
		return
	_running = true
	Clock.pause("kelas")
	Game.player.freeze()
	await _run(lid, speaker, staged)
	Clock.resume("kelas")
	Game.player.unfreeze()
	_running = false


# ---------------------------------------------------------------- the lesson

func _who(l: Dictionary, speaker: String) -> String:
	if speaker != "":
		return speaker
	var sp := str(l.get("speaker", ""))
	if sp == "Pustakawan":
		return "Kak Sofia"
	if sp != "":
		return sp
	return "Ustazah Aminah" if str(State.get_v("watak").get("jantina", "lelaki")) == "perempuan" else "Ustaz Hakim"


func _run(lid: String, speaker: String, staged: bool) -> void:
	var l: Dictionary = _by_id[lid]
	_staged = staged
	_aborted = false
	_earned = []
	_page = str(l.get("pages", l.get("page", "")))
	var plan := _plan(l)
	var items: Array = plan["items"]
	var parts: Array = plan["parts"]
	var p0 := clampi(_saved_part(lid), 0, parts.size() - 1)   # resume after the last finished part
	if p0 > 0:
		_earned = (State.get_v("kelas").get(lid, {}).get("earned", []) as Array).duplicate()
	var who := _who(l, speaker)
	_teacher = _aminah if who == "Ustazah Aminah" else (_hakim if who == "Ustaz Hakim" else null)
	if p0 == 0:
		if _teacher:
			_teacher.call("play", "talk")
		await UI.dialog([{"who": who, "text": str(l["ustazLine"]), "voice": "kelas_" + lid}])
		_say_end()
	_build_overlay(who, str(l["title"]))
	_part_n = parts.size()
	for p in range(p0, parts.size()):
		_part_i = p
		_part_lo = parts[p][0]
		_part_hi = parts[p][1]
		var i := _part_lo
		while i < _part_hi:
			var r := await _item(items[i], l, i, items.size())
			if _aborted:
				break
			if r == "back":
				i = maxi(i - 1, _part_lo)
				while i > _part_lo and items[i]["type"] != "slide":
					i -= 1
			else:
				i += 1
		if _aborted:
			break
		if p < parts.size() - 1:
			_save_part(lid, p + 1)
			await _rehat(p + 1, parts.size())
			if _aborted:
				break
	var finished := not _aborted
	if finished:
		await _finish(l)
	_destroy_overlay()
	_say_end()


# ---- building the sequence of items: slides, checks, quiz / gate / sort / order

func _steps(seg: Dictionary, l: Dictionary) -> Array:
	var steps: Array = []
	for key: String in seg.get("shows", []):
		var v: Variant = l.get(key)
		var heading := str(_heading.get(key, key))
		if v is String:
			steps.append({"heading": heading, "key": key, "text": v})
		elif v is Dictionary and v.has("terjemahan"):
			steps.append({"heading": heading, "key": key, "text": "Dalilnya:", "dalil": v})
		elif v is Array:
			for n in (v as Array).size():
				var item: Variant = v[n]
				var s := {"heading": heading, "key": key, "progress": "%d / %d" % [n + 1, v.size()] if v.size() > 1 else ""}
				if item is String:
					s["text"] = item
				elif item is Dictionary and item.has("label"):
					s["text"] = item["label"]
					s["gated"] = item.get("gated", false)
					s["sensitive"] = item.get("sensitive", false)
					s["arab"] = item.get("arab", "")
					var extra: Array = []
					if item.get("rakaat"):
						extra.append("%s rakaat" % str(item["rakaat"]))
					for k in ["tanda", "nota"]:
						if item.get(k):
							extra.append(str(item[k]))
					s["extra"] = " · ".join(extra)
				if s.has("text"):
					steps.append(s)
	return steps


func _build_items(l: Dictionary) -> Array:
	var items: Array = []
	var since := 0
	var segs: Array = l["segments"]
	for si in segs.size():
		var seg: Dictionary = segs[si]
		var n0 := items.size()
		match str(seg["kind"]):
			"read":
				var steps := _steps(seg, l)
				for k in steps.size():
					var it := {"type": "slide", "s": steps[k], "title": seg.get("prompt", l["title"]), "awards": seg.get("awards", []) if k == 0 else []}
					items.append(it)
					since += 1
					var more_in_seg := k < steps.size() - 1
					var next_interactive: bool = si + 1 < segs.size() and segs[si + 1]["kind"] != "read"
					if since >= CHECK_EVERY and (more_in_seg or (si + 1 < segs.size() and not next_interactive)):
						items.append({"type": "check", "recent": steps.slice(maxi(0, k - 2), k + 1)})
						since = 0
			"quiz":
				for qi in (seg["questions"] as Array).size():
					items.append({"type": "quiz", "q": seg["questions"][qi], "n": qi + 1, "of": seg["questions"].size(), "prompt": seg.get("prompt", "Jom uji"),
						"awards": seg.get("awards", []) if qi == seg["questions"].size() - 1 else []})
				since = 0
			"gate":
				items.append({"type": "gate", "seg": seg, "awards": seg.get("awards", [])})
				since = 0
			"sort":
				items.append({"type": "sort", "seg": seg, "awards": seg.get("awards", [])})
				since = 0
			"order":
				items.append({"type": "order", "seg": seg, "awards": seg.get("awards", [])})
				since = 0
		for q in range(n0, items.size()):
			items[q]["si"] = si
	return items


## {items, parts}: parts = [[lo, hi), ...] item ranges. Lessons over LONG_LESSON slides are cut at segment boundaries nearest to equal shares.
func _plan(l: Dictionary) -> Dictionary:
	var lid := str(l["id"])
	if _plans.has(lid):
		return _plans[lid]
	var items := _build_items(l)
	var slides := 0
	var cuts: Array = []   # [item index where a new segment starts, slides so far]
	for q in items.size():
		if q > 0 and items[q]["si"] != items[q - 1]["si"]:
			cuts.append([q, slides])
		if items[q]["type"] == "slide":
			slides += 1
	var bounds: Array = [0]
	if slides > LONG_LESSON and not cuts.is_empty():
		var n := ceili(slides / PART_SIZE)
		for k in range(1, n):
			var target := float(slides) * k / n
			var best: Array = []
			for c: Array in cuts:
				if c[0] > bounds[-1] and (best.is_empty() or absf(c[1] - target) < absf(best[1] - target)):
					best = c
			if not best.is_empty():
				bounds.append(best[0])
	bounds.append(items.size())
	var parts: Array = []
	for q in range(bounds.size() - 1):
		parts.append([bounds[q], bounds[q + 1]])
	_plans[lid] = {"items": items, "parts": parts}
	return _plans[lid]


## Estimated seconds for items [lo, hi): 12 s per slide, 10 s per check / question, 15 s per sort / order / gate.
func _secs(items: Array, lo: int, hi: int) -> int:
	var t := 0
	for q in range(lo, hi):
		match str(items[q]["type"]):
			"slide":
				t += 12
			"check", "quiz":
				t += 10
			_:
				t += 15
	return t


func _saved_part(lid: String) -> int:
	return int(State.get_v("kelas").get(lid, {}).get("bahagian", 0))


func _picture_for(l: Dictionary, key: String) -> Texture2D:
	var pic := ""
	var per: Dictionary = _pel.get(str(l["id"]), {})
	if per.has(key.to_lower()):
		pic = str(per[key.to_lower()])
	elif _cover.has(str(l["id"])):
		pic = str(_cover[str(l["id"])])
	return C.tex(C.img_key(pic)) if pic != "" else null


# ---- one item on the board

func _item(it: Dictionary, l: Dictionary, i: int, total: int) -> String:
	C.clear(_content)
	_cur = it
	if _part_n > 1:
		_head_prog.text = "Bahagian %d/%d  ·  %d / %d" % [_part_i + 1, _part_n, i - _part_lo + 1, _part_hi - _part_lo]
	else:
		_head_prog.text = "%d / %d" % [i + 1, total]
	if it["type"] == "slide":
		for a: String in it.get("awards", []):
			_award(a)
	match str(it["type"]):
		"slide":
			return await _slide(it["s"], l, i)
		"check":
			await _attention_check(it, l)
		"quiz":
			_head_tag.text = "%s  ·  Soalan %d / %d" % [str(it["prompt"]), it["n"], it["of"]]
			await _ask(str(it["q"]["text"]), C.shuffled(it["q"]["options"]))  # the data always had the right one at A or B
			for a: String in it.get("awards", []):
				_award(a)
		"gate":
			_head_tag.text = "Sijil Mukallaf" if it["seg"].get("isSijilMukallaf", false) else "Pengesahan"
			await _gate(it["seg"])
			for a: String in it.get("awards", []):
				_award(a)
		"sort":
			await _sort(it["seg"])
			for a: String in it.get("awards", []):
				_award(a)
		"order":
			await _order(it["seg"])
			for a: String in it.get("awards", []):
				_award(a)
	return "ok" if not _aborted else "abort"


## One slide = one point. Returns "next" or "back".
func _slide(s: Dictionary, l: Dictionary, i: int) -> String:
	_head_tag.text = str(s["heading"])
	_push_in()
	_say_start(s.has("dalil") or str(s.get("arab", "")) != "")
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 14)
	_content.add_child(row)
	var narrow := UI.viewport_size().x < 700.0
	if s.has("dalil"):
		var d: Dictionary = s["dalil"]
		var v := VBoxContainer.new()
		v.add_theme_constant_override("separation", 8)
		v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(v)
		v.add_child(C.label(str(s["text"]), "LabelOnDark"))
		if d.get("arab", ""):
			v.add_child(UI.arab(str(d["arab"]), 110.0))
		v.add_child(C.label(str(d["terjemahan"]), "LabelTitle"))
		v.add_child(C.label(str(d.get("rujukan", "")), "LabelSmallLight"))
	else:
		var tex: Texture2D = null
		if not s.get("sensitive", false):
			tex = _picture_for(l, str(s["key"]))
		if tex and str(s.get("arab", "")) == "":
			var tr := TextureRect.new()
			tr.texture = tex
			tr.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
			tr.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
			tr.custom_minimum_size = Vector2(0, 130) if narrow else Vector2(280, 230)
			tr.size_flags_horizontal = Control.SIZE_EXPAND_FILL if not narrow else Control.SIZE_FILL
			tr.size_flags_stretch_ratio = 1.0
			row.add_child(tr)
		var v := VBoxContainer.new()
		v.add_theme_constant_override("separation", 8)
		v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		v.size_flags_stretch_ratio = 1.2
		row.add_child(v)
		if str(s.get("arab", "")) != "":
			v.add_child(UI.arab(str(s["arab"]), 100.0))
		var txt := str(s["text"])
		if s.get("gated", false):
			txt += "  ·  belum dibuka"
		v.add_child(C.label(txt, "LabelTitle"))
		if str(s.get("progress", "")) != "":
			v.add_child(C.label(str(s["progress"]), "LabelSmallLight"))
		if str(s.get("extra", "")) != "":
			v.add_child(C.label(str(s["extra"]), "LabelSmallLight"))
	var nav := HBoxContainer.new()
	nav.alignment = BoxContainer.ALIGNMENT_END
	nav.add_theme_constant_override("separation", 10)
	_content.add_child(nav)
	var back := UI.button("Kembali", "ghost", func(): _go.emit({"k": "back"}))
	back.visible = i > _part_lo
	nav.add_child(back)
	nav.add_child(UI.button("Seterusnya", "primary", func(): _go.emit({"k": "next"})))
	var d: Dictionary = await _go
	return str(d["k"])


## Quiz row: options (each {id, label, correct?}). Resolves when the right one is tapped; wrong ones just say "Cuba lagi".
func _ask(text: String, options: Array) -> void:
	_content.add_child(C.label(text, "LabelTitle"))
	var hint := C.label("", "LabelSmallLight")
	var st := {"done": false, "wrong": 0}   # one right answer only: later taps in the 0.55 s delay are ignored
	for n in options.size():
		var o: Dictionary = options[n]
		var b := Button.new()
		b.text = "%s   %s" % ["ABCD"[mini(n, 3)], str(o["label"])]
		b.theme_type_variation = "ChoiceBtn"
		b.focus_mode = Control.FOCUS_NONE
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		b.custom_minimum_size = Vector2(0, 52)
		b.pressed.connect(func():
			if st["done"]:
				return
			if o.get("correct", false):
				st["done"] = true
				AudioBus.sfx("betul")
				UI.style_choice(b, "sah")
				hint.text = _react(true)
				get_tree().create_timer(0.55).timeout.connect(func(): _go.emit({"k": "ok"}))
			else:
				C.wrong_flash(b)
				hint.text = _react(false)
				st["wrong"] += 1
				if st["wrong"] == 2 and _page != "":   # G-016: after 2 wrong tries point at the book (neutral grey-blue chip)
					var chip := C.panel_box(Color("#7A879B", 0.35), 10)
					chip.add_child(C.label("Lihat m/s %s" % _page, "LabelOnDark", false))
					_content.add_child(chip))
		_content.add_child(b)
	_content.add_child(hint)
	await _go


## Ustaz reaction to an answer: a voice line (ids reaksi.betul.1-4 / reaksi.cuba.1-3), its text, and a small gesture. Never red, never a buzzer.
func _react(right: bool) -> String:
	var n := randi_range(1, 4) if right else randi_range(1, 3)
	var id := "reaksi.%s.%d" % ["betul" if right else "cuba", n]
	var fb: Array = REAKSI_BETUL if right else REAKSI_CUBA
	if _vo.is_empty():
		var f := FileAccess.open("res://data/voice_ibadah.json", FileAccess.READ)
		var arr: Variant = JSON.parse_string(f.get_as_text()) if f else []
		if arr is Array:
			for r: Dictionary in arr:
				_vo[str(r.get("id", ""))] = str(r.get("text", ""))
		_vo["_"] = "_"
	var text: String = _vo.get(id, fb[n - 1])
	AudioBus.voice(id, text)
	if _teacher:   # no "nod" anim exists: talk bobs the head, think is a calm neutral
		_talk_token += 1
		var my := _talk_token
		_teacher.call("play", "talk" if right else "think")
		get_tree().create_timer(1.8).timeout.connect(func():
			if my == _talk_token and _teacher:
				_teacher.call("play", "idle"))
	return text


## Gate (Sijil Mukallaf): hold the stamp ring to confirm.
func _gate(seg: Dictionary) -> void:
	_content.add_child(C.label(str(seg["question"]), "LabelTitle"))
	var opt: Dictionary = seg["options"][0]
	var pad := Pad.new()
	pad.custom_minimum_size = Vector2(0, 170)
	_content.add_child(pad)
	pad.setup({"mode": "hold", "hold_time": 1.2, "text_center": "Tahan: %s" % str(opt["label"])})
	pad.rep_done.connect(func():
		AudioBus.sfx("betul")
		_go.emit({"k": "ok"}))
	await _go
	pad.disable()


## Sort: drag the card onto a bin (or tap a bin).
func _sort(seg: Dictionary) -> void:
	var cards: Array = C.shuffled(seg["cards"])
	for ci in cards.size():
		C.clear(_content)
		var c: Dictionary = cards[ci]
		_head_tag.text = "%s  ·  %d / %d" % [str(seg["prompt"]), ci + 1, cards.size()]
		_content.add_child(C.label("Seret kad ke tempat yang betul, atau tekan tempat itu.", "LabelSmallLight"))
		var dc := DragCard.new()
		dc.theme_type_variation = "Chip"
		dc.payload = c["bin"]
		dc.text = str(c["label"])
		dc.custom_minimum_size = Vector2(0, 76)
		_content.add_child(dc)
		var hint := C.label("", "LabelSmallLight")
		var st := {"done": false}
		var bins := HBoxContainer.new()
		bins.add_theme_constant_override("separation", 10)
		_content.add_child(bins)
		for bin: Dictionary in seg["bins"]:
			var b := DropBin.new()
			b.text = str(bin["label"])
			b.theme_type_variation = "ChoiceBtn"
			b.focus_mode = Control.FOCUS_NONE
			b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			b.custom_minimum_size = Vector2(0, 76)
			b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			var place := func(bin_id: Variant):
				if st["done"]:
					return
				if bin_id == bin["id"]:
					st["done"] = true
					AudioBus.sfx("betul")
					UI.style_choice(b, "sah")
					hint.text = "Betul!"
					get_tree().create_timer(0.55).timeout.connect(func(): _go.emit({"k": "ok"}))
				else:
					C.wrong_flash(b)
					hint.text = "Cuba lagi"
			b.pressed.connect(func(): place.call(c["bin"]))  # tapping a bin = putting the card in that bin
			b.dropped.connect(place)
			bins.add_child(b)
		_content.add_child(hint)
		await _go
		if _aborted:
			return


## Order: tap the items in the right order; each right one fills the next numbered slot.
func _order(seg: Dictionary) -> void:
	_head_tag.text = str(seg["prompt"])
	_content.add_child(C.label("Tekan ikut susunan yang betul.", "LabelSmallLight"))
	var items: Array = seg["items"]
	var st := {"k": 0}
	var hint := C.label("", "LabelSmallLight")
	for item: String in C.shuffled(items):
		var b := Button.new()
		b.text = "?   %s" % item
		b.theme_type_variation = "ChoiceBtn"
		b.focus_mode = Control.FOCUS_NONE
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		b.custom_minimum_size = Vector2(0, 52)
		b.pressed.connect(func():
			if item == items[st["k"]]:
				st["k"] += 1
				AudioBus.sfx("betul")
				b.text = "%d   %s" % [st["k"], item]
				b.disabled = true
				UI.style_choice(b, "sah")
				hint.text = ""
				if st["k"] == items.size():
					get_tree().create_timer(0.6).timeout.connect(func(): _go.emit({"k": "ok"}))
			else:
				C.wrong_flash(b)
				hint.text = "Belum lagi, cuba yang lain")
		_content.add_child(b)
	_content.add_child(hint)
	await _go


## "Semakan Ustaz": which of these did the Ustaz just say? (right one from the last slides, decoys from other lessons; all verbatim).
func _attention_check(it: Dictionary, l: Dictionary) -> void:
	var guru := "Ustazah" if _head_who.text.begins_with("Ustazah") else "Ustaz"  # Ustazah Aminah teaches some lessons
	_head_tag.text = "Semakan %s" % guru
	var recent: Array = (it["recent"] as Array).filter(func(s): return not s.get("sensitive", false) and not s.has("dalil") and str(s["text"]).length() > 8)
	if recent.is_empty():
		return
	var right: String = str(C.shuffled(recent)[0]["text"])
	var mine: Array = _all_texts.get(str(l["id"]), [])
	var decoys: Array = []
	for other: String in C.shuffled(_all_texts.keys()):
		if other == str(l["id"]):
			continue
		for t: String in C.shuffled(_all_texts[other]):
			if not mine.has(t) and t != right and decoys.size() < 2 and t.length() < 90:
				decoys.append(t)
				break
		if decoys.size() >= 2:
			break
	var opts: Array = [{"label": right, "correct": true}]
	for t in decoys:
		opts.append({"label": t})
	await _ask("Mana satu yang %s baru sebut?" % guru, C.shuffled(opts))


# ---- finishing

func _award(card_id: String) -> void:
	if card_id == "" or C.kad_has(card_id):
		return
	if C.kad_give(card_id, true):
		_earned.append(card_id)
		_fly_card(card_id)


## The new card flies from the board to the Kad Ilmu button (bottom right).
func _fly_card(card_id: String) -> void:
	AudioBus.sfx("kad")
	var c: Dictionary = _cards.get(card_id, {})
	var tex := C.tex(C.img_key(str(c.get("img", ""))))
	var n: Control
	if tex:
		var tr := TextureRect.new()
		tr.texture = tex
		tr.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		tr.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		tr.custom_minimum_size = Vector2(120, 120)
		n = tr
	else:
		n = C.panel_box(Color(TB.LAMP), 12)
		n.add_child(C.label(str(c.get("title", "Kad")), "LabelNavy", false))
	UI.root.add_child(n)
	var vp := UI.viewport_size()
	n.size = Vector2(120, 120)
	n.position = vp / 2.0 - n.size / 2.0
	n.pivot_offset = n.size / 2.0
	var tw := n.create_tween()
	tw.tween_property(n, "scale", Vector2(1.15, 1.15), 0.25)
	tw.tween_interval(0.5)
	tw.set_parallel(true)
	tw.tween_property(n, "position", Vector2(vp.x - 80, vp.y - 70), 0.7).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_IN)
	tw.tween_property(n, "scale", Vector2(0.2, 0.2), 0.7)
	tw.tween_property(n, "modulate:a", 0.0, 0.7)
	tw.set_parallel(false)
	tw.tween_callback(n.queue_free)


func _finish(l: Dictionary) -> void:
	var lid := str(l["id"])
	var first := not bool(State.get_v("kelas").get(lid, {}).get("done", false))
	var day := Clock.day
	State.update("kelas", func(k):
		var r: Dictionary = k.get(lid, {"done": true, "kali": 0})
		r["done"] = true
		r["kali"] = int(r.get("kali", 0)) + 1
		r["hari"] = day
		r.erase("bahagian")   # chapters done: nothing left to resume
		r.erase("earned")
		k[lid] = r)
	if first:
		State.add_mata(MATA_PELAJARAN, "kelas")
	Bus.emit_event("kelas_selesai", {"lessonId": lid, "first": first})
	AudioBus.sfx("kad")
	C.clear(_content)
	_head_tag.text = "Pelajaran selesai!"
	_head_prog.text = ""
	_content.add_child(C.label(str(l["title"]), "LabelTitle"))
	_content.add_child(C.label("+%d mata" % MATA_PELAJARAN if first else "Ulang kaji, bagus!", "LabelGold"))
	if not _earned.is_empty():
		_content.add_child(C.label("Kad Ilmu baharu", "LabelSmallLight"))
		var row := HBoxContainer.new()
		row.add_theme_constant_override("separation", 8)
		_content.add_child(row)
		for cid: String in _earned:
			var c: Dictionary = _cards.get(cid, {})
			var v := VBoxContainer.new()
			var tex := C.tex(C.img_key(str(c.get("img", ""))))
			if tex:
				var tr := TextureRect.new()
				tr.texture = tex
				tr.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
				tr.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
				tr.custom_minimum_size = Vector2(96, 96)
				v.add_child(tr)
			var t := C.label(str(c.get("title", cid)), "LabelSmallLight", false)
			t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			v.add_child(t)
			row.add_child(v)
	else:
		_content.add_child(C.label("Semua kad pelajaran ini sudah ada dalam Kad Ilmu kamu.", "LabelSmallLight"))
	var nav := HBoxContainer.new()
	nav.alignment = BoxContainer.ALIGNMENT_END
	_content.add_child(nav)
	nav.add_child(UI.button("Teruskan", "sah", func(): _go.emit({"k": "ok"})))
	await _go


## Remember how many parts are finished (and the cards earned so far) so the picker can offer "Sambung bahagian N". No reward here.
func _save_part(lid: String, done_parts: int) -> void:
	var earned := _earned.duplicate()
	State.update("kelas", func(k):
		var r: Dictionary = k.get(lid, {})
		r["bahagian"] = done_parts
		r["earned"] = earned
		k[lid] = r)


## The "Rehat" screen between parts: progress dots, Teruskan / Simpan & keluar. Nothing is lost either way.
func _rehat(done_parts: int, total: int) -> void:
	C.clear(_content)
	_head_tag.text = "Rehat"
	_head_prog.text = ""
	_say_end()
	_content.add_child(C.label("Bahagian %d daripada %d selesai!" % [done_parts, total], "LabelTitle"))
	var dots := HBoxContainer.new()
	dots.add_theme_constant_override("separation", 8)
	for q in total:
		var d := C.panel_box(Color(TB.LAMP) if q < done_parts else Color("#7A879B", 0.5), 10, Vector4(0, 0, 0, 0))
		d.custom_minimum_size = Vector2(22, 22)
		dots.add_child(d)
	_content.add_child(dots)
	_content.add_child(C.label("Minum air, regangkan badan. Permainan kamu sudah disimpan.", "LabelSmallLight"))
	var nav := HBoxContainer.new()
	nav.alignment = BoxContainer.ALIGNMENT_END
	nav.add_theme_constant_override("separation", 10)
	_content.add_child(nav)
	nav.add_child(UI.button("Simpan & keluar", "ghost", func():
		_aborted = true
		_go.emit({"k": "abort"})))
	nav.add_child(UI.button("Teruskan", "sah", func(): _go.emit({"k": "ok"})))
	AudioBus.sfx("kad")
	await _go


# ---------------------------------------------------------------- teacher + camera

func _say_start(point: bool) -> void:
	if _teacher == null:
		return
	_talk_token += 1
	var my := _talk_token
	_teacher.call("play", "point" if point else "talk")
	await get_tree().create_timer(2.5).timeout
	if my == _talk_token and _teacher:
		_teacher.call("play", "idle")


func _say_end() -> void:
	_talk_token += 1
	if _teacher:
		_teacher.call("play", "idle")


## A gentle push-in per new slide.
func _push_in() -> void:
	if not _staged:
		return
	_cam_flip = not _cam_flip
	Game.player.camera_focus(_cam_target, 5.6 if _cam_flip else 6.0, 0.08, 0.0)


# ---------------------------------------------------------------- overlay

func _build_overlay(who: String, title: String) -> void:
	var vp := UI.viewport_size()
	_ov = Control.new()
	_ov.name = "KelasOverlay"
	_ov.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_ov.set_anchors_preset(Control.PRESET_FULL_RECT)
	UI.root.add_child(_ov)
	_board = C.panel_box(Color(TB.NAVY, 0.93), 22, Vector4(18, 12, 18, 14))
	_ov.add_child(_board)
	_board.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP, Control.PRESET_MODE_MINSIZE, 0)
	_board.offset_top += 70
	_board.grow_horizontal = Control.GROW_DIRECTION_BOTH
	_board.grow_vertical = Control.GROW_DIRECTION_END
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 10)
	v.custom_minimum_size.x = minf(vp.x * 0.9, 840.0)
	_board.add_child(v)
	var head := HBoxContainer.new()
	head.add_theme_constant_override("separation", 10)
	v.add_child(head)
	_head_who = C.label(who, "LabelGold", false)
	head.add_child(_head_who)
	_head_tag = C.label(title, "LabelOnDark")
	head.add_child(_head_tag)
	_head_prog = C.label("", "LabelSmallLight", false)
	head.add_child(_head_prog)
	var x := UI.button("X", "primary", func():
		_aborted = true
		_go.emit({"k": "abort"}))
	x.theme_type_variation = "BtnClose"
	x.custom_minimum_size = Vector2(52, 52)
	head.add_child(x)
	_content = VBoxContainer.new()
	_content.add_theme_constant_override("separation", 10)
	_content.custom_minimum_size.y = 220.0 if vp.y >= 560.0 else 140.0
	v.add_child(_content)


func _destroy_overlay() -> void:
	if _ov and is_instance_valid(_ov):
		_ov.queue_free()
	_ov = null
