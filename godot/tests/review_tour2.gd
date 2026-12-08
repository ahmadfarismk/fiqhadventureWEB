extends "res://tests/review_base.gd"
## Wuduk full run
func find_pad(n: Node) -> Node:
	if n.has_method("simulate") and n.get("enabled"): return n
	for c in n.get_children():
		var r := find_pad(c)
		if r: return r
	return null
func run() -> void:
	var w = feat("wuduk")
	var p = Game.player
	var t = w._taps[2]
	p.teleport(Vector3(t["stand"].x, 0.5, t["stand"].z + 1.5), 0.0)
	await wait(0.5)
	await shot("wuduk_00_near")
	w.start(2)
	await wait(1.0)
	for step in 14:
		await wait(0.6)
		if not w._running: break
		var cards_vis: bool = w._cards_panel != null and w._cards_panel.visible
		if cards_vis:
			await shot("wuduk_%02d_cards" % step)
			if step < 2: audit("wuduk_cards")
			# find next card: the first visible, non-gold? press correct: lowest index visible
			var idx := 99
			for k in w._card_btns:
				if (w._card_btns[k] as Button).visible and int(k) < idx: idx = int(k)
			w._card_btns[idx].pressed.emit()
			await wait(0.8)
			await shot("wuduk_%02d_act_a" % step)
			if step < 2: audit("wuduk_act")
			for r in 8:
				var pad := find_pad(UI.root)
				if pad == null: await wait(0.4); continue
				pad.simulate()
				await wait(0.5)
			await shot("wuduk_%02d_act_b" % step)
		else:
			if UI.modal_open:
				press_text(["Tidak","Teruskan","Seterusnya","Ya"]); key(KEY_ENTER)
	await wait(3.0)
	await shot("wuduk_end")
	print("WUDUK running=%s wuduk_state=%s" % [w._running, State.get_v("wuduk")])
