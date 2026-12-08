extends "res://tests/review_base.gd"
## Screens the 3 Dec review never reached: kedai purchase, vehicle ride, kerja sapu/pustaka/baju shifts,
## balik rumah 22:00, Dhuha. Run windowed: `--resolution WxH -- --probe=res://tests/review_tour7.gd --sz=d|p`.
const RPU := preload("res://features/roleplay/rp_util.gd")


func run() -> void:
	var only := ""
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--part="): only = a.substr(7)
	for part in ["kedai", "kenderaan", "sapu", "pustaka", "baju", "balik", "dhuha"]:
		if only == "" or part in only.split(","):
			print("PART ", part)
			await call("_" + part)


func _close_all() -> void:
	for i in 30:
		if UI._dlg_ticket == null:
			break
		UI._dialog_press()
		await wait(0.15)
	for i in 6:
		if not UI.modal_open:
			return
		UI.panel_close()
		await wait(0.3)


func _kedai() -> void:
	State.set_v("wang", 5000)
	var kd = RPU.reg["kedai"]
	kd.open_shop("baju")
	await wait(1.0)
	await shot("t7_kedai_baju"); audit("t7_kedai_baju")
	var w0 := int(State.get_v("wang"))
	print("KEDAI buy baju pressed=", press_text(["Beli"]))
	await wait(0.6)
	await shot("t7_kedai_bought")
	print("KEDAI wang %d -> %d" % [w0, int(State.get_v("wang"))])
	press_text(["Kenderaan"])
	await wait(0.6)
	await shot("t7_kedai_kenderaan"); audit("t7_kedai_kenderaan")
	print("KEDAI buy basikal pressed=", press_text(["Beli"]))
	await wait(0.6)
	await shot("t7_kedai_kenderaan_bought")
	for vid in RPU.reg["kenderaan"].JENIS:
		print("KEDAI owns %s=%s" % [vid, RPU.reg["kenderaan"].owns(vid)])
	await _close_all()


func _kenderaan() -> void:
	var kv = RPU.reg["kenderaan"]
	var vid := ""
	for v in kv.JENIS:
		if kv.owns(v): vid = v
	print("KENDERAAN testing ", vid, " mul=", kv.JENIS[vid]["mul"] if vid != "" else 0)
	var road := Vector2(Map.POINTS["spawn"]) + Vector2(0, -2)
	Game.player.teleport(Map.v3(road, 0.5), PI / 2.0)
	await wait(0.6)
	# walking speed baseline
	var p0: Vector3 = Game.player.global_position
	Input.action_press("move_forward"); await wait(1.5); Input.action_release("move_forward")
	var walk := Vector2(Game.player.global_position.x - p0.x, Game.player.global_position.z - p0.z).length()
	Game.player.teleport(Map.v3(road, 0.5), PI / 2.0)
	await wait(0.6)
	kv.mount(vid)
	await wait(0.6)
	await shot("t7_naik"); audit("t7_naik")
	p0 = Game.player.global_position
	Input.action_press("move_forward"); await wait(1.5)
	await shot("t7_naik_jalan")
	Input.action_release("move_forward")
	var ride := Vector2(Game.player.global_position.x - p0.x, Game.player.global_position.z - p0.z).length()
	print("KENDERAAN riding=%s walk=%.2f ride=%.2f ratio=%.2f" % [kv.riding, walk, ride, ride / maxf(walk, 0.01)])
	key(KEY_SHIFT)
	await wait(0.4)
	print("KENDERAAN after shift riding='%s'" % kv.riding)
	# no riding at the masjid
	kv.mount(vid)
	var m: Vector2 = Map.PLACES["masjid"]["c"]
	Game.player.teleport(Map.v3(m, 0.5), 0.0)
	await wait(0.6)
	print("KENDERAAN at masjid riding='%s'" % kv.riding)
	await shot("t7_masjid_turun")


func _sapu() -> void:
	var k = RPU.reg["kerja"]
	var sp = k.sapu
	var at: Vector2 = Map.POINTS["sapuStesen"]
	Game.player.teleport(Map.v3(at, 0.5), 0.0)
	await wait(0.5)
	sp.start()
	await wait(1.0)
	await shot("t7_sapu_mula"); audit("t7_sapu")
	var reach := float(sp.S["SWEEP_REACH"])
	var sweeps := 0
	for l: Dictionary in sp._leaves:
		if l["state"] != 0:
			continue
		var lp: Vector3 = (l["node"] as Node3D).position
		var pp := Vector2(lp.x, lp.z) - Vector2(0, reach)       # stand south of the leaf, facing +Z (yaw 0)
		Game.player.teleport(Vector3(pp.x, Game.world.ground_at(pp.x, pp.y) + 0.3, pp.y), 0.0)
		Game.player.avatar.rotation.y = 0.0
		await wait(0.6)
		sp._cd = 0.0
		sp._sweep()
		sweeps += 1
		if sweeps == 6:
			await shot("t7_sapu_tengah")
	var minsec := float(k.jobs()["sapu"]["minSeconds"])
	while k.secs() < minsec + 0.5 and sp._running:
		await wait(0.5)
	await wait(2.0)
	print("SAPU sweeps=%d own=%d total=%d running=%s" % [sweeps, sp._own, sp._total, sp._running])
	print("SAPU modal=", UI.modal_open)
	await shot("t7_sapu_selesai")
	print("SAPU shot ok"); audit("t7_sapu_selesai")
	print("SAPU wang=", State.get_v("wang"), " kerja=", State.get_v("kerja"))
	await _close_all()
	await autoplay("t7_sapu_after", 6.0, 99)


func _pustaka() -> void:
	var k = RPU.reg["kerja"]
	var pu = k.pustaka
	var tr: Vector2 = pu._troli()
	Game.player.teleport(Map.v3(tr + Vector2(0, 1.5), 0.5), PI)
	await wait(0.5)
	pu.start()
	await autoplay("t7_pustaka_say", 8.0, 99, func(): return not UI.modal_open and Game.interact.busy == false)
	await shot("t7_pustaka_mula"); audit("t7_pustaka")
	var minsec := float(k.jobs()["pustaka"]["minSeconds"])
	var per := (minsec + 1.0) / float(pu._books.size())
	for n in pu._books.size():
		pu._take()
		var rid: String = pu._carry["rak"]
		if n == 0:
			var a: Vector2 = pu._rak_at(rid)
			Game.player.teleport(Map.v3(a + Vector2(0, 1.6), 0.5), PI)
			await wait(0.4)
			await shot("t7_pustaka_bawa")
			for r: Dictionary in pu.P["RAK"]:
				if r["id"] != rid:
					pu._place(r["id"])      # wrong shelf first: must be neutral
					break
			await wait(0.3)
			await shot("t7_pustaka_salah_rak")
		await wait(per)
		pu._place(rid)
	await wait(1.0)
	await shot("t7_pustaka_selesai"); audit("t7_pustaka_selesai")
	print("PUSTAKA done=%d wang=%s" % [pu._done, State.get_v("wang")])
	await autoplay("t7_pustaka_after", 8.0, 99)
	await _close_all()


## Pick a garment set that RP.judge accepts for this frame (brute force over the slot options).
func _solve(W: Dictionary, frame: String) -> Array:
	var per_slot: Array = []
	for s: Dictionary in W["SLOTS"]:
		var gs: Array = [null]
		for g: Dictionary in W["GARMENTS"]:
			if g["slot"] == s["id"] and (g["frames"] as Array).has(frame):
				gs.append(g)
		per_slot.append([s["id"], gs])
	var best: Array = []
	var combos: Array = [{}]
	for ps in per_slot:
		var nxt: Array = []
		for c: Dictionary in combos:
			for g in ps[1]:
				var c2 := c.duplicate()
				if g != null:
					c2[ps[0]] = g
				nxt.append(c2)
		combos = nxt
	for c: Dictionary in combos:
		if RPU.judge(frame, c, W)["done"]:
			for g in c.values():
				best.append(g["label"])
			return best
	return best


func _choice_labels() -> Array:
	var out: Array = []
	for b: Button in buttons():
		if b.theme_type_variation.begins_with("Choice"):
			out.append(b.text)
	out.sort()
	return out


func _frame_for(W: Dictionary, shown: Array) -> String:
	for fr: String in W["ZONES"].keys():
		var labs: Array = []
		for g: Dictionary in W["GARMENTS"]:
			if (g["frames"] as Array).has(fr):
				labs.append(str(g["label"]))
		labs.sort()
		if labs == shown:
			return fr
	return ""


func _baju() -> void:
	var k = RPU.reg["kerja"]
	var bj = k.baju
	var s: Dictionary = k.site("baju")
	Game.player.teleport(Map.v3(s["at"], 0.5), 0.0)
	await wait(0.5)
	var W: Dictionary = bj.W
	bj.start()
	var t0 := Time.get_ticks_msec()
	var served := 0
	var n := 0
	while bj._running and Time.get_ticks_msec() - t0 < 120000:
		await wait(0.6)
		var gb: Button = null
		var stack: Array = [UI.root]
		while not stack.is_empty():
			var c: Node = stack.pop_back()
			for ch in c.get_children(): stack.append(ch)
			if c is Button and (c as Button).text == "Sudah Kemas" and (c as Button).is_visible_in_tree(): gb = c
		if gb != null:
			if n < 2:
				await shot("t7_baju_%d" % n); audit("t7_baju")
			var fr := _frame_for(W, _choice_labels())
			var sol := _solve(W, fr) if fr != "" else []
			for lab in sol:
				for b: Button in buttons():
					if b.text == lab:
						b.pressed.emit()
						break
				await wait(0.05)
			await wait(0.3)
			if n < 2:
				await shot("t7_baju_siap_%d" % n)
			print("BAJU customer %d frame=%s sol=%s go_enabled=%s" % [n, fr, sol, not gb.disabled])
			if not gb.disabled:
				await wait(4.0)  # a real child takes a while to choose; shifts under minSeconds pay 0
				gb.pressed.emit()
				served += 1
			else:
				press_text(["Berhenti"])
			n += 1
		elif UI.modal_open or Game.interact.busy:
			if not press_text(["Seterusnya", "Teruskan", "Bagus", "Faham"]):
				key(KEY_ENTER)
	await wait(1.0)
	await shot("t7_baju_selesai")
	print("BAJU served=%d running=%s wang=%s kerja=%s" % [served, bj._running, State.get_v("wang"), State.get_v("kerja")])
	await autoplay("t7_baju_after", 8.0, 99)
	await _close_all()


func _balik() -> void:
	await _close_all()
	State.update("cerita", func(c: Dictionary): c["tamat"] = true)  # the story keeps its own nights
	print("BALIK pre modal=%s busy=%s frozen=%s paused=%s" % [UI.modal_open, Game.interact.busy, Game.player.frozen, Clock.paused])
	var far: Vector2 = Map.POINTS["sapuStesen"]
	Game.player.teleport(Map.v3(far, 0.5), 0.0)
	Clock.set_hour(21.7, Clock.day)
	await wait(1.5)
	await shot("t7_balik_amaran")
	Clock.set_hour(21.995, Clock.day)
	var t := 0.0
	var r = RPU.reg["rumah"]
	while t < 8.0 and not r._sent:
		await wait(0.3); t += 0.3
	await wait(2.5)
	var p: Vector3 = Game.player.global_position
	var want: Vector2 = r.balik_spot()
	print("BALIK sent=%s hour=%.2f at=%s want=%s dist=%.2f frozen=%s" % [r._sent, Clock.hour, p, want, Vector2(p.x, p.z).distance_to(want), Game.player.frozen])
	await shot("t7_balik_rumah"); audit("t7_balik")


func _dhuha() -> void:
	await _close_all()
	var C := preload("res://features/ibadah/common.gd")
	var ss = feat("solat_sunat")
	Clock.set_hour(9.0, Clock.day + 1)
	await wait(0.5)
	C.wuduk_set(true, "selesai")
	Game.player.teleport(Map.v3(Map.POINTS["surauSaf"] + Vector2(0, 3.0), 0.8), PI)
	await wait(1.0)
	print("DHUHA available=", ss.available("dhuha"))
	if not ss.available("dhuha"):
		print("DHUHA why: praying=%s target=%s time_ok=%s done=%s niat=%s" % [feat("solat")._praying, feat("solat").target(), ss._time_ok("dhuha"), ss._done(), not ss._niat_for("dhuha").is_empty()])
	ss._mula("dhuha", "surau")
	var n := 0
	var t := 0.0
	var s = feat("solat")
	while t < 45.0:
		await wait(0.7); t += 0.7
		if s._choosing:
			await shot("t7_dhuha_%02d_saf" % n); n += 1
			s._pick_slot(s._nearest_free(Game.player.global_position))
		elif UI.modal_open:
			await shot("t7_dhuha_%02d" % n); n += 1
			if n < 8: audit("t7_dhuha")
			if not (press_text(["Saya sudah berniat", "Seterusnya", "Faham", "Teruskan", "Mula", "Sambung", "Selesai", "Siap"]) or press_choice()):
				key(KEY_ENTER)
		elif not s._praying:
			break
	await shot("t7_dhuha_end")
	print("DHUHA done sunat=%s mata=%s" % [State.get_v("sunat"), State.get_v("mata")])
