extends Node
## Guide: first-time hints for FREE-ROAM play (GuideConfig/GuideService had no linear story). Mak greets once, then an
## objective chain: walk -> wuduk -> solat -> KAFA class -> a job -> buy clothes. Steps tick off from Bus events in ANY
## order (wuduk_sah, solat_selesai, kelas_selesai, kedai_beli, kerja_selesai). Marks flags only, pays nothing.
## STORY MODE: when the cerita feature is running and the story is not finished, the story owns the objective chip and
## this guide stays silent, so the two never fight over UI.objective(). It wakes up on Bus "cerita_tamat" (or from
## Tetapan > Ulang panduan). The one-time boy/girl choice (Kedai.ask_jantina) also happens here, only in free roam.
## Port of web/src/features/guide.js.

const RP := preload("res://features/roleplay/rp_util.gd")

var id := "guide"
var order := 40

var steps: Array = []
var _started := false
var _forced := false
var _last := ""


func setup() -> void:
	RP.reg["guide"] = self
	var P: Dictionary = Map.POINTS
	var L: Dictionary = Map.PLACES
	steps = [
		{"id": "jalan", "label": "Berjalan sekeliling dengan W A S D / joystick", "voice": "guide.jalan", "at": null},
		{"id": "wuduk", "label": "Ambil wuduk di Tempat Wuduk (bila azan)", "voice": "guide.wuduk", "at": L["wuduk"]["door"]},
		{"id": "solat", "label": "Solat di masjid bila masuk waktu", "voice": "guide.solat", "at": L["masjid"]["door"]},
		{"id": "kelas", "label": "Masuk kelas di Sekolah KAFA", "voice": "guide.kelas", "at": L["sekolah"]["door"]},
		{"id": "kerja", "label": "Cari kerja di Papan Kerja, Balai Raya", "voice": "guide.kerja", "at": P["balaiPapan"]},
		{"id": "kedai", "label": "Beli pakaian di Kedai Baju", "voice": "guide.kedai", "at": L["kedai"]["door"]},
	]
	Bus.on("wuduk_sah", func(): _mark("wuduk"))
	Bus.on("solat_selesai", func(): _mark("solat"))
	Bus.on("kelas_selesai", func(): _mark("kelas"))
	Bus.on("kedai_beli", func(): _mark("kedai"))
	Bus.on("kerja_selesai", func(): _mark("kerja"))
	Bus.on("state_firstDone", refresh)
	Bus.on("state_settings", refresh)
	Bus.on("waktu_azan", refresh)
	Bus.on("cerita_tamat", refresh)
	Bus.on("game_start", _begin)


func _on() -> bool:
	return (State.get_v("settings") as Dictionary).get("panduan", true) != false


func _done(sid: String) -> bool:
	var f: Dictionary = State.get_v("firstDone")
	if sid == "kerja":
		return f.get("kerja", false) or f.get("kerja_sapu", false) or f.get("kerja_pustaka", false) or f.get("kerja_baju", false)
	return f.get(sid, false)


func _story_running() -> bool:
	if _forced or get_parent() == null or not get_parent().has_node("cerita"):
		return false
	var c: Variant = State.get_v("cerita")
	if c is Dictionary and (c.get("tamat", false) or (c.get("selesai", {}) as Dictionary).size() >= 7):
		return false
	return true


func _mark(sid: String) -> void:
	if not State.get_v("firstDone").get(sid, false):
		State.update("firstDone", func(f: Dictionary): f[sid] = true)


func _begin() -> void:
	_started = true
	await get_tree().create_timer(0.8).timeout           # let the story (if any) announce itself first
	if _story_running():
		return
	await RP.reg["kedai"].ask_jantina()
	if not State.get_v("firstDone").get("intro", false):
		var sp: Vector2 = Map.POINTS["spawn"]
		Game.player.face_towards(Map.v3(sp + Vector2(3.5, 2.4)))
		await RP.say(["mak.intro1", "mak.intro2", "mak.intro3"])
		State.update("firstDone", func(f: Dictionary): f["intro"] = true)
	refresh()


func refresh() -> void:
	if not _started or not State.get_v("firstDone").get("intro", false) or _story_running():
		return
	var step := {}
	if _on():
		for s: Dictionary in steps:
			if not _done(s["id"]):
				step = s
				break
	if step.is_empty():
		UI.objective("")
		Game.telefon.clear_objective()
		if _on() and not State.get_v("firstDone").get("semua", false):
			State.update("firstDone", func(f: Dictionary): f["semua"] = true)
			RP.say(["mak.done1", "mak.done2"])
		_last = ""
		return
	UI.objective(str(step["label"]))
	if step["at"] != null:
		Game.telefon.set_objective(step["at"], str(step["label"]))
	else:
		Game.telefon.clear_objective()
	if _last != "" and _last != step["id"] and not UI.modal_open:
		AudioBus.voice(str(step["voice"]), str(step["label"]))       # Mak says the next step
	_last = str(step["id"])


## Tetapan > "Ulang panduan permulaan".
func restart() -> void:
	_forced = true
	State.update("firstDone", func(f: Dictionary):
		f.erase("intro")
		f.erase("semua"))
	_begin()


func _process(_dt: float) -> void:
	# "walk" step: ticks once the child has moved ~5 m from the spawn point
	if not _started or State.get_v("firstDone").get("jalan", false) or not State.get_v("firstDone").get("intro", false):
		return
	var o: Vector2 = Map.POINTS["spawn"]
	var p := Game.player.global_position
	if Vector2(p.x, p.z).distance_to(o) > 5.0:
		_mark("jalan")
