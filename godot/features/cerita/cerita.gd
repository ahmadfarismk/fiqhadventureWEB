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
## In a shared room the story waits (its chapters need sleeping to the next morning) and goes on when the child is alone again.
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
var _spawned: Dictionary = {}   # npc nodes this objective spawned (freed on cleanup)
var _talk_to: Dictionary = {}   # key -> npc to face (spawned or resident)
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
	Bus.on("net_joined", _wait_in_room)
	Bus.on("net_alone", func(_d = null):
		if Game.started and not _busy and _cur.is_empty():
			_begin())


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

func _wait_in_room() -> void:
	if _cur.is_empty():
		return
	_cur = {}
	_cleanup_objective()
	UI.objective("")
	if Game.world:
		Game.world.clear_marker()


func _begin() -> void:
	if Game.net:
		return
	var kedai: Node = get_parent().get_node_or_null("kedai")
	if kedai:
		await kedai.ask_jantina()  # before the story, so a girl plays the week as a girl (asks once)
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
	if announce and not Game.net:
		var first: String = str(b["objectives"][0]["text"]) if not b["objectives"].is_empty() else ""
		await _card("Bab %d — %s" % [n, b["title"]], "%s

[b]Mula:[/b] %s" % [b["hari"], first] if first else b["hari"])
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
	var mine := []
	(func(): mine.append(UI._panels.back())).call_deferred()
	get_tree().create_timer(2.4).timeout.connect(func(): mine[0].close(null))  # this card only, not whatever is on top by then
	await UI.panel({"title": title, "body": "[center]%s[/center]" % sub, "buttons": [{"label": "Mula", "value": 1, "kind": "gold"}]})


func _next_objective() -> void:
	_cleanup_objective()
	if Game.net:
		return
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


func _matches(o: Dictionary, name: String, data: Dictionary) -> bool:
	if o.get("type") != "event" or o.get("event") != name:
		return false
	var m: Dictionary = o.get("match", {})
	for k: String in m:
		if not (str(data.get(k, "")) in m[k]):  # a missing key is a mismatch (it used to accept any lesson)
			return false
	return true


func _on_event(name: String, data: Dictionary) -> void:
	if Game.net:
		return  # a room has its own days; nothing done there moves the story
	if not _cur.is_empty() and not _busy and _matches(_cur, name, data):
		_complete()
		return
	# Done ahead of time (e.g. class before meeting Aisyah): remember it so _next_objective skips it later.
	var sv: Variant = State.get_v("cerita")  # null after a save reset (tests)
	if not sv is Dictionary or int(sv.get("bab", 0)) < 1 or int(sv["bab"]) > _bab.size():
		return
	var s: Dictionary = sv
	var b: Dictionary = _bab[int(s["bab"]) - 1]
	for o: Dictionary in b["objectives"]:
		if o != _cur and _matches(o, name, data):
			s["done"]["%d_%s" % [b["id"], o["id"]]] = true
			_save()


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
	if _st().get("epilog", false):
		return  # shown once, not on every load
	_st()["epilog"] = true
	_save()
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
	_talk_to.clear()


# ---------------------------------------------------------------- objective types

func _zone(at: Vector2) -> void:
	var zid := "cerita_%s" % _cur["id"]
	_handles.append(zid)
	Game.interact.zone({"id": zid, "at": at, "radius": float(_cur.get("radius", 4.0)), "on_enter": func(): _complete()})


## Story keys of characters that already stand in the world (spawned by their feature). The story talks to
## that one instead of spawning a twin next to it.
const RESIDENT := {"mak": "mak", "faiz": "faiz", "karim": "karim", "sofia": "kak_sofia", "hakim": "ustaz_hakim", "aminah": "ustazah_aminah"}


## Returns where to put the talk prompt: the resident NPC's spot, or next to the freshly spawned one.
func _spawn_npc(key: String, at: Vector2) -> Vector2:
	if Game.world == null:
		return at
	var resident: Node3D = Game.world.get_npc(RESIDENT.get(key, "")) if RESIDENT.has(key) else null
	if is_instance_valid(resident) and Vector2(resident.global_position.x, resident.global_position.z).distance_to(at) < 8.0:  # far away: the objective marker points here, so spawn the story copy
		_talk_to[key] = resident  # not in _spawned: cleanup must never free a resident
		return Vector2(resident.global_position.x, resident.global_position.z)
	var cfg: Dictionary = _npcs_cfg.get(key, {})
	_spawned[key] = Game.world.npc({"id": "cerita_" + key, "name": cfg.get("name", key), "at": at + Vector2(1.5, 0), "look": _look_of(cfg), "anim": "idle"})
	_talk_to[key] = _spawned[key]
	return at + Vector2(1.5, 0)


func _talk(at: Vector2) -> void:
	var key := str(_cur["npc"])
	var p_at := _spawn_npc(key, at)
	var pid := "cerita_talk_%s" % _cur["id"]
	_handles.append(pid)
	var lines := str(_cur.get("lines", ""))
	Game.interact.add({"id": pid, "priority": 1, "at": p_at, "radius": 3.0, "label": "Bercakap dengan %s" % _npcs_cfg.get(key, {}).get("name", key),
		"on_use": func():  # Interact._use already wraps on_use in run(); a nested run() would be ignored
			if is_instance_valid(_talk_to.get(key)) and Game.player:
				Game.player.face_towards(_talk_to[key].global_position)
			await _say(lines)
			_complete()})


func _tidur(at: Vector2) -> void:
	var pid := "cerita_tidur"
	_handles.append(pid)
	var rh: Node = get_parent().get_node_or_null("rumah")
	if rh and not rh.is_night(Clock.hour):
		UI.objective("Main dan solat di kampung. Selepas 21:30, pulang dan tidur")
	var lines := str(_cur.get("lines", ""))
	Game.interact.add({"id": pid, "priority": 1, "at": at, "radius": 3.0, "label": "Tidur",
		"on_use": func():
			var rumah: Node = get_parent().get_node_or_null("rumah")
			if rumah and rumah.is_night(Clock.hour):
				await _say(lines)  # bedtime line, only when it really is bedtime
			if await _sleep_to_morning():
				_complete(false)})


## Story sleep uses the house's own Tidur (night only, ends open prayer windows, fires clock_day), so the
## story can't skip prayers, keep wuduk overnight or move the day backwards. False when it is not night yet.
func _sleep_to_morning() -> bool:
	var rumah: Node = get_parent().get_node_or_null("rumah")
	if rumah == null:
		return false
	var night: bool = rumah.is_night(Clock.hour)
	await rumah.tidur()  # toasts "Belum masa tidur" itself when it is still day
	return night


## Kuiz Kampung: 3 rounds of multiple choice from ibadah_kuiz BANK (verbatim). Wrong answers are neutral; always finishes.
func _kuiz(at: Vector2) -> void:
	var pid := "cerita_kuiz"
	_handles.append(pid)
	Game.interact.add({"id": pid, "priority": 1, "at": at, "radius": 4.0, "label": "Masuk Kuiz Kampung",
		"on_use": _run_kuiz})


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
	var bars := _letterbox()
	UI.hud_visible(false)  # the letterbox used to cut the HUD in half; the cutscene owns the screen
	_skip_btn = UI.button("Langkau", "ghost", func(): _skip = true)
	bars.add_child(_skip_btn)
	_skip_btn.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT, Control.PRESET_MODE_MINSIZE, 12)
	await UI.fade(true, 0.01)
	var door := Map.PLACES["rumahSaya"]["door"] as Vector2
	# The door faces north (-z) onto the main road (z=24): walk in along the road, then up to the door.
	var path: Array[Vector2] = [door + Vector2(-16, -10), door + Vector2(0, -8), door + Vector2(0, -1)]
	var start: Vector2 = path[0]
	player.teleport(Map.v3(start, _gy(start) + 0.5), PI / 2)
	var home_mak: Node3D = Game.world.get_npc("mak") if Game.world else null  # rumah.gd's Mak; hidden so there is one Mak on screen
	if is_instance_valid(home_mak):
		home_mak.visible = false
	var mak: Node3D = Game.world.npc({"id": "cerita_mak", "name": "Mak", "at": start + MAK_OFS, "look": _look("mak"), "anim": "idle", "face": PI / 2}) if Game.world else null
	if not _skip:
		await UI.fade(false, 1.2)
		# Wide establishing shot, then follow the child walking to the door (animated by tween; avatars face -Z when yaw PI).
		player.camera_focus(Map.v3(door, 1.0), 14.0, 0.35)
		await _wait(1.6)
		player.camera_focus(player, 5.0, 0.3)
		await _walk_pair(player, mak, path)
	var end: Vector2 = path[path.size() - 1]
	player.teleport(Map.v3(end, _gy(end) + 0.5), PI / 2)  # face Mak, who stands at +x
	if player.avatar:
		player.avatar.play("idle")
	if mak:
		mak.position = Map.v3(end + MAK_OFS, _gy(end + MAK_OFS))
		mak.rotation.y = -PI / 2  # face the child (-x)
		mak.play("talk")
	if not _skip:
		AudioBus.hold("azan", "")  # music rests while Mak hears the Maghrib azan
		AudioBus.sfx("azan_chime")  # sound only; nobody prays on screen
		await _say("prolog")
		AudioBus.release("azan")
	# Friends wave from the road.
	var aisyah: Node3D = null
	var hafiz: Node3D = null
	if Game.world and not _skip:
		var road := door + Vector2(-3, -9.5)  # on the main road, facing the house (+z)
		aisyah = Game.world.npc({"id": "cerita_aisyah_p", "name": "Aisyah", "at": road, "look": _look("aisyah"), "anim": "wave", "face": 0.0})
		hafiz = Game.world.npc({"id": "cerita_hafiz_p", "name": "Hafiz", "at": road + Vector2(2, 0), "look": _look("hafiz"), "anim": "wave", "face": 0.0})
		if player.avatar:
			player.avatar.rotation.y = PI  # turn to the road
		player.camera_focus(aisyah, 6.0, 0.25)
		await _say("kawan")
	_skip = true  # end: stop injecting
	player.camera_release()  # before freeing the friend the camera is looking at
	if is_instance_valid(home_mak):
		home_mak.visible = true
	for n: Node in [mak, aisyah, hafiz]:
		if is_instance_valid(n):
			n.queue_free()
	await UI.fade(true, 0.5)
	player.camera_release()
	player.teleport(Map.v3(Map.POINTS["rumahKatil"], 0.5), 0.0)
	Clock.set_hour(6.0, 1)  # Isnin pagi
	Clock.resume("cerita_prolog")
	bars.queue_free()  # also frees _skip_btn
	UI.hud_visible(true)
	_skip = false  # re-enable dialogue for chapters
	player.unfreeze()
	var s := _st()
	s["prolog"] = true
	_save()
	await UI.fade(false, 0.8)
	_busy = false
	Bus.emit_event("cerita_prolog_selesai")


const MAK_OFS := Vector2(1.1, 1.1)  # diagonal: beside the child on both legs of the walk (1.4, 0.4 walked through them)
const WALK_SPEED := 3.0  # calm stroll; the walk cycle reads right at 3-4 m/s


func _gy(p: Vector2) -> float:
	return Game.world.ground_at(p.x, p.y) if Game.world else 0.0


## Walk the child along `path` on the ground (Mak keeps her offset), facing the way they move. Stops on Langkau.
func _walk_pair(player: Node3D, mak: Node3D, path: Array[Vector2]) -> void:
	if player.avatar:
		player.avatar.play("walk")
	if mak:
		mak.play("walk")
	var cur: Vector2 = path[0]
	for i in range(1, path.size()):
		var to: Vector2 = path[i]
		while cur.distance_to(to) > 0.05 and not _skip:
			var d := to - cur
			cur += d.normalized() * minf(d.length(), WALK_SPEED * get_process_delta_time())
			var yaw := atan2(d.x, d.y)
			player.global_position = Map.v3(cur, _gy(cur) + 0.5)
			if player.avatar:
				player.avatar.rotation.y = lerp_angle(player.avatar.rotation.y, yaw, 0.15)
			if mak:
				var m := cur + MAK_OFS
				mak.position = Map.v3(m, _gy(m))
				mak.rotation.y = lerp_angle(mak.rotation.y, yaw, 0.15)
			await get_tree().process_frame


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
	if e is InputEventKey and e.pressed and not e.echo and e.keycode == KEY_F9 and not _cur.is_empty() and OS.is_debug_build():
		_complete(false)  # debug: skip current objective
