extends Node
## Rumah: Mak at Rumah Saya (the family home), claim one of the 9 row houses, place bought furniture, sleep at night.
##   * Claim: stand at an empty house door -> "Tuntut Rumah Kosong" -> State rumah = "rumah_N" (one per player).
##   * Perabot: bought in the Kedai Baju (tab Perabot); placed from the house panel. The free katil is always there.
##     Pieces are boxes in the colours of roleplay_rumah.json. If the world has no walkable interior yet
##     (Game.world.interior(x, z) missing/false) they show in the top-down room picture inside the house panel instead.
##   * Tidur: only at night (21:30 -> 05:30, OPEN_CLOCK). You wake at 05:30, before Subuh. Event: Bus "rumah_tidur" {day}.
##   QADA FIX (kept from the web build): sleeping closes any open prayer window FIRST (waktu_tamat is emitted so the solat
##   record can mark it missed), so a window can never carry into the next morning and be prayed "late" for free.
##   BALIK RUMAH (G-011, from the Roblox game): 21:45 warning toast; at 22:00 the screen fades and the child is put beside
##   their bed (their claimed house, if walkable) or at their house door (claimed house / family home), vehicle dismounted.
##   If the player is busy (panel/dialog, minigame, interact.busy, frozen, clock paused) it waits and happens the moment they
##   are free, any time until dawn (05:30). Once per night. Skipped while the story is still running (cerita owns the night).
## Port of web/src/features/rumah.js.

const RP := preload("res://features/roleplay/rp_util.gd")

var id := "rumah"
var order := 20

var D: Dictionary                       # roleplay_rumah.json
var sleeping := false
var _furn: Node3D
var _signs: Array = []
const AMARAN_AT := 21.75
const BALIK_AT := 22.0
var _warned := false
var _sent := false
var _going := false


## Top-down room picture (12 x 8 m) with the placed pieces. Used in the house panel.
class RoomView extends Control:
	var owner_node: Node

	func _draw() -> void:
		var k := size.x / 12.0
		draw_rect(Rect2(Vector2.ZERO, size), Color("e9dcc4"))
		draw_rect(Rect2(Vector2.ZERO, size), Color("b49a74"), false, 3.0)
		for pid: String in owner_node.D["PERABOT"]:
			if not owner_node.placed(pid):
				continue
			var d: Dictionary = owner_node.D["PERABOT"][pid]
			var off: Array = d["off"]
			var sz: Array = d["size"]
			var c := Vector2((6.0 + float(off[0])) * k, (4.0 + float(off[1]) * 0.8) * k)
			var w := maxf(float(sz[0]), float(sz[2])) * k
			var h := minf(minf(float(sz[0]), float(sz[2])), 1.6) * k
			draw_rect(Rect2(c - Vector2(w, h) / 2.0, Vector2(w, h)), RP.col(d["colour"]))
			var f := ThemeDB.fallback_font
			var nm := str(d["nama"])
			var ts := f.get_string_size(nm, HORIZONTAL_ALIGNMENT_LEFT, -1, 11)
			draw_string(f, c + Vector2(-ts.x / 2.0, 4.0), nm, HORIZONTAL_ALIGNMENT_LEFT, -1, 11, Color.WHITE)


static func is_night(h: float) -> bool:
	return h >= 21.5 or h < 5.5


func setup() -> void:
	RP.reg["rumah"] = self
	D = Data.table("roleplay_rumah")
	var sp: Vector2 = Map.POINTS["spawn"]
	var mak_at := sp + Vector2(3.5, 2.4)
	RP.npc({"id": "mak", "name": "Mak", "at": mak_at, "face": -2.4, "preset": "mak"})
	Game.interact.add({"id": "rumah-mak", "at": mak_at, "radius": 2.8, "label": "Bual dengan Mak",
		"on_use": func(): await RP.say(["mak.tidur" if is_night(Clock.hour) else ("mak.chat1" if int(Clock.hour * 60.0) % 2 == 0 else "mak.chat2")])})
	# family home: panel from the door (the bed is inside the building)
	var home: Dictionary = Map.PLACES["rumahSaya"]
	Game.interact.add({"id": "rumah-saya", "at": home["door"], "radius": 2.8, "label": "Rumah Keluarga (perabot & tidur)",
		"on_use": func(): await open_rumah("Rumah Keluarga")})
	_bind_bed()
	for r: Dictionary in Map.RUMAH:
		var rid: String = r["id"]
		Game.interact.add({"id": "rumah-tuntut-" + rid, "at": r["door"], "radius": 3.0, "label": "Tuntut Rumah Kosong",
			"enabled": func(): return _mine().is_empty(),
			"on_use": _claim.bind(r)})
		Game.interact.add({"id": "rumah-saya-" + rid, "at": r["door"], "radius": 3.0, "label": "Rumah Saya",
			"enabled": func(): return State.get_v("rumah") == rid,
			"on_use": func(): await open_rumah("Rumah Saya")})
	Bus.on("state_perabot", _render_furniture)
	Bus.on("state_rumah", func():
		_bind_bed()
		_render_signs()
		_render_furniture())
	_render_signs()
	_render_furniture()


func _mine() -> Dictionary:
	for r: Dictionary in Map.RUMAH:
		if r["id"] == State.get_v("rumah"):
			return r
	return {}


func placed(pid: String) -> bool:
	var d: Dictionary = D["PERABOT"][pid]
	return d.get("percuma", false) or (State.get_v("perabot") as Dictionary).get(pid, false)


func _enterable() -> bool:
	var m := _mine()
	if m.is_empty() or Game.world == null or not Game.world.has_method("interior"):
		return false
	return bool(Game.world.interior(m["c"].x, m["c"].y))


func _home_c() -> Vector2:
	return (_mine()["c"] as Vector2) if _enterable() else (Map.PLACES["rumahSaya"]["c"] as Vector2)


func _bed_at() -> Vector2:
	if _enterable():
		var off: Array = D["KATIL_OFF"]
		return (_mine()["c"] as Vector2) + Vector2(float(off[0]), float(off[1]))
	return Map.POINTS["rumahKatil"]


func _bind_bed() -> void:
	Game.interact.remove("rumah-katil")
	Game.interact.add({"id": "rumah-katil", "at": _bed_at(), "radius": 2.4, "label": "Tidur", "on_use": tidur})


# ------------------------------------------------------------------ furniture (3D boxes inside a walkable house)

func _render_furniture() -> void:
	if _furn:
		_furn.queue_free()
		_furn = null
	if not _enterable():
		return
	_furn = Node3D.new()
	Game.world.add_child(_furn)
	var c := _home_c()
	var y: float = Game.world.ground_at(c.x, c.y)
	for pid: String in D["PERABOT"]:
		if not placed(pid):
			continue
		var d: Dictionary = D["PERABOT"][pid]
		var sz: Array = d["size"]
		var off: Array = d["off"]
		var m := RP.box_mesh(_furn, Vector3(sz[0], sz[1], sz[2]), RP.col(d["colour"]),
			Vector3(c.x + float(off[0]), y + float(sz[1]) / 2.0 + 0.02, c.y + float(off[1])))
		if d.get("neon", false):
			(m.material_override as StandardMaterial3D).emission = RP.GOLD
		if d.has("top"):
			RP.box_mesh(_furn, Vector3(float(sz[0]) * 0.94, 0.12, float(sz[2]) * 0.7), RP.col(d["top"]),
				Vector3(m.position.x, y + float(sz[1]) + 0.08, m.position.z + float(sz[2]) * 0.12))


func _render_signs() -> void:
	for s: Node in _signs:
		s.queue_free()
	_signs.clear()
	for r: Dictionary in Map.RUMAH:
		var own: bool = r["id"] == State.get_v("rumah")
		_signs.append(RP.sign_post((r["door"] as Vector2) + Vector2(2.4, -0.5), "Rumah Saya" if own else "Rumah Kosong",
			RP.GOLD if own else Color("9aa6b8"), 1.3))


# ------------------------------------------------------------------ claim

func _claim(r: Dictionary) -> void:
	await RP.say(["rumah.tuntut"])
	var ok: Variant = await RP.panel({"title": "Tuntut rumah ini?", "closable": true,
		"body": "Kamu boleh tinggal di sini, hiaskan dengan perabot, dan tidur pada waktu malam. Satu rumah sahaja untuk setiap pemain.",
		"buttons": [{"label": "Tidak, belum", "value": false, "kind": "ghost"}, {"label": "Ya, tuntut!", "value": true, "kind": "sah"}]})
	if ok != true:
		return
	State.set_v("rumah", r["id"])
	AudioBus.sfx("kad")
	UI.toast("Kamu kini ada rumah sendiri!", "sah")
	Bus.emit_event("rumah_tuntut", {"id": r["id"]})
	await RP.say(["rumah.baru"])


# ------------------------------------------------------------------ house panel (perabot + tidur)

func open_rumah(title: String) -> void:
	var body := VBoxContainer.new()
	body.add_theme_constant_override("separation", 8)
	var view := RoomView.new()
	view.owner_node = self
	view.custom_minimum_size = Vector2(336, 224)
	view.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	var R := {}  # lambdas capture locals by value, so a lambda that re-calls itself must go through a reference
	R.render = func():
		for c in body.get_children():
			body.remove_child(c)
			if c != view:
				c.queue_free()
		var night := is_night(Clock.hour)
		body.add_child(RP.lbl("Sudah malam. Boleh tidur." if night else "Masih siang. Tidur hanya pada waktu malam.", "LabelBold"))
		body.add_child(UI.button("Tidur", "gold" if night else "ghost", UI.panel_close.bind("tidur")))
		body.add_child(view)
		view.queue_redraw()
		body.add_child(RP.lbl("Perabot", "LabelBold"))
		for pid: String in D["PERABOT"]:
			var d: Dictionary = D["PERABOT"][pid]
			var has: bool = d.get("percuma", false) or (State.get_v("owned") as Dictionary).get(pid, false)
			var on := placed(pid)
			var sub := "Percuma" if d.get("percuma", false) else (("Sedang diletak" if on else "Dalam stor") if has else "Beli di Kedai Baju, tab Perabot")
			var act: Control = null
			if has and not d.get("percuma", false):
				act = UI.button("Simpan" if on else "Letak", "ghost" if on else "sah", func():
					State.update("perabot", func(p: Dictionary): p[pid] = not p.get(pid, false))
					AudioBus.sfx("kad")
					R.render.call())
			body.add_child(RP.row(RP.swatch(RP.col(d["colour"]) if has else RP.BATAL, Vector2(36, 36)), str(d["nama"]), sub, act))
	R.render.call()
	var r: Variant = await RP.panel({"title": title, "body": body, "wide": true, "buttons": [{"label": "Tutup", "value": null, "kind": "ghost"}]})
	if r == "tidur":
		await tidur()


# ------------------------------------------------------------------ sleep

func tidur() -> void:
	if sleeping:
		return
	if Game.net:
		UI.toast("Dalam bilik bersama, masa berjalan untuk semua. Tidur boleh bila main sendiri.", "info")
		return
	if not is_night(Clock.hour):
		UI.toast("Belum masa tidur. Tunggu malam (selepas 21:30).", "batal")
		return
	sleeping = true
	Clock.pause("tidur")
	Game.player.freeze()
	# QADA FIX: expire every open prayer window now, as the clock would have. waktu_tamat lets the solat record mark it missed.
	for wid: String in (Clock._azan_at as Dictionary).keys():
		var w: Dictionary = Clock._find(wid)
		Clock._azan_at.erase(wid)
		Bus.emit_event("waktu_tamat", {"waktu": w})
	var before_midnight: bool = Clock.hour >= 21.5
	await UI.fade(true, 0.7)
	await get_tree().create_timer(0.6).timeout
	var nd: int = Clock.day + 1 if before_midnight else Clock.day
	Clock.set_hour(float(D["BANGUN_AT"]), nd)
	if before_midnight:
		Bus.emit_event("clock_day", {"day": nd})
	Clock.resume("tidur")
	Bus.emit_event("rumah_tidur", {"day": nd})
	await get_tree().create_timer(0.4).timeout
	await UI.fade(false, 0.7)
	Game.player.unfreeze()
	UI.toast("Selamat pagi! %s, Hari %d. Sekejap lagi Subuh." % [Clock.hari, Clock.day], "gold")
	sleeping = false


# ------------------------------------------------------------------ balik rumah at 22:00

func _after_hours() -> bool:
	return Clock.hour >= BALIK_AT or Clock.hour < float(D["BANGUN_AT"])


func _story_running() -> bool:
	if get_parent() == null or not get_parent().has_node("cerita"):
		return false
	var c: Variant = State.get_v("cerita")
	return not (c is Dictionary and (c.get("tamat", false) or (c.get("selesai", {}) as Dictionary).size() >= 7))


func _process(_dt: float) -> void:
	if not Game.started or Game.player == null or Game.net:  # a room: nobody is sent home, the night is short
		return
	var h: float = Clock.hour
	if h >= float(D["BANGUN_AT"]) and h < AMARAN_AT:       # daytime: re-arm for tonight
		_warned = false
		_sent = false
		return
	if h >= AMARAN_AT and h < BALIK_AT and not _warned:
		_warned = true
		UI.toast("Sudah hampir pukul 10 malam. Sila balik rumah.", "gold", 4.0)
		AudioBus.voice("rumah.amaran", "Dah nak pukul sepuluh malam, sayang. Mula-mula balik rumah, ya.")
	if _after_hours() and not _sent and not _going and not sleeping and not _story_running():
		if UI.modal_open or Game.interact.busy or Game.player.frozen or Clock.paused:
			return                                             # busy: try again next frame, until dawn
		_balik()


## Where the child is put: beside the bed of their own walkable house, else a house door (claimed house or family home).
func balik_spot() -> Vector2:
	if _enterable():
		return _bed_at() + Vector2(1.6, 0.0)
	if not _mine().is_empty():
		return (_mine()["door"] as Vector2) + Vector2(0, 1.5)
	return (Map.PLACES["rumahSaya"]["door"] as Vector2) + Vector2(0, 1.5)


func _balik() -> void:
	_going = true
	_sent = true
	Game.player.freeze()
	Clock.pause("balik")
	await UI.fade(true, 0.6)
	var kd: Node = RP.reg.get("kenderaan")
	if kd != null and kd.riding != "":
		kd.dismount()
	var at := balik_spot()
	Game.player.teleport(Map.v3(at, Game.world.ground_at(at.x, at.y) + 0.1))
	Game.player.face_towards(Map.v3(at + Vector2(0, -3)))
	await get_tree().create_timer(0.4).timeout
	Clock.resume("balik")
	await UI.fade(false, 0.6)
	Game.player.unfreeze()
	UI.toast("Sudah lewat malam. Kamu dibawa balik rumah. Boleh tidur.", "gold", 4.0)
	AudioBus.voice("rumah.balik", "Dah lewat malam. Mak bawa kamu balik. Tidur dulu, esok sambung main.")
	_going = false
