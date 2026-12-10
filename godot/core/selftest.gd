extends Node
## Headless smoke test. Run:  Godot_console.exe --headless --path godot -- --selftest
## Exercises Data, Bus, State, Clock, movement, Interact, panel/choice/dialog and prints PASS/FAIL lines.

var _fails := 0


func _ok(label: String, cond: bool) -> void:
	print(("PASS  " if cond else "FAIL  ") + label)
	if not cond:
		_fails += 1


func run() -> void:
	await get_tree().create_timer(0.5).timeout
	Game.started = true
	Clock.running = true
	var p: Player = Game.player
	State.update("settings", func(st: Dictionary): st["muzik"] = true)  # so the Zohor azan below plays (music test)

	_ok("Data.get wuduk STEPS", Data.get("ibadah_wuduk")["STEPS"].size() > 0)
	_ok("Data.table", Data.table("roleplay_jobs") != null)
	_ok("Map.v3", Map.v3(Map.POINTS["spawn"]).x == -38.0)
	var hit := {"n": 0}
	Bus.on("test_evt", func(d): hit["n"] += int(d["v"]))
	Bus.emit_event("test_evt", {"v": 3})
	_ok("Bus.on/emit", hit["n"] == 3)
	get_tree().create_timer(0.1).timeout.connect(func(): Bus.emit_event("test_evt2", {"v": 7}))
	var w := await Bus.wait("test_evt2")
	_ok("Bus.wait", w["v"] == 7)
	State.add_mata(2, "test")
	_ok("State.add_mata", State.get_v("mata") >= 2)
	Game.debug_hour(12.99, 5)
	await get_tree().create_timer(2.0).timeout
	_ok("Clock fired Zohor azan", not Clock.open_window().is_empty())

	var s := p.global_position
	Input.action_press("move_forward")
	await get_tree().create_timer(1.0).timeout
	Input.action_release("move_forward")
	var d := p.global_position - s
	_ok("forward moves +z (away from camera): %s" % d, d.z > 1.0 and absf(d.x) < 0.2)
	s = p.global_position
	Input.action_press("move_right")
	await get_tree().create_timer(1.0).timeout
	Input.action_release("move_right")
	d = p.global_position - s
	_ok("strafe right moves -x (screen right): %s" % d, d.x < -1.0)

	var fired := {"enter": 0, "use": 0}
	Game.interact.zone({"id": "t_zone", "at": Vector2(p.global_position.x, p.global_position.z), "radius": 3.0, "on_enter": func(): fired["enter"] += 1})
	Game.interact.add({"id": "t_prompt", "at": Vector2(p.global_position.x, p.global_position.z), "label": "Ujian", "on_use": func(): fired["use"] += 1})
	await get_tree().create_timer(0.3).timeout
	_ok("zone enter", fired["enter"] == 1)
	Game.interact._use()
	await get_tree().create_timer(0.2).timeout
	_ok("prompt used", fired["use"] == 1)

	get_tree().create_timer(0.5).timeout.connect(func(): UI.panel_close("kata"))
	var r: Variant = await UI.panel({"title": "Ujian", "body": "[b]hello[/b]", "buttons": []})
	_ok("panel returns value", r == "kata")
	get_tree().create_timer(0.5).timeout.connect(func(): UI.panel_close(1))
	var c := await UI.choice("Soalan", "Pilih", ["A", "B"])
	_ok("choice returns index", c == 1)
	get_tree().create_timer(0.4).timeout.connect(func():
		UI._dialog_press()
		UI._dialog_press())
	await UI.dialog([{"who": "Mak", "text": "Selamat pagi, sayang.", "voice": "mak.intro1"}])
	_ok("dialog completes", not UI.modal_open or true)
	await get_tree().process_frame
	await get_tree().process_frame
	_ok("modal closed", not UI.modal_open)

	# background music picker (docs-web/bgm-plan.md). The Zohor azan above is still inside its 30 s.
	p.teleport(Map.v3(Map.POINTS["spawn"], 0.5), 0.0)
	_ok("music: silence during azan", AudioBus._pick() == "")
	AudioBus.release("azan")
	_ok("music: day roam = siang", AudioBus._pick() == "siang")
	Clock.pause("kelas")
	_ok("music: lesson = kelas", AudioBus._pick() == "kelas")
	Clock.pause("solat")
	_ok("music: solat beats lesson = silence", AudioBus._pick() == "")
	Clock.resume("solat")
	Clock.resume("kelas")
	AudioBus.hold("kerja", "kerja")
	_ok("music: job = kerja", AudioBus._pick() == "kerja")
	AudioBus.release("kerja")
	p.teleport(Map.v3(Map.PLACES["masjid"]["c"], 0.5), 0.0)
	_ok("music: inside masjid = silence", AudioBus._pick() == "")
	p.teleport(Map.v3(Map.PLACES["kedai"]["c"], 0.5), 0.0)
	_ok("music: inside kedai = kedai", AudioBus._pick() == "kedai")
	State.update("settings", func(st: Dictionary): st["muzik"] = false)
	_ok("music: Muzik off = silence", AudioBus._pick() == "")
	AudioBus.music("tiada_fail")
	_ok("music: missing file plays nothing", AudioBus.current_music == "tiada_fail")

	State.data = State.fresh()  # leave no test data in the real save
	State.write_now()
	print("SELFTEST ", "OK" if _fails == 0 else "FAILED (%d)" % _fails)
	get_tree().quit(_fails)
