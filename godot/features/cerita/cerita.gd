extends Node
## Cerita (story) feature: "Tujuh Hari Menuju Hari Ilmu" (spec: agent-context/game-designer/godot-story-spec.md section 1).
##
## What this file does
##  * Prologue cutscene (skippable "Langkau"), then hands control to the player.
##  * Chapter/quest runner. All chapter content is DATA in bab.json (Daniel can flesh out Bab 3-7 there).
##    Objective types: event | zone | talk | tidur | kuiz.  Events come from other features through Bus.
##  * Saves progress in State key "cerita" = {bab, step, done:{<bab>_<obj>:true}, selesai:{<bab>:true}, prolog:bool}.
##  * Dialogue text lives in res://data/voice_cerita.json (also looks up voice_roleplay / voice_ibadah by id).
## Red lines: no prayer poses (NPCs only idle/walk/talk/wave/clap); mata is fixed, once per chapter, never for worship;
## no religious wording is written here (the Kuiz Kampung reuses ibadah_kuiz BANK verbatim).
## Debug: F9 skips the current objective. Bus events emitted: cerita_prolog_selesai, cerita_bab_mula, cerita_objektif, cerita_bab_selesai, cerita_tamat.

var id := "cerita"
var order := 60

var _bab: Array = []
var _npcs_cfg: Dictionary = {}
var _scenes: Dictionary = {}
var _epilog: Dictionary = {}
var _lines: Dictionary = {}     # voice id -> {id, who, text}
var _events: Dictionary = {}    # event name -> true (already subscribed)
var _cur: Dictionary = {}       # current objective
var _spawned: Dictionary = {}   # npc nodes for the current objective
var _handles: Array = []        # interact/zone ids to remove when the objective ends
var _busy := false              # a scene/cutscene is running; ignore objective completion until done
var _skip := false
var _skip_btn: Button


func setup() -> void:
	_load_data()
	if State.get_v("cerita") == null:
		State.set_v("cerita", {"bab": 0, "step": 0, "done": {}, "selesai": {}, "prolog": false})
	if Game.started:
		_begin()
	else:
		Bus.on("game_start", func(_d = null): _begin())


# ---------------------------------------------------------------- data

func _load_data() -> void:
	var f := FileAccess.open("res://features/cerita/bab.json", FileAccess.READ)
	var d: Dictionary = JSON.parse_string(f.get_as_text()) if f else {}
	_bab = d.get("bab", [])
	_npcs_cfg = d.get("npcs", {})
	_scenes = d.get("scenes", {})
	_epilog = d.get("epilog", {})
	for n in ["voice_cerita", "voice_roleplay", "voice_ibadah"]:
		var vf := FileAccess.open("res://data/%s.json" % n, FileAccess.READ)
		var arr: Variant = JSON.parse_string(vf.get_as_text()) if vf else []
		if arr is Array:
			for r: Dictionary in arr:
				_lines[str(r["id"])] = r
	for b: Dictionary in _bab:
		for o: Dictionary in b["objectives"]:
			if o.get("type") == "event" and not _events.has(o["event"]):
				_events[o["event"]] = true
				var ev: String = o["event"]
				Bus.on(ev, func(data = null): _on_event(ev, data if data is Dictionary else {}))


func _st() -> Dictionary:
	return State.get_v("cerita")


func _save() -> void:
	State.set_v("cerita", _st())


## A scene id from "scenes" or a single voice id -> array of dialog lines {who, text, voice}.
func _dlg(scene: String) -> Array:
	var out: Array = []
	if scene.is_empty():
		return out
	for lid: String in _scenes.get(scene, [scene]):
		if _lines.has(lid):
			var r: Dictionary = _lines[lid]
			out.append({"who": r["who"], "text": r["text"], "voice": lid})
	return out


func _say(scene: String) -> void:
	var l := _dlg(scene)
	if not l.is_empty() and not _skip:
		await UI.dialog(l)


func _pos(a: Variant) -> Vector2:
	if a is Array:
		return Vector2(float(a[0]), float(a[1]))
	var s := str(a)
	if s.begins_with("door:"):
		return Map.PLACES[s.substr(5)]["door"]
	return Map.POINTS.get(s, Map.POINTS["spawn"])


# bab.json uses short names; map them to Avatar.PRESETS ids.
const PRESET_ALIAS := {"hakim": "ustaz_hakim", "aminah": "ustazah_aminah", "karim": "pak_long", "faiz": "abang_faiz", "sofia": "kak_sofia", "hamid": "pak_hamid", "bilal": "pak_bilal"}

func _look(key: String) -> Variant:
	return _look_of(_npcs_cfg.get(key, {}))

func _look_of(cfg: Dictionary) -> Variant:
	var l: Variant = cfg.get("look", {})
	if l is Dictionary and l.has("preset"):
		return PRESET_ALIAS.get(l.preset, l.preset)
	return l


# ---------------------------------------------------------------- flow

func _begin() -> void:
	if not _st().get("prolog", false):
		await _prolog()
	var s := _st()
	if s["bab"] < 1:
		s["bab"] = 1
		s["step"] = 0
		_save()
		await _start_bab(1, true)
	else:
		await _start_bab(int(s["bab"]), false)


func _start_bab(n: int, announce: bool) -> void:
	if n > _bab.size():
		_epilog_start()
		return
	var b: Dictionary = _bab[n - 1]
	if announce:
		await _card("Bab %d — %s" % [n, b["title"]], b["hari"])
		Bus.emit_event("cerita_bab_mula", {"bab": n})
		_busy = true
		await _say_ids(b.get("mula", []))
		_busy = false
	_next_objective()


func _say_ids(ids: Array) -> void:
	var l: Array = []
	for lid: String in ids:
		l.append_array(_dlg(lid))
	if not l.is_empty():
		await UI.dialog(l)


## Title splash "Bab 1 — ..." (auto closes).
func _card(title: String, sub: String) -> void:
	get_tree().create_timer(2.4).timeout.connect(func(): UI.panel_close(null))
	await UI.panel({"title": title, "body": "[center]%s[/center]" % sub, "buttons": [{"label": "Mula", "value": 1, "kind": "gold"}]})


func _next_objective() -> void:
	_cleanup_objective()
	var s := _st()
	var b: Dictionary = _bab[int(s["bab"]) - 1]
	var objs: Array = b["objectives"]
	var i := int(s["step"])
	while i < objs.size() and s["done"].has("%d_%s" % [b["id"], objs[i]["id"]]):
		i += 1
	s["step"] = i
	_save()
	if i >= objs.size():
		_bab_selesai()
		return
	_cur = objs[i]
	UI.objective(str(_cur["text"]))
	Bus.emit_event("cerita_objektif", {"bab": b["id"], "id": _cur["id"]})
	var at := _pos(_cur.get("at", "spawn"))
	if Game.world:
		Game.world.marker(Map.v3(at, 0.0))
	match str(_cur["type"]):
		"zone":
			_zone(at)
		"talk":
			_talk(at)
		"tidur":
			_tidur(at)
		"kuiz":
			_kuiz(at)
		# "event": nothing to place; waits for the Bus event.


func _complete(after_scene := true) -> void:
	if _cur.is_empty() or _busy:
		return
	var o := _cur
	_cur = {}
	_busy = true
	var s := _st()
	var b: Dictionary = _bab[int(s["bab"]) - 1]
	s["done"]["%d_%s" % [b["id"], o["id"]]] = true
	_save()
	if Game.world:
		Game.world.clear_marker()
	UI.objective("")
	if after_scene:
		await _say(str(o.get("scene_done", "")))
	_busy = false
	_next_objective()


func _on_event(name: String, data: Dictionary) -> void:
	if _cur.is_empty() or _busy or _cur.get("type") != "event" or _cur.get("event") != name:
		return
	var m: Dictionary = _cur.get("match", {})
	for k: String in m:
		# Payload may not carry the key (another agent's naming): then accept, never block progress.
		if data.has(k) and not (str(data[k]) in m[k]):
			return
	_complete()


func _bab_selesai() -> void:
	var s := _st()
	var n := int(s["bab"])
	var b: Dictionary = _bab[n - 1]
	_busy = true
	if not s["selesai"].has(str(n)):
		s["selesai"][str(n)] = true
		_save()
		State.add_mata(int(b.get("mata", 0)), "cerita bab %d" % n)  # PLACEHOLDER value, learning reward only
		UI.toast("Bab %d selesai! +%d mata" % [n, int(b.get("mata", 0))], "gold")
	Bus.emit_event("cerita_bab_selesai", {"bab": n})
	_busy = false
	if n >= _bab.size():
		Bus.emit_event("cerita_tamat")
		_epilog_start()
		return
	# "Tidur" already moved the clock to the next morning; start the next chapter.
	s["bab"] = n + 1
	s["step"] = 0
	_save()
	await _start_bab(n + 1, true)


func _epilog_start() -> void:
	UI.objective("")
	if Game.world:
		Game.world.clear_marker()
	_card(str(_epilog.get("title", "Epilog")), str(_epilog.get("text", "")))


func _cleanup_objective() -> void:
	for h: String in _handles:
		if Game.interact:
			Game.interact.remove(h)
	_handles.clear()
	for n: Node in _spawned.values():
		if is_instance_valid(n):
			n.queue_free()
	_spawned.clear()


# ---------------------------------------------------------------- objective types

func _zone(at: Vector2) -> void:
	var zid := "cerita_%s" % _cur["id"]
	_handles.append(zid)
	Game.interact.zone({"id": zid, "at": at, "radius": float(_cur.get("radius", 4.0)), "on_enter": func(): _complete()})


func _spawn_npc(key: String, at: Vector2) -> void:
	if Game.world == null:
		return
	var cfg: Dictionary = _npcs_cfg.get(key, {})
	_spawned[key] = Game.world.npc({"id": "cerita_" + key, "name": cfg.get("name", key), "at": at + Vector2(1.5, 0), "look": _look_of(cfg), "anim": "idle"})


func _talk(at: Vector2) -> void:
	var key := str(_cur["npc"])
	_spawn_npc(key, at)
	var pid := "cerita_talk_%s" % _cur["id"]
	_handles.append(pid)
	var lines := str(_cur.get("lines", ""))
	Game.interact.add({"id": pid, "at": at + Vector2(1.5, 0), "radius": 3.0, "label": "Bercakap dengan %s" % _npcs_cfg.get(key, {}).get("name", key),
		"on_use": func(): await Game.interact.run(func():
			if is_instance_valid(_spawned.get(key)) and Game.player:
				Game.player.face_towards(_spawned[key].global_position)
			await _say(lines)
			_complete())})


func _tidur(at: Vector2) -> void:
	var pid := "cerita_tidur"
	_handles.append(pid)
	var lines := str(_cur.get("lines", ""))
	Game.interact.add({"id": pid, "at": at, "radius": 3.0, "label": "Tidur",
		"on_use": func(): await Game.interact.run(func():
			await _say(lines)
			await UI.fade(true, 0.6)
			var n := int(_st()["bab"])
			Clock.set_hour(6.0, n + 1)  # next morning (days map to Isnin..Ahad)
			await UI.fade(false, 0.6)
			_complete(false))})


## Kuiz Kampung: 3 rounds of multiple choice from ibadah_kuiz BANK (verbatim). Wrong answers are neutral; always finishes.
func _kuiz(at: Vector2) -> void:
	var pid := "cerita_kuiz"
	_handles.append(pid)
	Game.interact.add({"id": pid, "at": at, "radius": 4.0, "label": "Sertai Kuiz Kampung",
		"on_use": func(): await Game.interact.run(_run_kuiz)})


func _run_kuiz() -> void:
	var bank: Dictionary = Data.table("ibadah_kuiz").get("BANK", {})
	var pool: Array = []
	for bab_id: String in bank:
		for q: Array in bank[bab_id].get("mcq", []):
			pool.append(q)
	pool.shuffle()
	var betul := 0
	for i in mini(3, pool.size()):
		var q: Array = pool[i]  # [soalan, betul, salah1, salah2, ms]
		var opts: Array = [q[1], q[2], q[3]]
		opts.shuffle()
		var pick: int = await UI.choice("Kuiz Kampung — Soalan %d / 3" % (i + 1), str(q[0]), opts)
		if pick >= 0 and opts[pick] == q[1]:
			betul += 1
			AudioBus.sfx("betul")
			UI.toast("Betul! Pandainya kamu.", "sah")
		else:
			AudioBus.sfx("salah")
			UI.toast("Tak apa. Jawapan: %s" % q[1], "batal")
		await get_tree().create_timer(0.8).timeout
	UI.toast("Kuiz Kampung: %d / 3 betul" % betul, "gold")
	_complete()


# ---------------------------------------------------------------- prologue

func _prolog() -> void:
	_busy = true
	_skip = false
	var player: Node3D = Game.player
	Clock.pause("cerita_prolog")
	Clock.set_hour(18.83, 1)  # dusk, just before Maghrib
	player.freeze()
	_skip_btn = UI.button("Langkau", "ghost", func(): _skip = true)
	UI.add_to("top_right", _skip_btn)
	var bars := _letterbox()
	await UI.fade(true, 0.01)
	var door := Map.PLACES["rumahSaya"]["door"] as Vector2
	var start := Vector2(door.x, door.y + 26.0)
	player.teleport(Map.v3(start, 0.5), PI)
	var mak: Node3D = Game.world.npc({"id": "cerita_mak", "name": "Mak", "at": start + Vector2(1.6, 0), "look": _look("mak"), "anim": "walk"}) if Game.world else null
	if not _skip:
		await UI.fade(false, 1.2)
		# Wide establishing shot, then follow the child walking to the door (animated by tween; avatars face -Z when yaw PI).
		player.camera_focus(Map.v3(door, 1.0), 14.0, 0.35)
		await _wait(1.6)
		player.camera_focus(player, 5.0, 0.3)
		var tw := create_tween().set_parallel(true)
		tw.tween_property(player, "global_position", Map.v3(door + Vector2(0, 4), 0.5), 5.0)
		if mak:
			tw.tween_property(mak, "global_position", Map.v3(door + Vector2(1.6, 4), 0.5), 5.0)
		if player.avatar:
			player.avatar.play("walk")
		while tw.is_running() and not _skip:
			await get_tree().process_frame
		tw.kill()
	if player.avatar:
		player.avatar.play("idle")
	if mak:
		mak.rotation.y = PI
		mak.play("talk")
	if not _skip:
		AudioBus.sfx("azan_chime")  # sound only; nobody prays on screen
		await _say("prolog")
	# Friends wave from the road.
	var aisyah: Node3D = null
	var hafiz: Node3D = null
	if Game.world and not _skip:
		var road := door + Vector2(-5, 10)
		aisyah = Game.world.npc({"id": "cerita_aisyah_p", "name": "Aisyah", "at": road, "look": _look("aisyah"), "anim": "wave"})
		hafiz = Game.world.npc({"id": "cerita_hafiz_p", "name": "Hafiz", "at": road + Vector2(2, 0), "look": _look("hafiz"), "anim": "wave"})
		player.camera_focus(aisyah, 6.0, 0.25)
		await _say("kawan")
	_skip = true  # end: stop injecting
	for n: Node in [mak, aisyah, hafiz]:
		if is_instance_valid(n):
			n.queue_free()
	await UI.fade(true, 0.5)
	player.camera_release()
	player.teleport(Map.v3(Map.POINTS["rumahKatil"], 0.5), 0.0)
	Clock.set_hour(6.0, 1)  # Isnin pagi
	Clock.resume("cerita_prolog")
	bars.queue_free()
	_skip_btn.queue_free()
	_skip = false  # re-enable dialogue for chapters
	player.unfreeze()
	var s := _st()
	s["prolog"] = true
	_save()
	await UI.fade(false, 0.8)
	_busy = false
	Bus.emit_event("cerita_prolog_selesai")


func _wait(sec: float) -> void:
	var t := 0.0
	while t < sec and not _skip:
		await get_tree().process_frame
		t += get_process_delta_time()


## Black bars top/bottom for the cutscene.
func _letterbox() -> Control:
	var c := Control.new()
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	c.set_anchors_preset(Control.PRESET_FULL_RECT)
	for top in [true, false]:
		var r := ColorRect.new()
		r.color = Color.BLACK
		r.mouse_filter = Control.MOUSE_FILTER_IGNORE
		r.set_anchors_preset(Control.PRESET_TOP_WIDE if top else Control.PRESET_BOTTOM_WIDE)
		if top:
			r.offset_bottom = 70
		else:
			r.offset_top = -70
		c.add_child(r)
	UI.root.add_child(c)
	return c


## Langkau pressed mid-dialogue: feed "continue" keypresses until the dialogue chain ends.
func _process(_dt: float) -> void:
	if _skip and _busy and UI.modal_open and _skip_btn and is_instance_valid(_skip_btn) and _skip_btn.is_inside_tree():
		var e := InputEventKey.new()
		e.keycode = KEY_ENTER
		e.pressed = true
		Input.parse_input_event(e)


func _unhandled_input(e: InputEvent) -> void:
	if e is InputEventKey and e.pressed and not e.echo and e.keycode == KEY_F9 and not _cur.is_empty():
		_complete(false)  # debug: skip current objective
