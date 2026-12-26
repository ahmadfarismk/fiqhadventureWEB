extends Node
## SOLAT (G-005): azan -> wuduk gate -> choose a saf -> niat -> (Ingat Rukun) -> calm veil with a rakaat counter -> rakaat check.
## Port of web/src/features/solat.js with the spec's additions (saf choice, rakaat question, Imam / Pak Bilal in the masjid).
##
## RED LINE 1: nobody is EVER shown praying. The avatar, the Imam and the jemaah only walk / stand idle in the saf. The camera
## stays behind the saf looking at the mihrab and never frames a body from the front. No ruku' / sujud / qiyam pose exists here.
## The prayer is the screen: niat image, rukun text cards, rakaat dots.
## Rewards: mata (+10, +10 on Jumaat) and the attendance streak ONLY, never Syiling (red line 3). Wuduk is consumed afterwards.
## Content (verbatim): Data.table("ibadah_solat") NIAT / LABEL / TIMING / COPY / WUDUK_BATAL; rukun list from ibadah_kelas
## lesson d2_kelas_solat_fardhu.rukun. Rakaat counts come from Clock.WAKTU (niat makna says the same number).
## Multiplayer: a place in the saf is taken when a friend is standing on it (NetClient.friends_at); no message of its own.

const C := preload("res://features/ibadah/common.gd")
const TB := preload("res://ui/theme_builder.gd")

var id := "solat"
var order := 60

const POINTS_PER_PRAYER := 10
const JUMAAT_BONUS := 10
const WALK_SPEED := 3.5

var _niat: Dictionary = {}
var _labels: Dictionary = {}
var _timing: Dictionary = {}
var _copy: Dictionary = {}
var _rukun: Array = []
var _paused_sec: Dictionary = {}        # waktu id -> seconds the clock was paused while its window was open
var _owed: Dictionary = {}              # {waktu, left}: a waktu that ended while the child was busy is still owed to them
var _praying := false
var _my_objective := false
var _shown_no_wuduk := false
var _npcs: Dictionary = {}
var _slots: Array = []                  # [{pos: Vector3, taken: bool, disc: MeshInstance3D}]
var _choosing := false
var _picked_slot := -1
var _jemaah: Array = []
var _slot := 0


func setup() -> void:
	C.solat = self
	var d: Dictionary = Data.table("ibadah_solat")
	_niat = d.get("NIAT", {})
	_labels = d.get("LABEL", {})
	_timing = d.get("TIMING", {})
	_copy = d.get("COPY", {})
	for l: Dictionary in Data.table("ibadah_kelas").get("LESSONS", []):
		if l["id"] == "d2_kelas_solat_fardhu":
			_rukun = l.get("rukun", [])
	Bus.on("waktu_azan", _on_azan)
	Bus.on("waktu_tamat", _on_tamat)
	Bus.on("wuduk_sah", _redo_objective)
	Bus.on("wuduk_batal", _redo_objective)
	Bus.on("net_joined", _other_days)
	Bus.on("net_left", _other_days)
	Bus.on("game_start", func():
		_spawn_npcs()
		var w := Clock.open_window()
		if not w.is_empty() and not _prayed(w["waktu"]["id"]):
			_show_objective())
	_refresh()
	_spawn_npcs()
	var app := {"id": "solat", "label": "Solat", "icon": C.icon("app_solat"), "order": 21, "on_click": _rekod, "open": _rekod}
	if not C.register_app(app):
		UI.dock("bottom_right", app)


# ---------------------------------------------------------------- queries

## Into or out of a shared room: the clock and the prayer record are different ones now.
func _other_days() -> void:
	_owed = {}
	_paused_sec.clear()
	_clear_objective()
	_refresh()
	if Game.started:
		_show_objective()


func _redo_objective() -> void:
	if _my_objective and not _target().is_empty():
		_show_objective()


func _rec() -> Dictionary:
	return State.get_v("solat").get(str(Clock.day), {})


func _prayed(wid: String) -> bool:
	return _rec().get(wid, "") in ["awal", "lewat"]


## Which prayer the child may pray right now, and whether it counts as on time. {} = none.
func _target() -> Dictionary:
	var win := Clock.open_window()
	if not win.is_empty() and not _prayed(win["waktu"]["id"]):
		return {"w": win["waktu"], "status": "awal"}
	if not _owed.is_empty() and not _prayed(_owed["waktu"]["id"]):
		return {"w": _owed["waktu"], "status": "awal"}
	if not win.is_empty():
		return {}
	var missed: Array = Clock.WAKTU.filter(func(w): return _rec().get(w["id"], "") == "tertinggal")
	if not missed.is_empty():
		return {"w": missed[-1], "status": "lewat"}
	return {}


func target() -> Dictionary:
	return _target()


func _lelaki() -> bool:
	return str(State.get_v("watak").get("jantina", "lelaki")) == "lelaki"


# ---------------------------------------------------------------- objective + marker

func _show_objective() -> void:
	var t := _target()
	if t.is_empty() or t["status"] != "awal":
		return
	var label := str(t["w"]["label"])
	UI.objective("Azan %s! %s" % [label, "Pergi ke masjid dan solat" if C.wuduk_has() else "Ambil wuduk dan pergi ke masjid"])
	_my_objective = true
	C.clear_marker()
	C.marker(Map.PLACES["masjid" if C.wuduk_has() else "wuduk"]["door"])


func _clear_objective() -> void:
	if _my_objective:
		UI.objective("")
		_my_objective = false
		C.clear_marker()


# ---------------------------------------------------------------- prompts in the masjid / surau

func _refresh() -> void:
	var t := _target()
	var label := "Solat"
	if not t.is_empty():
		label = "Solat %s%s" % [_labels.get(t["w"]["id"], t["w"]["label"]), " (lewat)" if t["status"] == "lewat" else ""]
	for pair: Array in [["solat_masjid", Map.POINTS["masjidSaf"], "masjid"], ["solat_surau", Map.POINTS["surauSaf"], "surau"]]:
		var where: String = pair[2]
		Game.interact.add({"id": pair[0], "at": pair[1], "radius": 3.2, "label": label,
			"enabled": _can_pray, "on_use": _pray.bind(where)})
		Game.interact.add({"id": pair[0] + "_sudah", "at": pair[1], "radius": 3.2, "label": "Solat sudah ditunaikan",
			"enabled": _can_sudah, "on_use": _sudah_toast})


func _can_pray() -> bool:
	return not _target().is_empty() and not _praying


func _can_sudah() -> bool:
	var w := Clock.open_window()
	return not w.is_empty() and _prayed(w["waktu"]["id"]) and not _praying


func _sudah_toast() -> void:
	var w := Clock.open_window()
	UI.toast("Kamu sudah solat %s. Teruskan hari kamu." % (str(w["waktu"]["label"]) if not w.is_empty() else ""), "info")


# ---------------------------------------------------------------- events

func _on_azan(d: Dictionary) -> void:
	var w: Dictionary = d["waktu"]
	_paused_sec[w["id"]] = 0.0
	UI.toast("Azan %s! Ambil wuduk dan pergi ke masjid." % str(w["label"]), "gold", 4.2)
	_play_azan()
	_refresh()
	_show_objective()


## Azan hook: if res://assets/audio/azan.ogg (or .mp3) exists, play only its takbir opening (AZAN_SECONDS) and fade out;
## otherwise the synthesized chime. Shipped: Wikimedia Commons "Beautiful_adhan.ogg" (CC0). Honours Tetapan "muzik" (Muzik & bunyi).
const AZAN_FILES := ["res://assets/audio/azan.ogg", "res://assets/audio/azan.mp3"]
const AZAN_SECONDS := 30.0
const AZAN_FADE := 3.0
var _azan_player: AudioStreamPlayer
var _azan_tween: Tween


func _play_azan() -> void:
	if not State.get_v("settings").get("muzik", true):
		return
	var stream: AudioStream = null
	for f: String in AZAN_FILES:
		if ResourceLoader.exists(f):
			stream = load(f) as AudioStream
			break
	if stream == null:
		AudioBus.sfx("azan_chime")
		return
	if _azan_player == null:
		_azan_player = AudioStreamPlayer.new()
		add_child(_azan_player)
	if _azan_tween:
		_azan_tween.kill()
	_azan_player.stream = stream
	_azan_player.volume_db = -6.0
	_azan_player.play()
	AudioBus.hold("azan", "")  # no music during the azan
	_azan_tween = create_tween()
	_azan_tween.tween_interval(AZAN_SECONDS - AZAN_FADE)
	_azan_tween.tween_property(_azan_player, "volume_db", -60.0, AZAN_FADE)
	_azan_tween.tween_callback(_azan_player.stop)
	_azan_tween.tween_callback(AudioBus.release.bind("azan"))


func _on_tamat(d: Dictionary) -> void:
	var w: Dictionary = d["waktu"]
	var wid := str(w["id"])
	if _prayed(wid) or _rec().get(wid, "") == "tertinggal":
		_clear_objective()
		_refresh()
		return
	var credit := float(_paused_sec.get(wid, 0.0))
	if credit > 1.0 and not _praying:
		if not _owed.is_empty():
			_missed(_owed["waktu"])
		_owed = {"waktu": w, "left": credit}
		UI.toast("Solat %s masih boleh. %s semasa kamu belajar atau berwuduk, jadi solat %s masih dikira tepat waktu untuk kamu. Pergi solat sekarang." % [w["label"], "Waktunya tamat" if Game.net else "Masa berhenti", w["label"]], "info", 6.5)
		_refresh()
		return
	_missed(w)


## A waktu passed unprayed: noted neutrally. Nothing is taken away; the streak pauses, the best is kept.
func _missed(w: Dictionary) -> void:
	var wid := str(w["id"])
	if _rec().has(wid):
		return
	_set_rec(wid, "tertinggal")
	State.set_v("streak", 0)
	_clear_objective()
	_refresh()
	UI.toast("Solat %s terlepas. Solat wajib walau dalam apa keadaan. Solatlah pada awal waktu dan jangan melengahkannya (m/s 7). Waktu seterusnya peluang baharu, ambil wuduk awal." % str(w["label"]), "batal", 7.0)
	Bus.emit_event("solat_tertinggal", {"waktu": wid})


func _set_rec(wid: String, status: String) -> void:
	var k := str(Clock.day)
	State.update("solat", func(s):
		if not s.has(k):
			s[k] = {}
		s[k][wid] = status)


func _process(dt: float) -> void:
	var w := Clock.open_window()
	if not w.is_empty() and Clock.paused:
		var wid: String = w["waktu"]["id"]
		_paused_sec[wid] = float(_paused_sec.get(wid, 0.0)) + dt
	if not _owed.is_empty() and not Clock.paused:
		_owed["left"] = float(_owed["left"]) - dt
		if _owed["left"] <= 0.0:
			var o: Dictionary = _owed["waktu"]
			_owed = {}
			_missed(o)


# ---------------------------------------------------------------- the prayer

func _pray(where: String) -> void:
	var t := _target()
	if t.is_empty() or _praying:
		return
	var w: Dictionary = t["w"]
	var status: String = t["status"]
	if not C.wuduk_has():
		var c := C.batal_copy(str(State.get_v("wudukSebab") if State.get_v("wudukSebab") != null else "default"))
		UI.toast("%s. %s" % [c["title"], c["body"]], "batal", 5.0)
		C.clear_marker()
		C.marker(Map.PLACES["wuduk"]["door"])
		UI.objective("%s Pergi ke Tempat Wuduk" % str(_copy.get("noWuduk", "Ambil wuduk dahulu.")))
		_my_objective = true
		if not _shown_no_wuduk:
			_shown_no_wuduk = true
			await UI.dialog([C.line("bilal_noWuduk")])
		return  # retry on re-entry: the prompt simply comes back, nothing is stuck
	var jumaat: bool = status == "awal" and w["id"] == "zohor" and Clock.hari == "Jumaat" and _lelaki()
	var niat: Dictionary = _niat["jumaat" if jumaat else w["id"]]
	var nama := str(_labels["jumaat"]) if jumaat else "Solat %s" % str(_labels.get(w["id"], w["label"]))
	var rakaat: int = 2 if jumaat else int(w["rakaat"])
	_praying = true
	Clock.pause("solat")
	var p: Player = Game.player
	p.freeze()
	var room: Node = Game.net
	var done := await _flow(where, nama, niat, rakaat)
	_cleanup_scene()
	if done and Game.net == room:  # the room was lost meanwhile: this prayer belongs to the room's day, not to their own
		await _finish(w, status, jumaat, nama)
	Clock.resume("solat")
	p.unfreeze()
	_praying = false


## Sunat prayer (solat_sunat.gd): same saf / niat / veil presentation, no wuduk consumed, no record. true = completed.
func run_sunat(where: String, nama: String, niat: Dictionary, rakaat: int) -> bool:
	if _praying:
		return false
	_praying = true
	Clock.pause("solat")
	Game.player.freeze()
	var done := await _flow(where, nama, niat, rakaat, true)
	_cleanup_scene()
	Clock.resume("solat")
	Game.player.unfreeze()
	_praying = false
	return done


func _cleanup_scene() -> void:
	Game.player.camera_release()
	_choosing = false
	for s: Dictionary in _slots:
		if is_instance_valid(s["disc"]):
			(s["disc"] as Node).queue_free()
	_slots.clear()
	for j: Variant in _jemaah:
		if is_instance_valid(j):
			(j as Node).queue_free()
	_jemaah.clear()
	var hint := UI.root.get_node_or_null("SafHint")
	if hint:
		hint.queue_free()


## Everything up to the reward: saf, niat, optional rukun cards, veil, rakaat question. false = the child backed out.
## sunat = true skips Ingat Rukun and the rakaat question (those are fardhu teaching, from the fardhu lesson).
func _flow(where: String, nama: String, niat: Dictionary, rakaat: int, sunat := false) -> bool:
	if not await _choose_saf(where):
			return false
	# niat panel
	var body := VBoxContainer.new()
	body.add_theme_constant_override("separation", 8)
	body.add_child(C.label("%s  ·  %d rakaat" % [nama, rakaat], "LabelTeal"))
	body.add_child(UI.arab(str(niat["arab"])))
	body.add_child(C.label(str(niat["rumi"]), "LabelBold"))
	body.add_child(C.label(str(niat["makna"])))
	body.add_child(C.label("Baca niat perlahan-lahan.", "LabelSmall"))
	var go := UI.button("Saya sudah berniat", "sah", func(): UI.panel_close(true))
	go.disabled = true
	var holder := {"go": go}   # a Dictionary, so a freed button does not break the lambda capture
	get_tree().create_timer(float(_timing.get("NIAT_HOLD", 3.4))).timeout.connect(func():
		if is_instance_valid(holder["go"]):
			(holder["go"] as Button).disabled = false)
	body.add_child(go)
	var ok: Variant = await UI.panel({"title": str(_copy.get("niatTitle", "Lafaz Niat")), "body": body, "buttons": [], "closable": true})
	if not ok:
		return false
	# optional Ingat Rukun (first three prayers): text cards only, no pose is ever shown
	var seen := int(State.get_v("solatRukun") if State.get_v("solatRukun") != null else 0)
	if not sunat and seen < 3 and not _rukun.is_empty():
		await _rukun_cards()
		State.set_v("solatRukun", seen + 1)
	# the veil: the prayer happens off-screen; the screen only counts rakaat
	# camera: behind the saf, looking toward the mihrab (-z); never from the front (red line 1)
	Game.player.camera_focus(Game.player.global_position + Vector3(0, 1.5, -6), 8.0, 0.12, 0.0)
	await _veil(nama, rakaat)
	if not sunat:
		await _ask_rakaat(nama, rakaat)
	return true


## Record, reward (mata + streak only), wuduk consumed, done card, Pak Bilal line.
func _finish(w: Dictionary, status: String, jumaat: bool, nama: String) -> void:
	_set_rec(str(w["id"]), status)
	var mata := 0
	var streak := int(State.get_v("streak"))
	if status == "awal":
		mata = POINTS_PER_PRAYER + (JUMAAT_BONUS if jumaat else 0)
		State.add_mata(mata, "solat")
		streak += 1
		State.set_v("streak", streak)
		var best: Variant = State.get_v("solatBest")
		State.set_v("solatBest", maxi(0 if best == null else int(best), streak))
		if jumaat:
			C.kad_give("acara_islam_01")
	_owed = {}
	C.wuduk_set(false, "selesai solat")
	_clear_objective()
	_refresh()
	Bus.emit_event("solat_selesai", {"waktu": w["id"], "status": status, "jumaat": jumaat})
	var cb := C.batal_copy("selesai solat")
	var sum := VBoxContainer.new()
	sum.add_theme_constant_override("separation", 8)
	sum.add_child(C.label("+%d mata" % mata if status == "awal" else str(_copy.get("done", "Sudah solat.")), "LabelTeal"))
	if status == "awal":
		sum.add_child(C.label("Hari berturut-turut ke masjid (dalam permainan sahaja): %d" % streak))
	else:
		sum.add_child(C.label("Mata dan kiraan hari hanya untuk solat tepat waktu."))
	sum.add_child(C.label("%s. %s" % [cb["title"], cb["body"]], "LabelSmall"))
	await UI.panel({"title": "%s selesai!" % nama, "body": sum, "buttons": [{"label": "Teruskan", "value": true, "kind": "sah"}], "closable": false})
	await UI.dialog([C.line("solat_selesai")])


# ---------------------------------------------------------------- saf choice

## Show saf slots on the floor; the child taps one (or "Isi mana-mana"), the avatar walks there and stands idle facing the mihrab.
func _choose_saf(where: String) -> bool:
	preload("res://features/roleplay/kenderaan.gd").park()
	var base: Vector2 = Map.POINTS["surauSaf"] if where == "surau" else Map.POINTS["masjidSaf"]
	var surau := where == "surau"
	# every area holds at least 10, a full room of boys or of girls
	var xs: Array = [-5.4, -3.6, -1.8, 0.0, 1.8] if surau else [-9.0, -6.0, -3.0, 0.0, 3.0, 6.0]
	var xs_w: Array = [3.8, 5.6] if surau else [10.0, 13.0, 16.0]   # muslimat area [layout CONFIRM with Faris]
	var rows: Array = [-0.5, -2.0, 1.0, 2.5, 4.0] if surau else [0.0, -3.0, -6.0]
	if Game.net and not surau:
		rows.append(3.0)  # behind the others: the imam stands at -9, and jemaah stay behind him
	_slots.clear()
	for r: float in rows:
		for x: float in (xs if _lelaki() else xs_w):
			var pos := Vector3(base.x + x, C.ground(Vector2(base.x + x, base.y + r)), base.y + r)
			_slots.append({"pos": pos, "taken": false, "disc": _disc(pos)})
	# jemaah standing idle in some slots (NPCs): every 4th slot starting at 1. In a room the friends are the jemaah.
	for i in _slots.size():
		if i % 4 == 1 and not Game.net:
			_slots[i]["taken"] = true
			(_slots[i]["disc"] as Node3D).visible = false
			var n := C.npc({"id": "jemaah_%d" % i, "at": Vector2(_slots[i]["pos"].x, _slots[i]["pos"].z), "anim": "idle",
				"look": "extra_1" if _lelaki() and i % 8 != 5 else "extra_3"})
			if n:
				n.rotation.y = PI  # face the mihrab (-z), standing
				_jemaah.append(n)
	var p: Player = Game.player
	p.camera_focus(Vector3(base.x, 1.0, base.y - 2.0), 11.0, 0.7, 0.0)
	var pick := {"i": -1}
	_picked_slot = -1
	_choosing = true
	var hint := C.panel_box(Color(TB.NAVY, 0.88), 16)
	hint.name = "SafHint"
	UI.root.add_child(hint)
	hint.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM, Control.PRESET_MODE_MINSIZE, 24)
	hint.grow_horizontal = Control.GROW_DIRECTION_BOTH
	hint.grow_vertical = Control.GROW_DIRECTION_BEGIN
	var hv := VBoxContainer.new()
	hv.add_theme_constant_override("separation", 6)
	hint.add_child(hv)
	hv.add_child(C.label("Pilih tempat dalam saf. Tekan bulatan emas.", "LabelOnDark"))
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 8)
	hv.add_child(row)
	row.add_child(UI.button("Isi mana-mana", "gold", func(): _pick_slot(_nearest_free(p.global_position))))
	row.add_child(UI.button("Batal", "ghost", func(): _pick_slot(-2)))
	while _choosing:
		if Game.net:
			for s: Dictionary in _slots:
				s["taken"] = not NetClient.friends_at(s["pos"]).is_empty()
				(s["disc"] as Node3D).visible = not s["taken"]
		await get_tree().process_frame
	pick["i"] = _picked_slot
	if hint and is_instance_valid(hint):
		hint.queue_free()
	if int(pick["i"]) < 0:
		return false
	var slot: Dictionary = _slots[pick["i"]]
	slot["taken"] = true
	(slot["disc"] as Node3D).visible = false
	var spots := _slots.map(func(s: Dictionary): return s["pos"])
	await _walk_to(slot["pos"])
	_slot = NetClient.free_spot(spots, pick["i"])  # a friend got there first
	if _slot != pick["i"]:
		await _walk_to(spots[_slot])
	NetClient.hold_spot(spots, _slot, func(): return _praying, func(i: int):
		_slot = i
		_walk_to(spots[i]))
	return true


func _disc(pos: Vector3) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var cyl := CylinderMesh.new()
	cyl.top_radius = 0.55
	cyl.bottom_radius = 0.55
	cyl.height = 0.03
	mi.mesh = cyl
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(0.88, 0.63, 0.24, 0.8)
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mi.material_override = m
	mi.position = pos + Vector3(0, 0.11, 0)  # above the carpet (top y 0.066)
	if Game.world:
		Game.world.add_child(mi)
	else:
		add_child(mi)
	return mi


func _nearest_free(from: Vector3) -> int:
	var best := -1
	var bd := INF
	for i in _slots.size():
		if _slots[i]["taken"]:
			continue
		var d: float = from.distance_to(_slots[i]["pos"])
		if d < bd:
			bd = d
			best = i
	return best


func _pick_slot(i: int) -> void:
	if not _choosing:
		return
	_picked_slot = i
	_choosing = false


func _unhandled_input(e: InputEvent) -> void:
	if not _choosing or not (e is InputEventMouseButton) or not e.pressed or e.button_index != MOUSE_BUTTON_LEFT:
		return
	var cam: Camera3D = Game.camera
	if cam == null or _slots.is_empty():
		return
	var o := cam.project_ray_origin(e.position)
	var n := cam.project_ray_normal(e.position)
	var y: float = _slots[0]["pos"].y
	if absf(n.y) < 0.001:
		return
	var t := (y - o.y) / n.y
	if t < 0.0:
		return
	var hit := o + n * t
	var best := -1
	var bd := 1.1
	for i in _slots.size():
		if _slots[i]["taken"]:
			continue
		var d: float = Vector2(hit.x, hit.z).distance_to(Vector2(_slots[i]["pos"].x, _slots[i]["pos"].z))
		if d < bd:
			bd = d
			best = i
	if best >= 0:
		_pick_slot(best)


func _walk_to(target: Vector3) -> void:
	var p: Player = Game.player
	var dist := p.global_position.distance_to(target)
	var dur := minf(dist / WALK_SPEED, float(_timing.get("WALK_TIMEOUT", 12.0)))
	var dir := target - p.global_position
	p.avatar.rotation.y = atan2(dir.x, dir.z)
	p.avatar.play("walk")
	var tw := create_tween()
	tw.tween_property(p, "global_position", target, maxf(dur, 0.1))
	await tw.finished
	p.global_position = target
	p.avatar.rotation.y = PI  # face the mihrab; stand idle (red line 1)
	p.avatar.play("idle")


# ---------------------------------------------------------------- Ingat Rukun (text cards)

func _rukun_cards() -> void:
	var body := C.flow_body(220.0)
	var f := C.Flow.new()
	C.show_panel({"title": "Ingat Rukun", "body": body, "buttons": [], "closable": true}, f)
	var i := 0
	while not f.aborted and i < _rukun.size():
		C.clear(body)
		body.add_child(C.label("Rukun solat  ·  %d / %d" % [i + 1, _rukun.size()], "LabelTeal"))
		body.add_child(C.label(str(_rukun[i]), "LabelBold"))
		var row := HBoxContainer.new()
		row.add_theme_constant_override("separation", 8)
		body.add_child(row)
		var back := UI.button("Kembali", "ghost", func(): f.send(-1))
		back.visible = i > 0
		row.add_child(back)
		row.add_child(UI.button("Langkau", "ghost", func(): f.send(0)))
		row.add_child(UI.button("Seterusnya" if i < _rukun.size() - 1 else "Faham", "primary", func(): f.send(1)))
		var v: Variant = await f.wait()
		if f.aborted or v == null:
			break
		if int(v) == 0:
			break
		i = maxi(0, i + int(v))
	if not f.aborted:
		UI.panel_close(null)


# ---------------------------------------------------------------- veil (rakaat counter) and rakaat question

func _veil(nama: String, rakaat: int) -> void:
	var fade_in := float(_timing.get("FADE_IN", 1.4))
	var held := float(_timing.get("HELD", 2.2))
	var fade_out := float(_timing.get("FADE_OUT", 1.6))
	var ov := Control.new()
	ov.set_anchors_preset(Control.PRESET_FULL_RECT)
	ov.mouse_filter = Control.MOUSE_FILTER_IGNORE
	UI.root.add_child(ov)
	var dim := ColorRect.new()
	dim.color = Color(TB.NAVY, 0.0)
	dim.set_anchors_preset(Control.PRESET_FULL_RECT)
	dim.mouse_filter = Control.MOUSE_FILTER_IGNORE
	ov.add_child(dim)
	var card := C.panel_box(Color(TB.NAVY, 0.9), 20, Vector4(24, 16, 24, 16))
	ov.add_child(card)
	card.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM, Control.PRESET_MODE_MINSIZE, 30)
	card.grow_horizontal = Control.GROW_DIRECTION_BOTH
	card.grow_vertical = Control.GROW_DIRECTION_BEGIN
	card.modulate.a = 0.0
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 8)
	card.add_child(v)
	var title := C.label(nama, "LabelGold", false)
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(title)
	var sub := C.label(str(_copy.get("walk", "Berdiri dalam saf.")), "LabelOnDark", false)
	sub.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(sub)
	var dots := HBoxContainer.new()
	dots.alignment = BoxContainer.ALIGNMENT_CENTER
	dots.add_theme_constant_override("separation", 12)
	v.add_child(dots)
	var dot_nodes: Array = []
	for i in rakaat:
		var d := C.panel_box(Color(1, 1, 1, 0.25), 18, Vector4(0, 0, 0, 0))
		d.custom_minimum_size = Vector2(36, 36)
		var l := C.label(str(i + 1), "LabelOnDark", false)
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		d.add_child(l)
		dots.add_child(d)
		dot_nodes.append(d)
	var cur := C.label("Rakaat 0 / %d" % rakaat, "LabelSmallLight", false)
	cur.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(cur)
	var tw := create_tween().set_parallel(true)
	tw.tween_property(dim, "color:a", 0.35, fade_in)
	tw.tween_property(card, "modulate:a", 1.0, fade_in)
	await tw.finished
	await get_tree().create_timer(float(_timing.get("SETTLE", 1.2)) * 0.5).timeout
	for i in rakaat:
		(dot_nodes[i] as PanelContainer).add_theme_stylebox_override("panel", TB.box(TB.LAMP, 18, Color.TRANSPARENT, 0, Color.TRANSPARENT, 0, Vector4(0, 0, 0, 0)))
		cur.text = "Rakaat %d / %d" % [i + 1, rakaat]
		AudioBus.sfx("klik")
		await get_tree().create_timer(1.5).timeout
	await get_tree().create_timer(held * 0.4).timeout
	AudioBus.sfx("kad")
	var tw2 := create_tween().set_parallel(true)
	tw2.tween_property(dim, "color:a", 0.0, fade_out * 0.7)
	tw2.tween_property(card, "modulate:a", 0.0, fade_out * 0.7)
	await tw2.finished
	ov.queue_free()


## One-tap check "Berapa rakaat <waktu>?" (the count comes from the prayer's own data). Wrong = neutral, shows the answer.
func _ask_rakaat(nama: String, rakaat: int) -> void:
	var others: Array = [2, 3, 4].filter(func(n): return n != rakaat)
	var opts: Array = C.shuffled([rakaat, others[0], others[1]])
	var body := VBoxContainer.new()
	body.add_theme_constant_override("separation", 8)
	var info := C.label("", "LabelSmall")
	var btns: Array = []
	var cont := UI.button("Teruskan", "sah", func(): UI.panel_close(true))
	cont.visible = false
	for n: int in opts:
		var b := Button.new()
		b.text = "%d rakaat" % n
		b.theme_type_variation = "ChoiceBtn"
		b.focus_mode = Control.FOCUS_NONE
		b.custom_minimum_size = Vector2(0, 52)
		b.pressed.connect(func():
			if n == rakaat:
				AudioBus.sfx("betul")
				UI.style_choice(b, "sah")
				get_tree().create_timer(0.6).timeout.connect(func(): UI.panel_close(true))
			else:
				C.wrong_flash(b, 9999.0)
				info.text = "Jawapan: %d rakaat." % rakaat
				for ob: Button in btns:
					if ob.text == "%d rakaat" % rakaat:
						UI.style_choice(ob, "sah")
				cont.visible = true)
		btns.append(b)
		body.add_child(b)
	body.add_child(info)
	body.add_child(cont)
	await UI.panel({"title": "Berapa rakaat %s?" % nama, "body": body, "buttons": [], "closable": true})


# ---------------------------------------------------------------- the people of the masjid (standing, never praying)

func _spawn_npcs() -> void:
	if _npcs.has("done") or Game.world == null:
		return
	_npc("imam", Vector2(-6, -85), "Imam Haji Rahman", "imam",
		func(): return [C.line("imam_greet"), C.line("imam_waktu")])
	_npc("pak_bilal", Vector2(7, -72), "Pak Bilal Osman", "pak_bilal",
		func():
			var t := _target()
			return [C.line("bilal_talk_open" if C.wuduk_has() else "bilal_noWuduk") if not t.is_empty() else C.line("bilal_talk")])
	_npcs["done"] = true


func _npc(nid: String, at: Vector2, nama: String, look: String, lines: Callable) -> void:
	var n := C.npc({"id": nid, "at": at, "name": nama, "look": look, "anim": "idle", "preset": look})
	_npcs[nid] = n
	var first := nama.split(" ")
	Game.interact.add({"id": "npc_" + nid, "at": at, "radius": 2.4, "label": "Bual dengan %s %s" % [first[0], first[1] if first.size() > 1 else ""],
		"on_use": func():
			if n:
				var dp: Vector3 = Game.player.global_position - n.global_position
				n.rotation.y = atan2(dp.x, dp.z)
				n.call("play", "talk")
			await UI.dialog(lines.call())
			if n:
				n.call("play", "idle")})


# ---------------------------------------------------------------- Rekod Solat (phone app)

func _rekod() -> void:
	if UI.modal_open:
		return
	var r := _rec()
	var body := VBoxContainer.new()
	body.add_theme_constant_override("separation", 6)
	for w: Dictionary in Clock.WAKTU:
		var s: String = r.get(w["id"], "")
		var b := Button.new()
		b.theme_type_variation = "ChoiceSah" if s in ["awal", "lewat"] else ("ChoiceBatal" if s == "tertinggal" else "ChoiceBtn")
		b.text = "%s  ·  %d rakaat  ·  %s" % [w["label"], w["rakaat"], {"awal": "tepat waktu", "lewat": "lewat", "tertinggal": "terlepas"}.get(s, "belum")]
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.focus_mode = Control.FOCUS_NONE
		b.mouse_filter = Control.MOUSE_FILTER_IGNORE
		b.custom_minimum_size = Vector2(0, 52)
		body.add_child(b)
	body.add_child(C.label("Rekod kehadiran di masjid dalam permainan sahaja.", "LabelSmall"))
	await UI.panel({"title": "Rekod Solat  ·  Hari %d" % Clock.day, "body": body, "buttons": [{"label": "Tutup", "value": true, "kind": "ghost"}]})
