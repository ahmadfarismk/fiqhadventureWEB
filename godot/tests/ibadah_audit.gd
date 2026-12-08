extends Node
## G-014 headless play-through of EVERY lesson (17), every kuiz bab (12) and the kamus.
## Run:  Godot_console.exe --headless --path godot res://tests/ibadah_audit.tscn
## Boots main.tscn (so the real features exist), then drives the real UI nodes like features/ibadah/ibadah_selftest.gd.
## Prints one AUDIT line per lesson / bab and PASS/FAIL checks. Touches no game files; resets the save at the end.

const C := preload("res://features/ibadah/common.gd")
const TB := preload("res://ui/theme_builder.gd")
var _fails := 0
var _main: Node


func _ready() -> void:
	_main = load("res://main.tscn").instantiate()
	add_child(_main)
	_run.call_deferred()


func _ok(label: String, cond: bool) -> void:
	if not cond:
		_fails += 1
		print("FAIL  " + label)


func _wait(s: float) -> void:
	await get_tree().create_timer(s).timeout


func _find(n: Node, needle: String) -> Button:
	if n is Button and needle in (n as Button).text:
		return n
	for c in n.get_children():
		var r := _find(c, needle)
		if r:
			return r
	return null


func _buttons(n: Node) -> Array:
	var out: Array = []
	if n is Button:
		out.append(n)
	for c in n.get_children():
		out.append_array(_buttons(c))
	return out


func _count(n: Node, pred: Callable) -> int:
	var k := 1 if pred.call(n) else 0
	for c in n.get_children():
		k += _count(c, pred)
	return k


func _texts(n: Node, out: Array) -> void:
	if n is Label and str((n as Label).text).strip_edges() != "":
		out.append((n as Label).text)
	elif n is Button and (n as Button).text != "":
		out.append((n as Button).text)
	for c in n.get_children():
		_texts(c, out)


func _dialogs() -> void:
	for i in 12:
		if UI._dlg_ticket == null:
			return
		UI._dialog_press()
		UI._dialog_press()
		await _wait(0.1)


func _run() -> void:
	await _wait(1.5)
	Game.started = true
	State.data = State.fresh()
	Clock.running = true
	Engine.time_scale = 6.0
	var k: Node = C.kelas
	var from := OS.get_environment("AUDIT_FROM")   # optional: skip lessons before this id
	var on := from == ""
	for l: Dictionary in k._lessons:
		on = on or str(l["id"]) == from
		if on:
			await _lesson(k, l)
	await _kuiz(C.kuiz)
	await _kamus()
	print("AUDIT DONE fails=", _fails)
	State.data = State.fresh()
	State.write_now()
	get_tree().quit(_fails)


func _lesson(k: Node, l: Dictionary) -> void:
	var lid := str(l["id"])
	var mata0 := int(State.get_v("mata"))
	var st := {"slide": 0, "check": 0, "quiz": 0, "gate": 0, "sort": 0, "order": 0, "pics": 0, "arabmissing": 0, "empty": 0,
		"wrong_neutral": 0, "wrong_total": 0, "right_ok": 0, "chars": 0}
	k.run_lesson(lid, "", false)
	var guard := 0
	var last_n := -1
	while k._running and guard < 600:
		guard += 1
		await _wait(0.1)
		if UI._dlg_ticket != null:
			await _dialogs()
			continue
		if k._ov == null or k._cur.is_empty():
			continue
		var it: Dictionary = k._cur
		var fin := _find(k._content, "Teruskan")
		if fin:
			fin.pressed.emit()
			continue
		var tag := str(it.get("type", ""))
		var sig := str(it.get("s", it.get("q", it.get("seg", "")))) + tag + str(k._head_prog.text)
		var texts: Array = []
		_texts(k._content, texts)
		var nav_only := _find(k._content, "Seterusnya") != null
		if nav_only:
			st["slide"] += 1
			var has_txt := false
			for t in texts:
				if t != "Seterusnya" and t != "Kembali":
					has_txt = true
					st["chars"] += str(t).length()
			if not has_txt:
				st["empty"] += 1
			st["pics"] += _count(k._content, func(n): return n is TextureRect and (n as TextureRect).texture != null)
			st["arabmissing"] += _count(k._content, func(n): return n is Control and (n as Control).theme_type_variation == "ArabMissing")
			_find(k._content, "Seterusnya").pressed.emit()
			continue
		match tag:
			"check":
				st["check"] += 1
				for b: Button in _buttons(k._content):
					if b.theme_type_variation == "ChoiceBtn":
						b.pressed.emit()
				await _wait(0.5)
			"quiz":
				st["quiz"] += 1
				var wrong: Button = null
				var right: Button = null
				for o: Dictionary in it["q"]["options"]:
					var b := _find(k._content, str(o["label"]))
					if o.get("correct", false):
						right = b
					elif wrong == null:
						wrong = b
				_ok(lid + " quiz has right button", right != null)
				if wrong:
					st["wrong_total"] += 1
					wrong.pressed.emit()
					if wrong.theme_type_variation == "ChoiceBatal":
						st["wrong_neutral"] += 1
				if right:
					right.pressed.emit()
					if right.theme_type_variation == "ChoiceSah":
						st["right_ok"] += 1
				await _wait(0.8)
			"gate":
				st["gate"] += 1
				for p in _count(k._content, func(n): return n.has_method("simulate")):
					pass
				var pad := _first(k._content, func(n): return n.has_method("simulate"))
				if pad:
					pad.simulate()
				await _wait(0.8)
			"sort":
				st["sort"] += 1
				for ci in it["seg"]["cards"].size():
					var cur_label := ""
					var dcard := _first(k._content, func(n): return n is PanelContainer and n.get("payload") != null)
					if dcard == null:
						await _wait(0.2)
						continue
					var bins: Array = _buttons(k._content).filter(func(b): return b.has_signal("dropped"))
					var rightb: Button = null
					var wrongb: Button = null
					for b: Button in bins:
						var lab := str(b.text)
						var bid := ""
						for bin: Dictionary in it["seg"]["bins"]:
							if str(bin["label"]) == lab:
								bid = str(bin["id"])
						if bid == str(dcard.payload):
							rightb = b
						elif wrongb == null:
							wrongb = b
					if wrongb:
						st["wrong_total"] += 1
						wrongb.pressed.emit()
						if wrongb.theme_type_variation == "ChoiceBatal":
							st["wrong_neutral"] += 1
					if rightb:
						rightb.pressed.emit()
					await _wait(0.9)
			"order":
				st["order"] += 1
				var items: Array = it["seg"]["items"]
				var first := true
				for want: String in items:
					var b: Button = null
					for bb: Button in _buttons(k._content):
						if not bb.disabled and bb.text.begins_with("?") and bb.text.ends_with(want):
							b = bb
					if first and items.size() > 1:
						for bb: Button in _buttons(k._content):
							if not bb.disabled and bb.text.begins_with("?") and not bb.text.ends_with(want):
								st["wrong_total"] += 1
								bb.pressed.emit()
								if bb.theme_type_variation == "ChoiceBatal":
									st["wrong_neutral"] += 1
								break
						first = false
					_ok(lid + " order item found: " + want, b != null)
					if b:
						b.pressed.emit()
					await _wait(0.1)
				await _wait(0.8)
	var done := bool(State.get_v("kelas").get(lid, {}).get("done", false))
	var dm := int(State.get_v("mata")) - mata0
	var est: float = (st["slide"] * 12.0 + st["check"] * 10.0 + st["quiz"] * 10.0 + (st["gate"] + st["sort"] + st["order"]) * 15.0) / 60.0
	var verdict := "OK"
	if guard >= 600 or not done or dm != 5 or st["empty"] > 0 or st["wrong_neutral"] != st["wrong_total"]:
		verdict = "ISSUE"
		_fails += 1
	print("AUDIT lesson %s | %s | page %s | slides=%d checks=%d quiz=%d gate=%d sort=%d order=%d | pics=%d arabMissingBoxes=%d emptySlides=%d | wrong neutral %d/%d | done=%s mata+%d | est %.1f min | %s%s" % [
		lid, l["title"], l.get("page", "?"), st["slide"], st["check"], st["quiz"], st["gate"], st["sort"], st["order"], st["pics"], st["arabmissing"], st["empty"],
		st["wrong_neutral"], st["wrong_total"], done, dm, est, verdict, " (STUCK)" if guard >= 600 else ""])
	# replay: no second mata
	var m1 := int(State.get_v("mata"))
	k.run_lesson(lid, "", false)
	var g2 := 0
	while k._running and g2 < 600:
		g2 += 1
		await _wait(0.05)
		if UI._dlg_ticket != null:
			await _dialogs()
		elif k._ov != null and not k._cur.is_empty():
			if k._cur.get("type", "") == "slide" or _find(k._content, "Teruskan"):
				pass
			k._aborted = true
			k._go.emit({"k": "ok"})
	if int(State.get_v("mata")) != m1:
		_ok(lid + " replay mata", false)
	await _wait(0.3)
	if k._running:
		print("AUDIT NOTE ", lid, " replay abort did not release")
		k._running = false
	Clock.resume("kelas")
	Game.player.unfreeze()
	Game.player.set_seated(false) if Game.player.has_method("set_seated") else null


func _first(n: Node, pred: Callable) -> Node:
	if pred.call(n):
		return n
	for c in n.get_children():
		var r := _first(c, pred)
		if r:
			return r
	return null


func _kuiz(q: Node) -> void:
	Clock.set_hour(10.0, Clock.day)
	Clock.running = false  # a running clock (x6) crossed midnight or a prayer time mid-kuiz: flaky once/day + cut-short rounds
	for b: Dictionary in q._bab:
		var bid := str(b["id"])
		if OS.get_environment("AUDIT_BAB") != "" and OS.get_environment("AUDIT_BAB") != bid:
			continue   # optional: AUDIT_BAB=jumaat plays only that bab
		var mata0 := int(State.get_v("mata"))
		q._cur = {}
		q._play_round(bid)
		var rounds := {"mcq": 0, "eja": 0, "padan": 0, "wrong": 0, "neutral": 0, "missing": 0}
		var n := 0
		var qn := 0
		var guard := 0
		while qn < 8 and guard < 400:
			guard += 1
			await _wait(0.1)
			var cur: Dictionary = q._cur
			if cur.is_empty() or not cur.has("n") or int(cur["n"]) < qn:
				continue
			if int(cur["n"]) != qn:
				continue
			var body: Node = cur["body"]
			var it: Array = cur["it"]
			var jenis := str(cur["jenis"])
			rounds[jenis] += 1
			match jenis:
				"mcq":
					for bt: Button in _buttons(body):
						if bt.theme_type_variation == "ChoiceBtn" and not bt.text.ends_with("   " + str(it[1])):
							rounds["wrong"] += 1
							bt.pressed.emit()
							if bt.theme_type_variation == "ChoiceBatal":
								rounds["neutral"] += 1
							break
					var rb: Button = null
					for bt: Button in _buttons(body):  # exact text: "Kedua" is a substring of "Kedua-duanya tidak"
						if bt.text.ends_with("   " + str(it[1])):
							rb = bt
					if rb:
						rb.pressed.emit()
					else:
						rounds["missing"] += 1
				"eja":
					var word := ""
					for ch in str(it[1]).to_upper():
						if ch >= "A" and ch <= "Z":
							word += ch
					for ch in word:
						for bt: Button in _buttons(body):
							if bt.text == ch and not bt.disabled and bt.custom_minimum_size.x == 56.0:
								bt.pressed.emit()
								break
				"padan":
					for p in range(2, it.size()):
						var left := _find(body, str(it[p][0]))
						var right := _find(body, str(it[p][1]))
						if left and right:
							left.pressed.emit()
							right.pressed.emit()
						else:
							rounds["missing"] += 1
			qn += 1
			await _wait(1.0)
		await _wait(0.6)
		var shown := UI.modal_open
		if shown:
			UI.panel_close(true)
		await _wait(0.6)
		var dm := int(State.get_v("mata")) - mata0
		var ok: bool = qn == 8 and dm == 3 and rounds["missing"] == 0 and rounds["wrong"] == rounds["neutral"]
		if not ok:
			_fails += 1
		print("AUDIT kuiz bab %s | questions answered=%d mcq=%d eja=%d padan=%d | missing buttons=%d | wrong neutral %d/%d | summary shown=%s | mata+%d | %s" % [
			bid, qn, rounds["mcq"], rounds["eja"], rounds["padan"], rounds["missing"], rounds["neutral"], rounds["wrong"], shown, dm, "OK" if ok else "ISSUE"])
		# once per bab per day
		var r2: Dictionary = q._finish(bid, 8, 8)
		_ok("kuiz once/day " + bid, r2["mata"] == 0)


func _kamus() -> void:
	C.kamus.open()
	await _wait(0.6)
	var want: Array = C.kamus._istilah
	var texts: Array = []
	_texts(UI.root, texts)
	var seen := 0
	for t: Dictionary in want:
		if str(t["maksud"]) in texts:
			seen += 1
	print("AUDIT kamus 'Semua' shows %d/%d entries" % [seen, want.size()])
	for b: Dictionary in C.kamus._bab:
		var chip := _find(UI.root, str(b["nama"]))
		if chip:
			chip.pressed.emit()
			await _wait(0.3)
			var tx: Array = []
			_texts(UI.root, tx)
			var exp := 0
			var got := 0
			for t: Dictionary in want:
				if t["bab"] == b["id"]:
					exp += 1
					if str(t["maksud"]) in tx:
						got += 1
			print("AUDIT kamus bab %s: %d/%d entries" % [b["id"], got, exp])
			_ok("kamus " + str(b["id"]), got == exp)
		else:
			_ok("kamus chip " + str(b["id"]), false)
	UI.panel_close(null)
	await _wait(0.4)
