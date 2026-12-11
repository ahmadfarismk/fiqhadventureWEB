extends Node
## LATIHAN (G-017): two short drag mini-activities that practise a lesson the child just had.
##   wuduk  - drag the 6 rukun wuduk into order (ibadah_kelas silibus_hadas `rukunWuduk`, verbatim).
##   aurat  - drag text cards into "Aurat lelaki" / "Aurat perempuan" (d1_ceramah_aurat: the two `batas*` lines and the two
##            dalil translations, verbatim). Text only, no avatar. The lesson has no longer discrete list, so only 4 cards.
## Look and feel follow kelas.gd `_sort`: DragCard + DropBin, drag or tap-card-then-tap-target.
## Wrong drop: the card stays in the pool, the target flashes grey-blue (#7A879B style "batal"), NO sound (red line 6).
## Reward: a fixed +MATA_LATIHAN mata, once per activity per real day (State "firstDone"["latihan_<id>"] = date). Never Syiling.
## Offered: after Bus "kelas_selesai" for silibus_hadas / d1_ceramah_aurat (once the classroom visit is over), from the "Latihan"
## phone app (or dock button), and from the Latihan button in the Kad Ilmu screen. Public: open(force := false), run(kind).

const C := preload("res://features/ibadah/common.gd")
const DragCard := preload("res://features/ibadah/drag_card.gd")
const DropBin := preload("res://features/ibadah/drop_bin.gd")

static var inst: Node = null

var id := "latihan"
var order := 21

const MATA_LATIHAN := 2
const OFFER := {"silibus_hadas": "wuduk", "d1_ceramah_aurat": "aurat"}

var _lessons: Dictionary = {}
var _offering := false


func setup() -> void:
	inst = self
	for l: Dictionary in Data.table("ibadah_kelas").get("LESSONS", []):
		_lessons[str(l["id"])] = l
	Bus.on("kelas_selesai", _on_kelas_selesai)
	var o := {"id": "latihan", "label": "Latihan", "icon": C.icon("app_latihan") if C.icon("app_latihan") != "" else "latihan", "order": 22, "on_click": open, "open": open}
	if not C.register_app(o):
		UI.dock("bottom_right", o)


## True in headless tests / the audit harness, where a surprise modal would block the driver.
func _testing() -> bool:
	var sc := get_tree().current_scene
	return "--selftest" in OS.get_cmdline_user_args() or "--ibadah-test" in OS.get_cmdline_user_args() \
		or (sc != null and sc.scene_file_path.contains("audit"))


func _on_kelas_selesai(e: Dictionary) -> void:
	var kind: String = OFFER.get(str(e.get("lessonId", "")), "")
	if kind == "" or _offering or _testing():
		return
	_offering = true
	for _i in 600:   # wait (<= 5 min) until the classroom visit and its panels are over
		if not (C.kelas != null and C.kelas._running) and not UI.modal_open:
			break
		await get_tree().create_timer(0.5).timeout
	if UI.modal_open or (C.kelas != null and C.kelas._running):
		_offering = false
		return
	var pick := await UI.choice("Cuba latihan?", _spec(kind)["title"], ["Ya, jom!", "Tidak, terima kasih"], {"closable": true})
	_offering = false
	if pick == 0:
		run(kind)


## The Latihan menu (phone app / Kad Ilmu button). force: open even over another panel (Kad Ilmu).
func open(force: bool = false) -> void:
	if UI.modal_open and not force:
		return
	var pick := await UI.choice("Latihan", "Pilih satu latihan.", ["Susun Rukun Wuduk", "Aurat: lelaki atau perempuan", "Tutup"], {"closable": true})
	if pick == 0:
		run("wuduk")
	elif pick == 1:
		run("aurat")


# ---------------------------------------------------------------- specs (all text from the lesson data)

func _spec(kind: String) -> Dictionary:
	if kind == "wuduk":
		var steps: Array = _lessons.get("silibus_hadas", {}).get("rukunWuduk", [])
		var s := {"id": "wuduk", "title": "Susun Rukun Wuduk", "slots": true, "targets": [], "cards": [],
			"prompt": "Seret setiap kad ke langkah yang betul, atau ketik kad kemudian ketik langkahnya."}
		for i in steps.size():
			s["targets"].append({"id": i, "label": "Langkah %d" % (i + 1)})
			s["cards"].append({"label": str(steps[i]), "to": i})
		return s
	var a: Dictionary = _lessons.get("d1_ceramah_aurat", {})
	if a.is_empty():
		return {}
	return {"id": "aurat", "title": "Aurat: lelaki atau perempuan", "slots": false,
		"prompt": "Kad ini dari nota Ustaz. Seret setiap kad ke aurat lelaki atau aurat perempuan, atau ketik kad kemudian ketik tempatnya.",
		"targets": [{"id": "l", "label": "Aurat lelaki"}, {"id": "p", "label": "Aurat perempuan"}],
		"cards": [
			{"label": str(a["batasLelaki"]), "to": "l"},
			{"label": str(a["batasPerempuan"]), "to": "p"},
			{"label": str(a["dalilLelaki"]["terjemahan"]), "to": "l"},
			{"label": str(a["dalilPerempuan"]["terjemahan"]), "to": "p"}]}


# ---------------------------------------------------------------- the activity

func run(kind: String) -> void:
	AudioBus.hold("latihan", "kelas")
	await _run(kind)
	AudioBus.release("latihan")


func _run(kind: String) -> void:
	var spec := _spec(kind)
	if spec.is_empty():
		return
	var body := C.flow_body(420.0)
	var f := C.Flow.new()
	C.show_panel({"title": str(spec["title"]), "body": body, "buttons": [], "wide": false}, f)
	while not f.aborted:
		_play(spec, body, f)
		var v: Variant = await f.wait()   # "done" when everything is placed
		if f.aborted or not is_instance_valid(body):
			return
		_finish(spec, body, f)
		v = await f.wait()
		if v != "again":
			UI.panel_close()
			return


func _play(spec: Dictionary, body: VBoxContainer, f: C.Flow) -> void:
	C.clear(body)
	body.add_child(C.label(str(spec["prompt"]), "LabelSmall"))
	var hint := C.label("", "LabelSmall")
	var st := {"sel": -1, "left": (spec["cards"] as Array).size()}
	var cards: Array = spec["cards"]
	var nodes := {}      # card index -> DragCard
	var tnodes := {}     # target id -> DropBin
	var counts := {}     # target id -> cards placed (bins)
	var place := func(ci: Variant, tid: Variant):
		var cn: Variant = nodes.get(ci)
		var tb: DropBin = tnodes[tid]
		if cn == null or not is_instance_valid(cn) or not is_instance_valid(tb):
			return
		if st["sel"] == ci:
			st["sel"] = -1
		if cards[ci]["to"] == tid:
			AudioBus.sfx("betul")
			nodes.erase(ci)
			cn.queue_free()
			counts[tid] = int(counts.get(tid, 0)) + 1
			UI.style_choice(tb, "sah")
			if spec["slots"]:
				tb.text = "%d.  %s" % [int(tid) + 1, str(cards[ci]["label"])]
				tb.disabled = true
			else:
				tb.text = "%s  (%d)" % [str(spec["targets"].filter(func(t): return t["id"] == tid)[0]["label"]), counts[tid]]
			hint.text = "Betul!"
			st["left"] -= 1
			if st["left"] == 0:
				get_tree().create_timer(0.7).timeout.connect(func(): f.send("done"))
		else:
			_soft_flash(tb)
			(cn as Control).modulate = Color.WHITE
			hint.text = "Belum lagi, cuba tempat lain"
	# targets first so the player sees the goal, then the pool of cards
	var tbox: Container = VBoxContainer.new() if spec["slots"] else HBoxContainer.new()
	tbox.add_theme_constant_override("separation", 8)
	body.add_child(tbox)
	for t: Dictionary in spec["targets"]:
		var b := DropBin.new()
		b.text = str(t["label"])
		b.theme_type_variation = "ChoiceBtn"
		b.focus_mode = Control.FOCUS_NONE
		b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		b.custom_minimum_size = Vector2(0, 46 if spec["slots"] else 76)
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		b.dropped.connect(func(ci: Variant): place.call(ci, t["id"]))
		b.pressed.connect(func():
			if int(st["sel"]) >= 0:
				place.call(st["sel"], t["id"]))
		tnodes[t["id"]] = b
		tbox.add_child(b)
	body.add_child(hint)
	var pool := VBoxContainer.new()
	pool.add_theme_constant_override("separation", 6)
	body.add_child(pool)
	var order_idx: Array = C.shuffled(range(cards.size()))   # cosmetic shuffle only
	for ci: int in order_idx:
		var dc := DragCard.new()
		dc.theme_type_variation = "Chip"
		dc.payload = ci
		dc.text = str(cards[ci]["label"])
		dc.custom_minimum_size = Vector2(0, 52)
		nodes[ci] = dc
		dc.gui_input.connect(func(ev: InputEvent):   # tap = select (touch / keyboard friendly)
			if ev is InputEventMouseButton and ev.pressed and ev.button_index == MOUSE_BUTTON_LEFT:
				for k in nodes:
					nodes[k].modulate = Color.WHITE
				st["sel"] = ci
				dc.modulate = Color(1.0, 0.92, 0.6))
		pool.add_child(dc)


## Neutral wrong feedback: grey-blue for a moment, a small shake, no sound (red line 6).
func _soft_flash(b: Button) -> void:
	var was := b.theme_type_variation
	UI.style_choice(b, "batal")
	b.pivot_offset = b.size / 2.0
	var tw := b.create_tween()
	tw.tween_property(b, "rotation", 0.035, 0.05)
	tw.tween_property(b, "rotation", -0.035, 0.08)
	tw.tween_property(b, "rotation", 0.0, 0.05)
	tw.tween_interval(0.6)
	tw.tween_callback(func():
		if is_instance_valid(b):
			b.theme_type_variation = was)


func _finish(spec: Dictionary, body: VBoxContainer, f: C.Flow) -> void:
	C.clear(body)
	var key := "latihan_%s" % str(spec["id"])
	var today := C.today_key()
	var first: bool = State.get_v("firstDone").get(key, "") != today
	if first:
		State.update("firstDone", func(d): d[key] = today)
		State.add_mata(MATA_LATIHAN, "latihan")
	AudioBus.sfx("kad")
	body.add_child(C.label("Selesai!", "LabelTitle"))
	body.add_child(C.label("+%d mata" % MATA_LATIHAN if first else "Mata latihan ini sudah dapat hari ini. Ulang kaji, bagus!", "LabelGold"))
	body.add_child(UI.button("Main lagi", "ghost", func(): f.send("again")))
	body.add_child(UI.button("Tutup", "primary", func(): f.send("tutup")))
