extends "res://tests/fulltest_base.gd"
## G-021: kelas Rehat -> "Simpan & keluar" -> reopen resumes at the next part.


func run() -> void:
	var k = C.kelas
	State.set_v("kelas", {})
	k.run_lesson("silibus_hadas")
	var t := 0.0
	var saw := false
	while t < 240.0:
		await wait(0.12); t += 0.12
		if UI._dlg_ticket != null:
			UI._dialog_press(); continue
		var sk := _findb(k._content, "Simpan & keluar")
		if sk:
			saw = true
			await shot("rehat"); audit("rehat")
			log_("REHAT shown at part %d/%d state=%s" % [k._part_i, k._part_n, State.get_v("kelas").get("silibus_hadas")])
			sk.pressed.emit()
			break
		var nxt := _findb(k._content, "Seterusnya")
		if nxt:
			nxt.pressed.emit(); continue
		var it: Dictionary = k._cur
		match str(it.get("type", "")):
			"quiz":
				for o: Dictionary in it["q"]["options"]:
					if o.get("correct", false):
						var b := _findb(k._content, str(o["label"]))
						if b: b.pressed.emit()
				await wait(0.7)
			"check":
				for o: Button in _allb(k._content):
					if o.theme_type_variation == "ChoiceBtn": o.pressed.emit()
				await wait(0.7)
			_:
				press_choice()
	await wait(2.0)
	await drain(5.0)
	log_("after Simpan: saw=%s running=%s frozen=%s paused=%s ov=%s state=%s" % [saw, k._running, Game.player.frozen, Clock.paused, k._ov != null, State.get_v("kelas").get("silibus_hadas")])
	k.run_lesson("silibus_hadas")
	await until(func(): return k._ov != null, 8.0)
	await wait(1.0)
	await shot("rehat_resume")
	log_("resume: part_i=%d of %d head=%s" % [k._part_i, k._part_n, k._head_prog.text if k._head_prog else "-"])
