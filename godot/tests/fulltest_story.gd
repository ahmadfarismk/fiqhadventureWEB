extends "res://tests/fulltest_base.gd"
## G-021: fresh save -> title "Main" -> prologue -> Bab 1 played for real (wuduk, Aisyah, kelas, tidur) ->
## Bab 2-6 skipped objective by objective -> Bab 7 kuiz -> epilog. Logs clock/day/wuduk around the story "Tidur".


func _main() -> void:
	await wait(1.0)
	State.data = State.fresh()
	State.set_v("cerita", {"bab": 0, "step": 0, "done": {}, "selesai": {}, "prolog": false})
	Clock._fired.clear(); Clock._azan_at.clear()
	Clock.set_hour(5.75, 1)
	await shot("st_title"); audit("st_title")
	get_parent().get_node("Hud")._start()   # = pressing "Main"
	await run()
	print("FT story done -> quit")
	get_tree().quit()


func _cer() -> Node: return feat("cerita")


## Use a story prompt like the child (E / tap). If nothing starts (nested Interact.run while busy), log it and
## call its on_use directly so the rest of the story can still be tested.
func story_use(id: String, at: Vector2, off: Vector2) -> bool:
	var before := str(_cer()._cur.get("id", "-"))
	var ok := await use_prompt(id, at, off)
	await wait(1.0)
	var started := UI._dlg_ticket != null or UI.modal_open
	log_("STORY PROMPT %s used=%s -> dialog/modal started=%s (objective %s)" % [id, ok, started, before])
	if ok and not started and Game.interact._prompts.has(id):
		log_("  BUG: prompt %s did nothing; calling on_use directly" % id)
		Game.interact._prompts[id]["on_use"].call()
		await wait(0.5)
	return ok


func run() -> void:
	# --- prologue, auto-advance dialogues, a frame every 1.5 s
	var t := 0.0
	var n := 0
	while t < 90.0 and not State.get_v("cerita").get("prolog", false):
		await wait(0.5); t += 0.5
		if int(t * 2) % 3 == 0:
			await shot("st_prolog_%02d" % n); n += 1
			if n == 6: audit("st_prolog")
		if UI._dlg_ticket != null:
			UI._dialog_press()
	log_("prolog done=%s after %.1fs hour=%.2f day=%d player=%s frozen=%s" % [State.get_v("cerita").get("prolog"), t, Clock.hour, Clock.day, Game.player.global_position, Game.player.frozen])
	await wait(1.0)
	await shot("st_bab1_card")
	# bab card + opening lines
	await drain(25.0)
	await wait(0.5)
	await shot("st_bab1_start"); audit("st_bab1_start")
	log_("bab1 cur=%s objective=%s" % [_cer()._cur.get("id", "-"), _cer()._cur.get("text", "-")])
	var y0 := Game.player.global_position.y
	await wait(2.0)
	log_("player y after 2s: %.2f -> %.2f (ground %.2f)" % [y0, Game.player.global_position.y, Game.world.ground_at(Game.player.global_position.x, Game.player.global_position.z)])

	# --- Bab 1: wuduk at a real tap through the prompt
	var w = C.wuduk
	var tap: Dictionary = w._taps[2]
	var ok := await use_prompt("wuduk_paip_2", Vector2(tap["stand"].x, tap["stand"].z), Vector2.ZERO)
	await wait(0.5)
	await shot("st_wuduk")
	log_("wuduk prompt=%s sah=%s" % [ok, await drive_wuduk(w)])
	await drain(15.0)
	await wait(0.5)
	log_("after wuduk cur=%s mata=%s" % [_cer()._cur.get("id", "-"), State.get_v("mata")])

	# --- Aisyah
	var at: Vector2 = _cer()._pos(_cer()._cur.get("at"))
	ok = await story_use("cerita_talk_kawan", at + Vector2(1.5, 0), Vector2(0, 0.8))
	await wait(0.6); await shot("st_aisyah")
	await drain(25.0)
	log_("aisyah prompt=%s cur=%s" % [ok, _cer()._cur.get("id", "-")])

	# --- Kelas (the shorter of the two allowed lessons)
	var k = C.kelas
	ok = await use_prompt("kelas_papan", Map.POINTS["kelasPapan"], Vector2(0, 1.5))
	log_("kelas prompt=%s" % ok)
	await until(func(): return UI._dlg_ticket != null or UI._panels.size() > 0, 6.0)
	while UI._dlg_ticket != null:
		UI._dialog_press(); await wait(0.15)
	await until(func(): return UI._panels.size() > 0, 5.0)
	await wait(0.6)
	await shot("st_kelas_picker"); audit("st_kelas_picker")
	UI.panel_close("d1_kelas_hadas_besar")
	await drive_lesson(k)
	await drain(20.0)
	await until(func(): return not k._running, 8.0)
	await drain(10.0)
	log_("after kelas cur=%s kelas=%s hour=%.2f" % [_cer()._cur.get("id", "-"), State.get_v("kelas").keys(), Clock.hour])

	# --- Tidur (story) at whatever daytime hour it is now
	C.wuduk_set(true)   # to see whether the story sleep resets wuduk on the new day
	var h0 := Clock.hour
	var d0 := Clock.day
	var open0 := Clock.open_window()
	var got_day := [false]
	Bus.on("clock_day", func(_d = null): got_day[0] = true)
	ok = await story_use("cerita_tidur", Map.POINTS["rumahKatil"], Vector2(0, 0.8))
	await wait(0.5); await shot("st_tidur")
	await drain(20.0)
	await wait(1.0)
	log_("TIDUR prompt=%s before %.2f day %d open=%s -> after %.2f day %d, clock_day fired=%s, wuduk now=%s, solat rec=%s, azan_at=%s" % [
		ok, h0, d0, open0.get("waktu", {}).get("id", "-"), Clock.hour, Clock.day, got_day[0], C.wuduk_has(), State.get_v("solat"), Clock._azan_at])
	await drain(25.0)
	await shot("st_bab2"); audit("st_bab2")
	log_("bab now=%s cur=%s" % [State.get_v("cerita")["bab"], _cer()._cur.get("id", "-")])

	# --- Skip Bab 2..6 objectives (F9 path), keep Bab 7 to the kuiz
	var guard := 0
	while guard < 60:
		guard += 1
		await drain(25.0)
		var s: Dictionary = State.get_v("cerita")
		var cur: Dictionary = _cer()._cur
		if int(s["bab"]) >= 7 and str(cur.get("type", "")) == "kuiz":
			break
		if cur.is_empty():
			await wait(0.5); continue
		if int(s["bab"]) == 7 and str(cur.get("type", "")) == "zone":
			# walk into the Balai zone for real
			var za: Vector2 = _cer()._pos(cur["at"])
			Game.player.teleport(Map.v3(za, Game.world.ground_at(za.x, za.y) + 0.3))
			await wait(1.0)
			continue
		log_("skip bab %s obj %s (%s)" % [s["bab"], cur.get("id"), cur.get("type")])
		_cer()._complete(false)
		await wait(0.6)
	await shot("st_bab7")
	log_("bab7 at kuiz: cur=%s" % _cer()._cur.get("id", "-"))
	var ka: Vector2 = _cer()._pos(_cer()._cur.get("at"))
	ok = await story_use("cerita_kuiz", ka, Vector2(0, 1.0))
	log_("kuiz prompt=%s" % ok)
	for i in 3:
		await until(func(): return UI.modal_open, 6.0)
		await wait(0.6)
		if i == 0:
			await shot("st_kuiz"); audit("st_kuiz")
		if not press_choice():
			UI.panel_close(0)
		await wait(1.2)
	await drain(30.0)
	await wait(1.5)
	await shot("st_epilog"); audit("st_epilog")
	log_("END cerita=%s mata=%s wang=%s modal=%s" % [State.get_v("cerita"), State.get_v("mata"), State.get_v("wang"), UI.modal_open])
	await drain(10.0)
	State.write_now()
