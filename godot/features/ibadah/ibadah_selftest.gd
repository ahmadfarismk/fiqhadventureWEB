extends Node
## End-to-end test for the ibadah group, driven through the real UI nodes (no rendering needed).
## Run:  Godot_console.exe --headless --path godot -- --ibadah-test      (prints PASS/FAIL lines, then quits)
## It clicks the actual buttons and pads, so it exercises the same code the child uses. It resets the save at the end.

const C := preload("res://features/ibadah/common.gd")
var _fails := 0


func _ok(label: String, cond: bool) -> void:
	print(("PASS  " if cond else "FAIL  ") + label)
	if not cond:
		_fails += 1


func _wait(s: float) -> void:
	await get_tree().create_timer(s).timeout


## First Button under `root` whose text contains `needle`.
func _find(root: Node, needle: String) -> Button:
	if root is Button and needle in (root as Button).text:
		return root
	for c in root.get_children():
		var r := _find(c, needle)
		if r:
			return r
	return null


func _all_buttons(root: Node) -> Array:
	var out: Array = []
	if root is Button:
		out.append(root)
	for c in root.get_children():
		out.append_array(_all_buttons(c))
	return out


## Press through dialogs until none is open.
func _dialogs() -> void:
	for i in 12:
		if UI._dlg_ticket == null:
			return
		UI._dialog_press()
		UI._dialog_press()
		await _wait(0.1)


## Close the top panel once it is really listening (UI.panel waits two frames before it can receive a close).
func _close(v: Variant) -> void:
	await _wait(0.5)
	UI.panel_close(v)


func _until(cond: Callable, timeout: float = 20.0) -> bool:
	var t := 0.0
	while not cond.call() and t < timeout:
		await _wait(0.1)
		t += 0.1
	return cond.call()


func run() -> void:
	await _wait(1.0)
	Game.started = true
	State.data = State.fresh()   # a leftover save would hold fired azan keys
	Clock._fired.clear()
	Clock._azan_at.clear()
	Clock.running = true
	_ok("features registered", C.wuduk != null and C.solat != null and C.kelas != null and C.kuiz != null and C.kad != null and C.kamus != null)
	await _test_kad()
	await _test_wuduk(C.wuduk)
	await _test_solat(C.solat)
	await _test_kelas(C.kelas)
	await _test_kuiz(C.kuiz)
	await _test_kamus()
	print("IBADAH TEST ", "OK" if _fails == 0 else "FAILED (%d)" % _fails)
	State.data = State.fresh()
	State.write_now()
	get_tree().quit(_fails)


func _test_kad() -> void:
	_ok("kad unlock new", C.kad.unlock("hadas_kecil_01", true))
	_ok("kad unlock idempotent", not C.kad.unlock("hadas_kecil_01", true))
	Bus.emit_event("kad_give", {"id": "hadas_kecil_02"})
	_ok("kad_give event", C.kad_has("hadas_kecil_02"))
	C.kad.open()
	await _wait(0.5)
	_ok("kad panel open", UI.modal_open)
	await _close(null)
	await _wait(0.4)
	_ok("kad panel closed", not UI.modal_open)
	State.set_v("kad", {})


func _test_wuduk(w: Node) -> void:
	var mata0 := int(State.get_v("mata"))
	w.start(2)  # coroutine, not awaited
	await _until(func(): return UI._dlg_ticket != null or w._ov != null)
	await _dialogs()
	_ok("wuduk overlay built", await _until(func(): return w._ov != null))
	_ok("player frozen + clock paused", Game.player.frozen and Clock.paused)
	var steps: Array = w._steps
	_ok("six steps from data", steps.size() == 6)
	for n in steps.size():
		_ok("cards shown for step %d" % n, await _until(func(): return w._cards_panel.visible))
		# a wrong pick is neutral: grey-blue style, nothing lost
		var wrong_i := (n + 1) % steps.size()
		if wrong_i > n:
			(w._card_btns[wrong_i] as Button).pressed.emit()
			await _wait(0.1)
			_ok("wrong pick is grey-blue (step %d)" % n, (w._card_btns[wrong_i] as Button).theme_type_variation == "ChoiceBatal")
		(w._card_btns[n] as Button).pressed.emit()
		await _wait(0.3)
		_ok("pad shown for step %d" % n, w._bottom.visible and w._pad.enabled)
		for a: Dictionary in steps[n]["actions"]:
			_ok("anim %s" % w._cur_anim, str(w._cur_anim).begins_with("wuduk_") or n == 5)
			for r in int(a["reps"]):
				w._pad.simulate()
				await _wait(0.1)
			await _wait(0.5)
	await _until(func(): return not w._running, 15.0)
	await _dialogs()
	_ok("wuduk sah state", C.wuduk_has())
	_ok("kad hadas_kecil_01 given", C.kad_has("hadas_kecil_01"))
	_ok("player released", not Game.player.frozen and not Clock.paused)
	_ok("no mata for wuduk", int(State.get_v("mata")) == mata0)


func _test_solat(s: Node) -> void:
	Game.debug_hour(12.99, 2)
	await _wait(2.5)
	_ok("zohor azan -> target", not s._target().is_empty() and s._target()["w"]["id"] == "zohor")
	var mata0 := int(State.get_v("mata"))
	var wang0 := int(State.get_v("wang"))
	# no wuduk: refused neutrally
	C.wuduk_set(false, "default")
	s._pray("masjid")
	await _wait(0.5)
	await _dialogs()
	_ok("no wuduk: refused, not praying", not s._praying)
	C.wuduk_set(true)
	s._pray("masjid")
	_ok("saf choice shown", await _until(func(): return s._choosing, 5.0))
	_ok("saf slots built", s._slots.size() > 3)
	s._pick_slot(s._nearest_free(Game.player.global_position))
	_ok("niat panel", await _until(func(): return UI.modal_open, 10.0))
	var t := 0.0
	while s._praying and t < 60.0:  # answer whatever is on screen: niat, rukun cards, rakaat check, done card, dialogue
		if UI._dlg_ticket != null:
			UI._dialog_press()
		elif UI.modal_open:
			await _close(true)
		await _wait(0.5)
		t += 0.5
	print("  solat state: ", State.get_v("solat"), " day ", Clock.day)
	_ok("solat recorded awal", State.get_v("solat").get(str(Clock.day), {}).get("zohor", "") == "awal")
	_ok("mata +10, wang unchanged", int(State.get_v("mata")) == mata0 + 10 and int(State.get_v("wang")) == wang0)
	_ok("wuduk consumed", not C.wuduk_has())
	_ok("streak 1", int(State.get_v("streak")) == 1)
	_ok("released", not Game.player.frozen and not Clock.paused and not s._praying)


func _test_kelas(k: Node) -> void:
	var mata0 := int(State.get_v("mata"))
	k.open_board()
	await _until(func(): return UI._dlg_ticket != null)
	await _dialogs()
	_ok("picker panel", await _until(func(): return UI._panels.size() > 0, 5.0))
	_ok("player seated", await _until(func(): return Game.player.seated, 3.0))
	await _wait(0.5)  # UI.panel needs two frames before it listens for close
	await _close("d1_kelas_hadas_besar")

	await _until(func(): return UI._dlg_ticket != null)
	await _dialogs()
	_ok("board overlay", await _until(func(): return k._ov != null))
	var guard := 0
	var saw_check := false
	while k._ov != null and guard < 120:
		guard += 1
		await _wait(0.15)
		var it: Dictionary = k._cur
		if it.is_empty():
			continue
		var fin := _find(k._content, "Teruskan")
		if fin:
			fin.pressed.emit()
			break
		var nxt := _find(k._content, "Seterusnya")
		if nxt:
			nxt.pressed.emit()
			continue
		match str(it.get("type", "")):
			"quiz":
				for o: Dictionary in it["q"]["options"]:
					if not o.get("correct", false):
						_find(k._content, str(o["label"])).pressed.emit()
						break
				for o: Dictionary in it["q"]["options"]:
					if o.get("correct", false):
						_find(k._content, str(o["label"])).pressed.emit()
				await _wait(0.7)
			"check":
				saw_check = true
				for o: Button in _all_buttons(k._content):
					if o.theme_type_variation == "ChoiceBtn":
						o.pressed.emit()
				await _wait(0.7)
	_ok("lesson finished state", State.get_v("kelas").has("d1_kelas_hadas_besar"))
	_ok("lesson mata +5", int(State.get_v("mata")) == mata0 + 5)
	_ok("lesson card awarded", State.get_v("kad").size() > 0)
	print("  (attention check seen: %s)" % saw_check)
	await _wait(0.5)
	if UI.modal_open:
		await _close(null)  # back out of the picker
	await _until(func(): return not k._running, 8.0)
	await _dialogs()
	_ok("kelas released", not Game.player.frozen and not Clock.paused and not Game.player.seated)


func _test_kuiz(q: Node) -> void:
	var mata0 := int(State.get_v("mata"))
	var r: Dictionary = q._finish("hadas", 8, 8)
	_ok("kuiz full round mata 8*1+5", r["mata"] == 13 and int(State.get_v("mata")) == mata0 + 13)
	var r2: Dictionary = q._finish("hadas", 8, 8)
	_ok("kuiz once per bab per day", r2["mata"] == 0 and r2["sudah"])
	_ok("kuiz 3 stars", r["bintang"] == 3)
	q._play_round("campuran")  # a real round through the UI: mcq + eja + padan
	for n in 8:
		var t := 0.0
		while t < 8.0 and (q._cur.is_empty() or q._cur.get("n", -1) != n):
			await _wait(0.1)
			t += 0.1
		var cur: Dictionary = q._cur
		var body: Node = cur["body"]
		var it: Array = cur["it"]
		match str(cur["jenis"]):
			"mcq":
				var b := _find(body, str(it[1]))
				_ok("mcq has right option", b != null)
				if b:
					b.pressed.emit()
			"eja":
				var word := ""
				for ch in str(it[1]).to_upper():
					if ch >= "A" and ch <= "Z":
						word += ch
				for ch in word:
					for bt: Button in _all_buttons(body):
						if bt.text == ch and not bt.disabled and bt.custom_minimum_size.x == 56.0:
							bt.pressed.emit()
							break
			"padan":
				for p in range(2, it.size()):
					var left := _find(body, str(it[p][0]))
					var right := _find(body, str(it[p][1]))
					_ok("padan buttons", left != null and right != null)
					if left and right:
						left.pressed.emit()
						right.pressed.emit()
		await _wait(1.3)
	await _wait(0.5)
	_ok("round summary shown", UI.modal_open)
	await _close(true)
	await _wait(0.5)
	_ok("kuiz record kept", State.get_v("kuiz").has("hadas"))


func _test_kamus() -> void:
	C.kamus.open()
	await _wait(0.5)
	_ok("kamus panel", UI.modal_open)
	var chip := _find(UI.root, "Solat")
	_ok("kamus chip found", chip != null)
	if chip:
		chip.pressed.emit()
	await _wait(0.3)
	await _close(null)
	await _wait(0.4)
	print("  panels open: ", UI._panels.size(), " modal count ", UI._modal_count)
	_ok("kamus closed", not UI.modal_open)
