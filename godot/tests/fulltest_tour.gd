extends "res://tests/fulltest_base.gd"
## G-021 tour: every phone app, five fardhu prayers through the masjid prompt, a missed prayer + Rekod Solat,
## Kuiz Perpustakaan counter, Kad Ilmu, rumah tidur at night, natural day rollover, kompas.
## Run windowed: `--resolution WxH -- --probe=res://tests/fulltest_tour.gd --sz=d|p [--part=a,b]`.

var _azan := []
var _tamat := []


func run() -> void:
	Bus.on("waktu_azan", func(d = {}): _azan.append(str(d["waktu"]["id"])))
	Bus.on("waktu_tamat", func(d = {}): _tamat.append(str(d["waktu"]["id"])))
	var only := ""
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--part="): only = a.substr(7)
	await drain(8.0)
	for part in ["telefon", "solat", "missed", "kuiz", "rumah", "rollover"]:
		if only == "" or part in only.split(","):
			log_("PART " + part)
			await call("_" + part)
			await drain(10.0)


func _telefon() -> void:
	var t = Game.telefon
	t.open()
	await wait(1.0)
	await shot("tr_telefon"); audit("tr_telefon")
	var ids: Array = []
	for a: Dictionary in t.apps:
		ids.append(a["id"])
	log_("apps: %s" % [ids])
	t.close()
	for a: Dictionary in t.apps.duplicate():
		t.open()
		await wait(0.6)
		var btn: Button = null
		for b: Button in buttons():
			if b.text == str(a["label"]): btn = b
		if btn == null:
			log_("app %s: no button on phone" % a["id"]); t.close(); continue
		btn.pressed.emit()
		await wait(1.4)
		var opened := UI.modal_open or UI._dlg_ticket != null
		await shot("tr_app_" + str(a["id"])); audit("tr_app_" + str(a["id"]))
		log_("app %s opened=%s buttons=%s" % [a["id"], opened, _top_title()])
		# second screen for apps with tabs/levels: press the first non-close choice once
		if a["id"] in ["latihan", "peta", "kenderaan", "pakaian", "tetapan", "kerja"]:
			if press_choice():
				await wait(1.0)
				await shot("tr_app_%s_2" % a["id"]); audit("tr_app_%s_2" % a["id"])
		await drain(8.0, ["Tutup", "Nanti", "OK"])
		await wait(0.4)
		if Game.player.frozen and not UI.modal_open:
			log_("  BUG? player still frozen after app %s closed" % a["id"])


func _pray_now(wid: String, n: int) -> String:
	var s = C.solat
	C.wuduk_set(true)
	var ok := await use_prompt("solat_masjid", Map.POINTS["masjidSaf"], Vector2(0, 1.2))
	if not ok:
		return "no prompt (target=%s)" % s.target()
	await until(func(): return s._choosing or UI.modal_open, 6.0)
	var shots := 0
	var t := 0.0
	while s._praying and t < 90.0:
		if s._choosing:
			await shot("tr_solat_%s_saf" % wid)
			s._pick_slot(s._nearest_free(Game.player.global_position))
		elif UI._dlg_ticket != null:
			UI._dialog_press()
		elif UI.modal_open:
			if n == 1 and shots < 8:
				await shot("tr_solat_%s_%02d" % [wid, shots]); shots += 1
				audit("tr_solat_%s" % wid)
			if not (press_text(["Saya sudah berniat", "Seterusnya", "Faham", "Teruskan", "Mula", "Sambung", "Selesai", "Siap"]) or press_choice()):
				UI.panel_close(true)
		elif n == 1 and shots < 10:
			await shot("tr_solat_%s_%02d_3d" % [wid, shots]); shots += 1
		await wait(0.5); t += 0.5
	await drain(8.0)
	return str(State.get_v("solat").get(str(Clock.day), {}).get(wid, "-"))


func _solat() -> void:
	Clock._fired.clear()   # the save shared with other runs may hold fired azan keys for these days
	var day := Clock.day + 1
	var i := 0
	for w: Dictionary in Clock.WAKTU:
		_azan.clear()
		Clock._azan_at.clear()   # debug jumps leave the previous window open (real-second windows)
		Game.debug_hour(float(w["clock"]) - 0.02, day)
		await wait(3.0)
		var mata0 := int(State.get_v("mata"))
		var wang0 := int(State.get_v("wang"))
		var st := await _pray_now(str(w["id"]), i)
		log_("SOLAT %s day %d azan=%s record=%s mata %d->%d wang %d->%d wuduk_after=%s frozen=%s paused=%s" % [
			w["id"], Clock.day, _azan, st, mata0, int(State.get_v("mata")), wang0, int(State.get_v("wang")), C.wuduk_has(), Game.player.frozen, Clock.paused])
		i += 1
	log_("streak=%s" % State.get_v("streak"))


func _missed() -> void:
	Clock._fired.clear()
	var day := Clock.day + 1
	_tamat.clear()
	Clock._azan_at.clear()
	Game.debug_hour(12.98, day)
	await wait(3.0)
	Clock._azan_at["zohor"] = 148.0  # window is 150 real s: let it run out
	await wait(4.0)
	await shot("tr_missed"); audit("tr_missed")
	log_("MISSED tamat=%s record=%s target=%s streak=%s" % [_tamat, State.get_v("solat").get(str(Clock.day), {}), C.solat.target(), State.get_v("streak")])
	# qada (lewat) through the prompt, outside any window
	var st := await _pray_now("zohor", 1)
	log_("QADA zohor record=%s" % st)
	C.solat._rekod()
	await wait(1.0)
	await shot("tr_rekod"); audit("tr_rekod")
	await drain(5.0)


func _kuiz() -> void:
	Clock.set_hour(10.0, Clock.day + 1)
	var ok := await use_prompt("kuiz_kaunter", Map.POINTS["pustakaKaunter"], Vector2(0, 1.0))
	for i in 12:
		await wait(0.5)
		if UI._dlg_ticket != null: UI._dialog_press()
	await shot("tr_kuiz"); audit("tr_kuiz")
	log_("kuiz counter prompt=%s modal=%s buttons=%s" % [ok, UI.modal_open, _top_title()])
	await drain(6.0, ["Tutup", "Nanti"])
	C.kad.open()
	await wait(1.0)
	await shot("tr_kad"); audit("tr_kad")
	await drain(5.0, ["Tutup"])


func _rumah() -> void:
	var r = RPU.reg["rumah"]
	Clock.set_hour(14.0, Clock.day)
	var ok := await use_prompt("rumah-katil", r._bed_at(), Vector2(0, 0.6))
	await wait(1.0)
	log_("tidur at 14:00 prompt=%s sleeping=%s hour=%.2f" % [ok, r.sleeping, Clock.hour])
	await drain(4.0)
	C.wuduk_set(true)
	_tamat.clear()
	var d0 := Clock.day
	Game.debug_hour(20.49, d0)   # Isyak azan, then sleep without praying
	await wait(3.0)
	Clock.set_hour(22.3, d0)
	ok = await use_prompt("rumah-katil", r._bed_at(), Vector2(0, 0.6))
	await until(func(): return not r.sleeping and Clock.day != d0, 10.0)
	await wait(1.5)
	await shot("tr_bangun"); audit("tr_bangun")
	log_("TIDUR night prompt=%s day %d->%d hour=%.2f tamat=%s wuduk=%s rec_prev=%s" % [ok, d0, Clock.day, Clock.hour, _tamat, C.wuduk_has(), State.get_v("solat").get(str(d0), {})])
	r.open_rumah("Rumah")
	await wait(1.0)
	await shot("tr_rumah"); audit("tr_rumah")
	if press_choice():
		await wait(0.8)
		await shot("tr_rumah_2")
	await drain(5.0, ["Tutup"])


func _rollover() -> void:
	C.wuduk_set(true)
	var d0 := Clock.day
	var got := [false]
	Bus.on("clock_day", func(_d = null): got[0] = true)
	Clock.set_hour(23.995, d0)
	await until(func(): return got[0], 20.0)
	await wait(1.0)
	await shot("tr_rollover"); audit("tr_rollover")
	log_("ROLLOVER day %d->%d clock_day=%s wuduk=%s fired=%s hour=%.2f" % [d0, Clock.day, got[0], C.wuduk_has(), Clock._fired.keys(), Clock.hour])
