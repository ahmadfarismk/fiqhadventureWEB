extends "res://tests/fulltest_base.gd"
## G-021: Latihan (wuduk order, aurat sort): place every card through the bins' drop signal; one wrong drop per card first.
const DropBinS := preload("res://features/ibadah/drop_bin.gd")
const DragCardS := preload("res://features/ibadah/drag_card.gd")


func _of(script: Script) -> Array:
	var out: Array = []
	var stack: Array = [UI.root]
	while not stack.is_empty():
		var c: Node = stack.pop_back()
		for ch in c.get_children(): stack.append(ch)
		if c.get_script() == script and (c as Control).is_visible_in_tree() and not c.is_queued_for_deletion(): out.append(c)
	return out


func run() -> void:
	var lt = feat("latihan")
	for kind in ["wuduk", "aurat"]:
		var mata0 := int(State.get_v("mata"))
		lt.run(kind)
		await wait(1.0)
		await shot("latihan_" + kind); audit("latihan_" + kind)
		var wrong := 0
		var neutral := 0
		var guard := 0
		while guard < 60 and not _of(DragCardS).is_empty():
			guard += 1
			var card = _of(DragCardS)[0]
			var bins := _of(DropBinS).filter(func(b): return not b.disabled)
			var placed := false
			for b in bins:
				b.dropped.emit(card.payload)
				await wait(0.15)
				if not is_instance_valid(card) or card.is_queued_for_deletion():
					placed = true; break
				wrong += 1
				if b.theme_type_variation == "ChoiceBatal": neutral += 1
				await wait(0.7)
			if not placed: break
		await wait(1.5)
		await shot("latihan_%s_end" % kind)
		log_("LATIHAN %s wrong=%d neutral=%d left=%d mata %d->%d buttons=%s" % [kind, wrong, neutral, _of(DragCardS).size(), mata0, int(State.get_v("mata")), _top_title()])
		press_text(["Tutup"])
		await wait(0.8)
		await drain(4.0, ["Tutup"])
