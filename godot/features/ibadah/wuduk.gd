extends Node
## WUDUK SIMULATION (G-005). Port of web/src/features/wuduk.js, made visible: the child stands at a paip, the camera closes
## on the avatar, sleeves/trouser hems roll up, and each rukun is PERFORMED with a gesture (hold / swipe / rub / stroke)
## while the avatar plays its wuduk_* animation and water particles pour and splash. Tertib is the lesson: the child picks
## the next rukun from shuffled cards; a wrong pick is neutral grey-blue with a hint, nothing is lost (red line 6).
##
## Content: Data.table("ibadah_wuduk") STEPS (labels, subtitles, captions, reps) and NIAT, verbatim. The niat shows through
## UI.arab(NIAT.arab) (verified image). Sunat steps (kumur, hidung, telinga, doa) are NOT in the book data, so they are not built
## and their animations are never referenced.
## State: State "wuduk" (bool), "wudukSebab"; Bus "wuduk_sah" / "wuduk_batal"; listens to "wuduk_batalkan" {reason} and "clock_day".
## Taps: Game.world.paip_nodes() if the world has it (Node3D per tap; optional meta "stand": Vector3), else Map.POINTS.wudukPaip.
## Public: start(i := 2) from other features / cerita (e.g. Game story objective).

const C := preload("res://features/ibadah/common.gd")
const Pad := preload("res://features/ibadah/gesture_pad.gd")
const WaterFx := preload("res://features/ibadah/water_fx.gd")
const TB := preload("res://ui/theme_builder.gd")

const SIDE_W := 340.0     # width of the right-hand panel on short screens
const SIDE_SHIFT := 0.32  # how far (x camera distance) the camera aims right of the avatar on short screens

var id := "wuduk"
var order := 50

## Avatar animation per step key and action index (fixed names from the brief; no sunat/doa animations).
const ANIM := {
	"NIAT": ["wuduk_niat"], "MUKA": ["wuduk_muka"], "TANGAN": ["wuduk_tangan_kanan", "wuduk_tangan_kiri"],
	"KEPALA": ["wuduk_kepala"], "KAKI": ["wuduk_kaki_kanan", "wuduk_kaki_kiri"], "TERTIB": ["idle"],
}
## Where the water splashes, by step key / action: an avatar point name.
const WET_POINT := {"MUKA": ["head"], "TANGAN": ["hand_r", "hand_l"], "KEPALA": ["head"], "KAKI": ["foot_r", "foot_l"]}
## Camera shots: [target height, distance, pitch, yaw offset from the avatar's facing (right side is negative)].
const SHOT := {
	"PICK": [1.1, 3.0, 0.2, 1.2],
	"NIAT": [1.25, 1.9, -0.02, 0.45],
	"MUKA": [1.15, 2.4, 0.1, 1.3],
	"TANGAN": [[0.95, 2.6, 0.15, -1.3], [0.95, 2.6, 0.15, 1.3]],
	"KEPALA": [1.2, 2.4, 0.2, 1.3],
	"KAKI": [[1.1, 3.0, 0.3, -1.3], [1.1, 3.0, 0.3, 1.3]],
	"TERTIB": [1.1, 2.5, 0.2, 1.3],  # 3.2 m put the camera inside the pavilion post at the middle tap
}
## Gesture hint texts (positions on the body; "siku" and "buku lali" are words from the book's own subtitles).
const GESTURE := {
	"NIAT": [{"mode": "hold"}],
	"MUKA": [{"mode": "line", "from": Vector2(0.5, 0.82), "to": Vector2(0.5, 0.18), "text_from": "Air", "text_to": "Muka"}],
	"TANGAN": [
		{"mode": "line", "from": Vector2(0.12, 0.5), "to": Vector2(0.88, 0.5), "text_from": "Hujung jari", "text_to": "Siku"},
		{"mode": "line", "from": Vector2(0.88, 0.5), "to": Vector2(0.12, 0.5), "text_from": "Hujung jari", "text_to": "Siku"},
	],
	"KEPALA": [{"mode": "line", "from": Vector2(0.14, 0.5), "to": Vector2(0.86, 0.5), "text_from": "Depan", "text_to": "Belakang"}],
	"KAKI": [
		{"mode": "line", "from": Vector2(0.5, 0.82), "to": Vector2(0.5, 0.18), "text_from": "Jari kaki", "text_to": "Buku lali"},
		{"mode": "line", "from": Vector2(0.5, 0.82), "to": Vector2(0.5, 0.18), "text_from": "Jari kaki", "text_to": "Buku lali"},
	],
	"TERTIB": [{"mode": "tap"}],
}
const NIAT_HOLD := 2.5
const WET_SECONDS := 30.0
const BESIDE := 1.1            # metres from a tap to the second place sharing it (friends stand apart)

signal _ev(d: Dictionary)

var _steps: Array = []
var _niat: Dictionary = {}
var _repeat_speed := 1.5
var _taps: Array = []          # [{stand: Vector3, spout: Vector3}]
var _made_taps := false
var _running := false
var _aborted := false
var _first := true
var _chip: PanelContainer
var _fx: Node3D
# overlay widgets
var _ov: Control
var _track_lbl: Label
var _dots: Array = []
var _cards_panel: PanelContainer
var _cards_vb: VBoxContainer
var _card_btns: Dictionary = {}
var _bottom: PanelContainer
var _short := false  # phone in landscape: side layout, HUD hidden (Daniel)
var _niat_box: VBoxContainer
var _cap_lbl: Label
var _hint_lbl: Label
var _pips: HBoxContainer
var _pad: Control
# per-action state
var _cur_anim := ""
var _cur_wet: Array = []       # avatar point names for the current action ([] = dry)
var _spout := Vector3.ZERO
var _face := PI                # yaw towards the tap
var _shot: Array = []          # last camera shot, to repeat when the child is moved to another tap
var _sfx_t := 0.0
var _idle := 0.0
var _perform := false
var _burst_token := 0
# wet footprints to the masjid
var _wet_until := 0.0
var _last_foot := Vector3.INF
var _foot_left := true
var _feet: Array = []


func setup() -> void:
	C.wuduk = self
	var d: Dictionary = Data.table("ibadah_wuduk")
	_steps = d.get("STEPS", [])
	_niat = d.get("NIAT", {})
	_repeat_speed = float(d.get("REPEAT_SPEED", 1.5))
	_chip = UI.chip("", "")
	UI.add_to("top_left", _chip)
	Bus.on("state_wuduk", _draw_chip)
	_draw_chip()
	Bus.on("wuduk_batalkan", func(p: Dictionary): C.wuduk_set(false, str(p.get("reason", "default"))))
	Bus.on("clock_day", func():
		if C.wuduk_has():
			C.wuduk_set(false, "hari baharu"))
	_fx = WaterFx.new()
	if Game.world:
		Game.world.add_child(_fx)
	else:
		add_child(_fx)  # no 3D parent: particles are inert but harmless
	_collect_taps()
	for i in _taps.size():
		var t: Dictionary = _taps[i]
		var at := Vector2(t["stand"].x, t["stand"].z)
		Game.interact.add({"id": "wuduk_paip_%d" % i, "at": at, "radius": 1.7, "label": "Ambil wuduk",
			"on_use": func(): await _run(i)})
	# The story and azan ring sits at the pavilion door, ~2.5 m from the taps and behind the foot ledge, so E there did
	# nothing. Let the door start wuduk too (it walks the child to the middle tap).
	if not _taps.is_empty() and Map.PLACES.has("wuduk"):
		var mid := _taps.size() / 2
		Game.interact.add({"id": "wuduk_pintu", "at": Map.PLACES["wuduk"]["door"], "radius": 1.8, "label": "Ambil wuduk",
			"on_use": func(): await _run(mid)})
	if "--ibadah-test" in OS.get_cmdline_user_args():
		var t := preload("res://features/ibadah/ibadah_selftest.gd").new()
		add_child(t)
		t.call("run")


func _draw_chip() -> void:
	var on := C.wuduk_has()
	UI.chip_set(_chip, "Wuduk: %s" % ("Ada" if on else "Tiada"))
	_chip.theme_type_variation = "ChipTeal" if on else "Chip"


## Start the simulation at tap i (default the middle one). Awaitable.
func start(i: int = 2) -> void:
	if _taps.is_empty():
		return
	await Game.interact.run(func(): await _run(clampi(i, 0, _taps.size() - 1)))


# ---------------------------------------------------------------- taps

func _collect_taps() -> void:
	if _made_taps:
		return
	_made_taps = true
	if C.world_has("paip_nodes"):
		for n: Variant in Game.world.paip_nodes():
			if n is Node3D:
				var tap := (n as Node3D).global_position
				var stand := Vector3(tap.x, tap.y, tap.z + 0.75)   # close enough that the hands are near the falling water
				if n.has_meta("stand"):
					stand = n.get_meta("stand")
				_taps.append({"stand": stand, "spout": tap + Vector3(0, 0.1, 0)})
	if _taps.is_empty():
		for p: Vector2 in Map.POINTS["wudukPaip"]:
			var stand := Map.v3(p, C.ground(p))
			_taps.append({"stand": stand, "spout": stand + Vector3(0, 0.95, -0.85)})
			_build_fallback_tap(stand)


## Simple basin + tap when the world has not built paip nodes (placeholder visual, no collision).
func _build_fallback_tap(stand: Vector3) -> void:
	var root := Node3D.new()
	root.name = "PaipFallback"
	root.position = stand + Vector3(0, 0, -0.9)
	var post := MeshInstance3D.new()
	var pm := BoxMesh.new()
	pm.size = Vector3(0.18, 0.9, 0.18)
	post.mesh = pm
	post.position = Vector3(0, 0.45, 0)
	post.material_override = _mat(Color("9aa0a8"))
	root.add_child(post)
	var spout := MeshInstance3D.new()
	var sm := BoxMesh.new()
	sm.size = Vector3(0.08, 0.08, 0.3)
	spout.mesh = sm
	spout.position = Vector3(0, 0.95, 0.12)
	spout.material_override = _mat(Color("c7ccd2"))
	root.add_child(spout)
	var basin := MeshInstance3D.new()
	var bm := CylinderMesh.new()
	bm.top_radius = 0.35
	bm.bottom_radius = 0.28
	bm.height = 0.14
	basin.mesh = bm
	basin.position = Vector3(0, 0.07, 0.35)
	basin.material_override = _mat(Color("6aa7c8"))
	root.add_child(basin)
	(Game.world as Node3D).add_child(root)


func _mat(c: Color) -> StandardMaterial3D:
	return preload("res://world/batch.gd").lit(c)


# ---------------------------------------------------------------- the run

## Standing places: one in front of each tap, then one beside each, so a full room of 10 fits 5 taps.
func _places() -> Array:
	var out := _taps.duplicate()
	for t: Dictionary in _taps:
		out.append({"stand": t["stand"] + Vector3(BESIDE, 0, 0), "spout": t["spout"]})
	return out


func _stand_at(t: Dictionary) -> void:
	var stand: Vector3 = t["stand"]
	_spout = t["spout"]
	_face = atan2(_spout.x - stand.x, _spout.z - stand.z)
	Game.player.teleport(Vector3(stand.x, Game.player.global_position.y, stand.z), _face)
	if not _shot.is_empty():
		_cam(_shot[0], _shot[1])


## want = index of the tap; a friend already there sends the child to the nearest free one.
func _run(want: int) -> void:
	if _running:
		return
	_running = true
	_aborted = false
	var p: Player = Game.player
	_first = not bool(State.get_v("firstDone").get("wuduk", false))
	Clock.pause("wuduk")
	p.freeze()
	var done := false
	if C.wuduk_has():
		var again: Variant = await UI.panel({"title": "Kamu masih berwuduk", "body": "Wuduk kamu masih sah. Mahu berlatih semula?",
			"buttons": [{"label": "Tidak", "value": false, "kind": "ghost"}, {"label": "Berlatih semula", "value": true}]})
		if not again:
			_cleanup(false)
			return
	elif _first:
		await UI.dialog([C.line("bilal_wuduk_intro")])
	var places := _places()
	var spots := places.map(func(t: Dictionary): return t["stand"])
	var at := NetClient.free_spot(spots, want, 0, _taps.size())
	_stand_at(places[at])
	NetClient.hold_spot(spots, at, func(): return _running, func(i: int): _stand_at(places[i]), _taps.size())
	C.av_toggle(p.avatar, "lengan_gulung", true)
	C.av_toggle(p.avatar, "kaki_gulung", true)
	_build_overlay()
	done = await _game()
	_destroy_overlay()
	if done:
		C.wuduk_set(true, "selesai")
		State.update("firstDone", func(f): f["wuduk"] = true)
		var kali: Variant = State.get_v("wudukKali")
		State.set_v("wudukKali", (0 if kali == null else int(kali)) + 1)
		UI.toast("Wuduk sah! Kamu boleh solat.", "sah", 3.2)
		AudioBus.sfx("kad")
		C.kad_give("hadas_kecil_01")
		_fx.call("sparkle", p.global_position + Vector3(0, 1.2, 0))
		_wet_until = Time.get_ticks_msec() / 1000.0 + WET_SECONDS
		_last_foot = Vector3.INF
	_cleanup(done)
	if done and _first:
		await UI.dialog([C.line("bilal_wuduk_sah")])


func _cleanup(_done: bool) -> void:
	var p: Player = Game.player
	_perform = false
	_shot = []
	_fx.call("all_off")
	p.release_anim()
	p.camera_release()
	C.av_toggle(p.avatar, "lengan_gulung", false)
	C.av_toggle(p.avatar, "kaki_gulung", false)
	if _ov:
		_destroy_overlay()
	p.teleport(p.global_position, p.avatar.rotation.y)  # camera back behind the avatar (the avatar keeps facing the tap)
	Clock.resume("wuduk")
	p.unfreeze()
	_running = false


## The whole minigame. Returns true when all six rukun were done in tertib.
func _game() -> bool:
	var order_idx: Array = C.shuffled(range(_steps.size()))
	var next := 0
	var wrong := 0
	while next < _steps.size():
		_paint_track(next)
		_shot_pick()
		var pick := await _pick(order_idx, next, wrong)
		if _aborted or pick < 0:
			return false
		wrong = 0
		if not await _perform_step(_steps[pick], pick):
			return false
		AudioBus.sfx("betul")
		next += 1
		_paint_track(next)
		await get_tree().create_timer(0.35).timeout
		if _aborted:
			return false
	_show_done()
	await get_tree().create_timer(1.6).timeout
	return not _aborted


# ---------------------------------------------------------------- tertib card pick

## Show the shuffled step cards; return the index of the correct pick (wrong picks are neutral). -1 = aborted.
func _pick(order_idx: Array, next: int, _w: int) -> int:
	_perform = false
	_bottom.visible = false
	_cards_panel.visible = true
	_fx.call("all_off")
	Game.player.release_anim()
	var st := {"wrong": 0}   # lambdas capture by value: keep the counter in a Dictionary
	for k: Variant in _card_btns:
		var b: Button = _card_btns[k]
		var i := int(k)
		b.disabled = i < next
		b.visible = i >= next  # G-009: finished cards hide so the rest fit without scrolling (wheel scroll did not work on web)
		UI.style_choice(b, "sah" if i < next else "")
		if i < next:
			b.text = "OK  " + _card_text(i)
	_hint_lbl.get_parent().visible = true
	_hint_lbl.text = "Pilih langkah wuduk yang seterusnya."
	var handler := func(i: int) -> void:
		if i == next:
			_ev.emit({"k": "pick", "i": i})
			return
		st["wrong"] += 1
		C.wrong_flash(_card_btns[i])
		_hint_lbl.text = "Belum lagi, cuba langkah lain. Tip: %s" % str(_steps[next]["subtitle"])
		if st["wrong"] >= (1 if _first else 2):  # first wuduk: glow the right card after one try (the cards carry no numbers)
			(_card_btns[next] as Button).theme_type_variation = "BtnGold"
	for i in _card_btns:
		for c in (_card_btns[i] as Button).pressed.get_connections():
			(_card_btns[i] as Button).pressed.disconnect(c["callable"])
		(_card_btns[i] as Button).pressed.connect(handler.bind(int(i)))
	# re-order the cards by the shuffled order
	for pos in order_idx.size():
		_cards_vb.move_child(_card_btns[order_idx[pos]], pos + 1)
	var d: Dictionary = await _ev
	_cards_panel.visible = false
	if str(d.get("k", "")) != "pick":
		return -1
	return int(d["i"])


func _card_text(i: int) -> String:
	var s: Dictionary = _steps[i]
	return "%s\n%s" % [str(s["label"]), str(s["subtitle"])]  # no "1." numbers: they gave the tertib answer away


# ---------------------------------------------------------------- performing a step

func _perform_step(s: Dictionary, idx: int) -> bool:
	var key := str(s["key"])
	var actions: Array = s["actions"]
	_cards_panel.visible = false
	_bottom.visible = true
	_hint_lbl.get_parent().visible = false
	for n in _niat_box.get_children():
		n.queue_free()
	_set_tag("Langkah %d / %d  ·  %s" % [idx + 1, _steps.size(), str(s["label"])])
	if bool(s.get("showNiat", false)):
		_niat_box.visible = true
		_niat_box.add_child(UI.arab(str(_niat.get("arab", "wuduk")), 58.0 if _short else 90.0))
		_niat_box.add_child(C.label(str(_niat.get("rumi", "")), "LabelBold"))
		_niat_box.add_child(C.label(str(_niat.get("makna", "")), "LabelSmall"))
	else:
		_niat_box.visible = false
	for ai in actions.size():
		var act: Dictionary = actions[ai]
		_cur_anim = ANIM[key][mini(ai, ANIM[key].size() - 1)]
		var wet_pts: Array = WET_POINT.get(key, [])
		_cur_wet = [wet_pts[mini(ai, wet_pts.size() - 1)]] if not wet_pts.is_empty() else []
		_shot_action(key, ai)
		_cap_lbl.text = str(act["caption"])
		var reps := int(act["reps"])
		for k in _pips.get_children():
			k.queue_free()
		for r in reps:
			_pips.add_child(_pip(false))
		var gcfg: Dictionary = (GESTURE[key][mini(ai, GESTURE[key].size() - 1)] as Dictionary).duplicate()
		gcfg["text_center"] = str(act["prompt"]) if key != "NIAT" else "Tahan: Saya berniat"
		if key == "NIAT":
			gcfg["hold_time"] = NIAT_HOLD if _first else NIAT_HOLD / _repeat_speed
		(_pad as Pad).setup(gcfg)
		_perform = true
		_idle = 0.0
		var done_reps := 0
		while done_reps < reps:
			var d: Dictionary = await _ev
			var kind := str(d.get("k", ""))
			if kind == "abort" or _aborted:
				return false
			if kind == "idle":
				UI.toast("%s  ·  %s" % [str(act["caption"]), str(s["subtitle"])], "info", 3.0)
				(_pad as Pad).pulse()
			elif kind == "rep":
				(_pips.get_child(done_reps) as PanelContainer).add_theme_stylebox_override("panel", TB.box(TB.LAMP, 12, Color.TRANSPARENT, 0, Color.TRANSPARENT, 0, Vector4(0, 0, 0, 0)))
				done_reps += 1
				AudioBus.sfx("air" if not _cur_wet.is_empty() else "betul")
				_burst()
		(_pad as Pad).disable()
		_perform = false
		_flow(false)
		await get_tree().create_timer(0.3).timeout
		if _aborted:
			return false
	return true


func _pip(on: bool) -> PanelContainer:
	var p := C.panel_box(TB.LAMP if on else Color(1, 1, 1, 0.3), 12, Vector4(0, 0, 0, 0))
	p.custom_minimum_size = Vector2(26, 26)
	return p


## One finished rep: keep the wash going for a moment even when the child used the keyboard.
func _burst() -> void:
	_burst_token += 1
	var my := _burst_token
	_flow(true)
	await get_tree().create_timer(0.7).timeout
	if my == _burst_token and not (_pad as Pad)._pressing:
		_flow(false)


## Water + animation on/off (hand splash / tap stream) for the current action.
func _flow(on: bool) -> void:
	var p: Player = Game.player
	if on and _perform:
		p.hold_anim(_cur_anim)
		if not _cur_wet.is_empty():
			_fx.call("stream_on", _spout)
			var pt: String = _cur_wet[0]
			var av: Node3D = p.avatar
			_fx.call("splash_on", func(): return C.av_point(av, pt))
			_fx.call("drip_on", func(): return C.av_point(av, pt) + Vector3(0, -0.05, 0))
	elif not on or not _perform:
		p.release_anim()
		_fx.call("all_off")


func _on_press(pressing: bool) -> void:
	_idle = 0.0
	_burst_token += 1
	_flow(pressing)


func _show_done() -> void:
	_bottom.visible = true
	_niat_box.visible = false
	_pad.visible = false
	_pips.visible = false
	_cap_lbl.text = "Wuduk sah!"
	_set_tag("Semua enam rukun sudah dibuat, mengikut susunan.")
	_shot_action("TERTIB", 0)
	Game.player.hold_anim("idle")
	_fx.call("sparkle", Game.player.global_position + Vector3(0, 1.2, 0))


# ---------------------------------------------------------------- camera

func _shot_pick() -> void:
	_cam(SHOT["PICK"], false)


func _shot_action(key: String, ai: int) -> void:
	var s: Variant = SHOT[key]
	if s[0] is Array:
		s = s[mini(ai, s.size() - 1)]
	_cam(s, true)


## s = [y, dist, pitch, yaw offset]. With the bottom panel up, aim lower so the avatar sits in the upper half of the screen.
func _cam(s: Array, panel_up: bool) -> void:
	_shot = [s, panel_up]
	var p: Player = Game.player
	var y: float = s[0]
	var dist: float = s[1]
	var focus := p.global_position + Vector3(0, y, 0)
	if _short:
		# the panel sits on the right: aim right of the avatar so the child stays in the free left half
		var yaw: float = _face + s[3]
		focus += Vector3(cos(yaw), 0.0, -sin(yaw)) * (SIDE_SHIFT * dist)
	elif panel_up:
		focus.y -= 0.2 * dist
	p.camera_focus(focus, dist, s[2], _face + s[3])


# ---------------------------------------------------------------- overlay UI

func _build_overlay() -> void:
	var vp := UI.viewport_size()
	# Short screens (phones in landscape, 460 units tall): the panels go to the right edge and the HUD hides,
	# so the avatar doing the step stays in view.
	_short = vp.y < 560.0
	if _short:
		UI.hud_visible(false)
	_ov = Control.new()
	_ov.name = "WudukOverlay"
	_ov.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_ov.set_anchors_preset(Control.PRESET_FULL_RECT)
	UI.root.add_child(_ov)
	# top: step track
	var track := C.panel_box(Color(TB.NAVY, 0.85), 18)
	_ov.add_child(track)
	if _short:
		track.set_anchors_and_offsets_preset(Control.PRESET_TOP_LEFT, Control.PRESET_MODE_MINSIZE, 12)
	else:
		track.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP, Control.PRESET_MODE_MINSIZE, 0)
		track.offset_top += 110
		track.offset_bottom += 110
		track.grow_horizontal = Control.GROW_DIRECTION_BOTH
	var tv := VBoxContainer.new()
	tv.add_theme_constant_override("separation", 6)
	track.add_child(tv)
	_track_lbl = C.label("", "LabelOnDark", false)
	_track_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	tv.add_child(_track_lbl)
	var dh := HBoxContainer.new()
	dh.alignment = BoxContainer.ALIGNMENT_CENTER
	dh.add_theme_constant_override("separation", 8)
	tv.add_child(dh)
	_dots.clear()
	for i in _steps.size():
		var d := C.panel_box(Color(1, 1, 1, 0.3), 10, Vector4(0, 0, 0, 0))
		d.custom_minimum_size = Vector2(20, 20)
		dh.add_child(d)
		_dots.append(d)
	# close (X): leaves wuduk unchanged
	var x := UI.button("X", "primary", func(): _abort())
	x.theme_type_variation = "BtnClose"
	x.custom_minimum_size = Vector2(52, 52)
	_ov.add_child(x)
	x.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT, Control.PRESET_MODE_MINSIZE, 12)
	if not _short:
		x.offset_top += 100
		x.offset_bottom += 100
	# right: tertib cards
	_cards_panel = C.panel_box(Color(TB.CREAM, 0.96), 18, Vector4(12, 10, 12, 10))
	_ov.add_child(_cards_panel)
	_cards_panel.set_anchors_and_offsets_preset(Control.PRESET_CENTER_RIGHT, Control.PRESET_MODE_MINSIZE, 12)
	_cards_panel.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	_cards_panel.grow_vertical = Control.GROW_DIRECTION_BOTH
	var sc := ScrollContainer.new()
	sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	sc.custom_minimum_size = Vector2(340 if _short else 380, minf(vp.y - (96.0 if _short else 120.0), 540.0))
	_cards_panel.add_child(sc)
	_cards_vb = VBoxContainer.new()
	_cards_vb.add_theme_constant_override("separation", 5)
	_cards_vb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	sc.add_child(_cards_vb)
	_cards_vb.add_child(C.label("Pilih langkah seterusnya", "LabelBold"))
	_card_btns.clear()
	for i in _steps.size():
		var b := Button.new()
		b.text = _card_text(i)
		b.theme_type_variation = "ChoiceBtn"
		b.focus_mode = Control.FOCUS_NONE
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		b.custom_minimum_size = Vector2(0, 56)
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		_cards_vb.add_child(b)
		_card_btns[i] = b
	_cards_panel.visible = false
	# bottom: caption, niat, pips, pad, hint
	_bottom = C.panel_box(Color(TB.CREAM, 0.95), 20, Vector4(16, 12, 16, 12))
	_ov.add_child(_bottom)
	if _short:
		_bottom.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_RIGHT, Control.PRESET_MODE_MINSIZE, 12)
		_bottom.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	else:
		_bottom.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM, Control.PRESET_MODE_MINSIZE, 14)
		_bottom.grow_horizontal = Control.GROW_DIRECTION_BOTH
	_bottom.grow_vertical = Control.GROW_DIRECTION_BEGIN
	var bv := VBoxContainer.new()
	bv.add_theme_constant_override("separation", 6)
	bv.custom_minimum_size.x = SIDE_W if _short else minf(vp.x * 0.9, 560.0)
	_bottom.add_child(bv)
	_cap_lbl = C.label("", "LabelBold")
	_cap_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	bv.add_child(_cap_lbl)
	_niat_box = VBoxContainer.new()
	_niat_box.add_theme_constant_override("separation", 4)
	bv.add_child(_niat_box)
	_pips = HBoxContainer.new()
	_pips.alignment = BoxContainer.ALIGNMENT_CENTER
	_pips.add_theme_constant_override("separation", 10)
	bv.add_child(_pips)
	_pad = Pad.new()
	(_pad as Pad).custom_minimum_size = Vector2(SIDE_W, 170.0) if _short else Vector2(minf(vp.x * 0.88, 520.0), 170.0)
	bv.add_child(_pad)
	(_pad as Pad).rep_done.connect(func(): _ev.emit({"k": "rep"}))
	(_pad as Pad).press_changed.connect(_on_press)
	(_pad as Pad).activity.connect(func(): _idle = 0.0)
	_bottom.visible = false
	# hint line (shown while picking)
	var hint_panel := C.panel_box(Color(TB.NAVY, 0.85), 14)
	_ov.add_child(hint_panel)
	hint_panel.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM, Control.PRESET_MODE_MINSIZE, 24)
	hint_panel.grow_horizontal = Control.GROW_DIRECTION_BOTH
	hint_panel.grow_vertical = Control.GROW_DIRECTION_BEGIN
	_hint_lbl = C.label("", "LabelOnDark")
	_hint_lbl.custom_minimum_size.x = minf(vp.x * 0.7, 520.0)
	_hint_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	hint_panel.add_child(_hint_lbl)


func _destroy_overlay() -> void:
	if _ov and is_instance_valid(_ov):
		_ov.queue_free()
	_ov = null
	if _short:
		UI.hud_visible(true)
		_short = false


func _paint_track(next: int) -> void:
	for i in _dots.size():
		var d: PanelContainer = _dots[i]
		var col := Color(1, 1, 1, 0.3)
		if i < next:
			col = TB.SAH
		elif i == next:
			col = TB.LAMP
		d.add_theme_stylebox_override("panel", TB.box(col, 10, Color.TRANSPARENT, 0, Color.TRANSPARENT, 0, Vector4(0, 0, 0, 0)))
	_set_tag("Wuduk  ·  %d / %d" % [mini(next + 1, _steps.size()), _steps.size()])


func _set_tag(t: String) -> void:
	if _track_lbl:
		_track_lbl.text = t


func _abort() -> void:
	_aborted = true
	_ev.emit({"k": "abort"})


# ---------------------------------------------------------------- per frame: water sound, idle hint, footprints

func _process(dt: float) -> void:
	if _perform and _pad:
		var pressing: bool = (_pad as Pad)._pressing
		if pressing and not _cur_wet.is_empty():
			_sfx_t += dt
			if _sfx_t > 0.4:
				_sfx_t = 0.0
				AudioBus.sfx("air")
		_idle += dt
		if _idle > 12.0:
			_idle = 0.0
			_ev.emit({"k": "idle"})
	_foot_tick()


## Wet footprints: for 30 s after a valid wuduk, a faint print every ~1.2 m walked until the masjid door.
func _foot_tick() -> void:
	var now := Time.get_ticks_msec() / 1000.0
	if now > _wet_until or Game.player == null or _running:
		return
	var pos: Vector3 = Game.player.global_position
	var door := Map.v3(Map.PLACES["masjid"]["door"])
	if Vector2(pos.x, pos.z).distance_to(Vector2(door.x, door.z)) < 3.5:
		_wet_until = 0.0
		return
	if _last_foot == Vector3.INF:
		_last_foot = pos
	if pos.distance_to(_last_foot) < 1.2 or not Game.player.is_on_floor():
		return
	_last_foot = pos
	var yaw: float = Game.player.avatar.rotation.y
	var side := Vector3(cos(yaw), 0, -sin(yaw)) * (0.12 if _foot_left else -0.12)
	_foot_left = not _foot_left
	_stamp(pos + side + Vector3(0, 0.03, 0), yaw)


func _stamp(pos: Vector3, yaw: float) -> void:
	var mi := MeshInstance3D.new()
	var q := QuadMesh.new()
	q.size = Vector2(0.16, 0.28)
	mi.mesh = q
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(0.1, 0.2, 0.35, 0.45)
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mi.material_override = m
	mi.top_level = true
	if Game.world == null:
		add_child(mi)
	else:
		Game.world.add_child(mi)
	mi.global_position = pos
	mi.rotation = Vector3(-PI / 2.0, yaw, 0)
	_feet.append(mi)
	if _feet.size() > 30:
		var old: Node = _feet.pop_front()
		if is_instance_valid(old):
			old.queue_free()
	var tw := mi.create_tween()
	tw.tween_property(m, "albedo_color:a", 0.0, WET_SECONDS)
	tw.tween_callback(mi.queue_free)
