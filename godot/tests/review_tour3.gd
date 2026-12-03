extends "res://tests/review_base.gd"
## Solat fardhu (masjid) + Dhuha sunat (surau)
const C := preload("res://features/ibadah/common.gd")
func drive(prefix: String, secs: float) -> void:
	var n := 0
	var t := 0.0
	while t < secs:
		await wait(0.7); t += 0.7
		var s = feat("solat")
		if s._choosing:
			for i in s._slots.size():
				var sp: Vector3 = s._slots[i]["pos"]
				print("SLOT %s %d %s solid=[%s] taken=%s" % [prefix, i, sp, solid_at(sp), s._slots[i]["taken"]])
			await shot("%s_%02d_saf" % [prefix, n]); n += 1
			if n < 3: audit(prefix + "_saf")
			s._pick_slot(s._nearest_free(Game.player.global_position))
		elif UI.modal_open:
			await shot("%s_%02d" % [prefix, n]); n += 1
			if n < 6: audit(prefix + "_modal")
			if not (press_text(["Saya sudah berniat","Seterusnya","Faham","Teruskan","Mula","Sambung","Selesai","Siap"]) or press_choice()):
				key(KEY_ENTER)
		elif not s._praying:
			break
func run() -> void:
	var nw: Dictionary = Clock.next_waktu()
	print("NEXT ", nw)
	Clock.set_hour(float(nw["clock"]) - 0.02, 2)
	await wait(4.0)
	print("TARGET ", feat("solat")._target())
	C.wuduk_set(true, "selesai")
	Game.player.teleport(Map.v3(Map.POINTS["masjidSaf"] + Vector2(0, 3.0), 1.2), PI)
	await wait(1.0)
	await shot("solat_00_masjid")
	var s = feat("solat")
	s._pray("masjid")
	await drive("solat", 60.0)
	await shot("solat_end")
	print("SOLAT done rec=%s mata=%s praying=%s" % [State.get_v("solat"), State.get_v("mata"), s._praying])
	# dhuha sunat at surau
	var ss = feat("solat_sunat")
	Clock.set_hour(9.0, 3)
	C.wuduk_set(true, "selesai")
	Game.player.teleport(Map.v3(Map.POINTS["surauSaf"] + Vector2(0, 3.0), 0.8), PI)
	await wait(1.0)
	print("DHUHA available=", ss.available("dhuha"))
	ss._mula("dhuha", "surau")
	await drive("dhuha", 40.0)
	await shot("dhuha_end")
