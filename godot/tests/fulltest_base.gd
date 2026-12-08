extends "res://tests/review_base.gd"
## G-021 QA helpers (full test 2026-12-07). Screenshots go to build/fulltest/. Not a feature.
const FOUT := "C:/Users/faris/Documents/Projects/D_Blox/flyhigh/Ibadah UPKK/build/fulltest/"
const C := preload("res://features/ibadah/common.gd")
const RPU := preload("res://features/roleplay/rp_util.gd")


func shot(n: String) -> void:
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(FOUT + n + "_" + tag + ".png")


func log_(s: String) -> void:
	print("FT ", s)


## Teleport next to a prompt spot, wait for that prompt to be the current one, then use it. Returns true if it appeared.
func use_prompt(id: String, at: Vector2, off := Vector2(0, 0.6)) -> bool:
	var p := at + off
	Game.player.teleport(Vector3(p.x, Game.world.ground_at(p.x, p.y) + 0.3, p.y), Game.player.avatar.rotation.y if Game.player.avatar else 0.0)
	var t := 0.0
	while t < 8.0:
		await wait(0.2); t += 0.2
		if UI._dlg_ticket != null or UI.modal_open:
			log_("  (modal while waiting for %s: closing: %s)" % [id, _top_title()])
			await drain(10.0)
			Game.player.teleport(Vector3(p.x, Game.world.ground_at(p.x, p.y) + 0.3, p.y))
			continue
		if Game.interact._current.get("id", "") == id:
			Game.interact._use()
			return true
	log_("PROMPT %s did not appear at %s (current=%s busy=%s modal=%s frozen=%s)" % [id, at, Game.interact._current.get("id", "-"), Game.interact.busy, UI.modal_open, Game.player.frozen])
	return false


## Press through dialogues/panels until nothing modal is open (or timeout). Returns false on timeout.
func drain(secs := 20.0, prefer := ["Seterusnya", "Teruskan", "Faham", "Mula", "Bagus", "Ambil", "Tutup", "OK"]) -> bool:
	var t := 0.0
	while t < secs:
		if UI._dlg_ticket != null:
			UI._dialog_press()
		elif UI.modal_open:
			if not press_text(prefer):
				UI.panel_close(null)
		elif not Game.interact.busy:
			return true
		await wait(0.3); t += 0.3
	return false


func _top_title() -> String:
	var out := ""
	for b: Button in buttons():
		out += "[" + b.text.left(18) + "]"
	return out.left(160)


func until(cond: Callable, secs := 20.0) -> bool:
	var t := 0.0
	while not cond.call() and t < secs:
		await wait(0.1); t += 0.1
	return cond.call()


## Drive the wuduk overlay that is already running (same as ibadah_selftest). Returns true when sah.
func drive_wuduk(w: Node) -> bool:
	await until(func(): return UI._dlg_ticket != null or w._ov != null, 6.0)
	while UI._dlg_ticket != null:
		UI._dialog_press(); await wait(0.15)
	if not await until(func(): return w._ov != null, 6.0):
		return false
	var steps: Array = w._steps
	for n in steps.size():
		if not await until(func(): return w._cards_panel.visible, 8.0):
			log_("wuduk cards not shown step %d" % n); return false
		(w._card_btns[n] as Button).pressed.emit()
		await wait(0.3)
		for a: Dictionary in steps[n]["actions"]:
			for r in int(a["reps"]):
				w._pad.simulate()
				await wait(0.1)
			await wait(0.5)
	await until(func(): return not w._running, 15.0)
	while UI._dlg_ticket != null:
		UI._dialog_press(); await wait(0.15)
	return C.wuduk_has()


## Drive a kelas lesson overlay to the end (same as ibadah_selftest).
func drive_lesson(k: Node) -> void:
	await until(func(): return k._ov != null or UI._dlg_ticket != null, 8.0)
	while UI._dlg_ticket != null:
		UI._dialog_press(); await wait(0.15)
	await until(func(): return k._ov != null, 6.0)
	var guard := 0
	while k._ov != null and guard < 400:
		guard += 1
		await wait(0.12)
		if UI._dlg_ticket != null:
			UI._dialog_press(); continue
		var it: Dictionary = k._cur
		if it.is_empty():
			continue
		var fin := _findb(k._content, "Teruskan")
		if fin:
			fin.pressed.emit(); break
		var nxt := _findb(k._content, "Seterusnya")
		if nxt:
			nxt.pressed.emit(); continue
		match str(it.get("type", "")):
			"quiz":
				for o: Dictionary in it["q"]["options"]:
					if o.get("correct", false):
						var b := _findb(k._content, str(o["label"]))
						if b: b.pressed.emit()
				await wait(0.7)
			"check":
				for o: Button in _allb(k._content):
					if o.theme_type_variation == "ChoiceBtn":
						o.pressed.emit()
				await wait(0.7)
			_:
				if not press_choice():
					key(KEY_ENTER)
	log_("lesson loop guard=%d ov=%s" % [guard, k._ov != null])


func _findb(root: Node, needle: String) -> Button:
	if root == null:
		return null
	if root is Button and needle in (root as Button).text and (root as Button).is_visible_in_tree():
		return root
	for c in root.get_children():
		var r := _findb(c, needle)
		if r:
			return r
	return null


func _allb(root: Node) -> Array:
	var out: Array = []
	if root == null:
		return out
	if root is Button:
		out.append(root)
	for c in root.get_children():
		out.append_array(_allb(c))
	return out
