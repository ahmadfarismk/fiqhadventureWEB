extends "res://tests/review_base.gd"
## Kedai Baju shots (Daniel): a lelaki and a perempuan customer, before/after picking garments, saved as PNGs.
##   --resolution 1000x580 -- --probe=res://tests/baju_shots.gd --sz=d --out=/some/dir/
## Not a feature.

var out_dir := "user://"


func _feat(fid: String) -> Node:
	for n in get_parent().get_children():
		if "id" in n and str(n.get("id")) == fid:
			return n
	return null


func snap(n: String) -> void:
	await RenderingServer.frame_post_draw
	var p := out_dir + n + "_" + tag + ".png"
	get_viewport().get_texture().get_image().save_png(p)
	print("BAJU shot ", p, " vp=", UI.viewport_size())


func run() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--out="):
			out_dir = a.substr(6)
	var k := _feat("kerja")
	var bj: Object = k.get("baju")
	var at: Vector2 = k.call("site", "baju")["at"]
	Game.player.teleport(Map.v3(at + Vector2(-0.6, 0.0), 0.5), PI / 2.0)
	await wait(0.6)
	var custs: Array = k.get("data")["PELANGGAN"]
	for c: Dictionary in [custs[1], custs[0]]:     # Kak Aisyah (perempuan), Pak Hassan (lelaki)
		bj.call("_spawn_customer", c)
		bj.set("_running", true)
		var tag2: String = c["frame"]
		bj.call("_serve", c, 1, 3)
		await _skip_talk(1.5)
		await wait(0.8)
		await snap("baju_%s_mula" % tag2)
		audit("baju_%s" % tag2)
		if tag2 == "perempuan":    # a real mouse click (not pressed.emit) must select a garment (Danial: "cannot click")
			var t: Button = bj.get("_btns")["baju_kurung"]
			var pos: Vector2 = get_viewport().get_final_transform() * (t.get_global_transform_with_canvas() * (t.size * 0.5))
			for down in [true, false]:
				var e := InputEventMouseButton.new()
				e.button_index = MOUSE_BUTTON_LEFT
				e.pressed = down
				e.position = pos
				e.global_position = pos
				Input.parse_input_event(e)
				await wait(0.1)
			print("BAJU real click on Baju kurung -> selected=", t.theme_type_variation == "ChoiceSah")
			t.pressed.emit()   # unselect again
			await wait(0.2)
		var picks: Array = ["tudung_labuh", "baju_pendek", "seluar_ketat"] if tag2 == "perempuan" else ["songkok", "kemeja_longgar", "seluar_pendek"]
		for gid: String in picks:
			_press_garment(bj, gid)
			await wait(0.25)
		await wait(0.8)
		await snap("baju_%s_pilih" % tag2)
		var good: Array = ["baju_kurung", "kain_labuh"] if tag2 == "perempuan" else ["seluar_panjang"]
		for gid: String in good:
			_press_garment(bj, gid)
			await wait(0.25)
		await wait(0.8)
		await snap("baju_%s_siap" % tag2)
		UI.panel_close("quit")
		bj.call("_close_view")
		await wait(0.8)


func _press_garment(bj: Object, gid: String) -> void:
	var btns: Variant = bj.get("_btns")
	if btns is Dictionary and (btns as Dictionary).has(gid):
		(btns[gid] as BaseButton).pressed.emit()
		return
	for b: Node in _all(UI.root):          # old layout: find by label
		if b is Button and b.has_meta("gid") and b.get_meta("gid") == gid:
			(b as Button).pressed.emit()
			return
	print("BAJU no button for ", gid)


func _all(n: Node) -> Array:
	var out: Array = []
	var stack: Array = [n]
	while not stack.is_empty():
		var c: Node = stack.pop_back()
		for ch in c.get_children():
			stack.append(ch)
		out.append(c)
	return out


func _skip_talk(secs: float) -> void:
	var t := 0.0
	while t < secs:
		if UI.get("_dlg_ticket") != null:
			UI.call("_dialog_press")
		await wait(0.2)
		t += 0.2
