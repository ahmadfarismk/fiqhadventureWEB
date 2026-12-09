extends "res://tests/review_base.gd"
const C := preload("res://features/ibadah/common.gd")
## Phone UI shots (Daniel): wuduk (picking a step, then doing it) and a Kuiz question, saved as PNGs.
## Run windowed at a phone size, e.g. a landscape iPhone in Safari:
##   --resolution 760x330 -- --probe=res://tests/phone_ui_shots.gd --sz=p --out=/some/dir/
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
	print("PHONE shot ", p, " vp=", UI.viewport_size())


func run() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--out="):
			out_dir = a.substr(6)
	var w := _feat("wuduk")
	w.call("start", 2)
	await _skip_talk(6.0)
	await snap("wuduk_pilih")
	var btns: Dictionary = w.get("_card_btns")
	if btns.has(0):
		(btns[0] as Button).pressed.emit()
	await _skip_talk(3.0)
	await snap("wuduk_buat")
	var pad: Control = w.get("_pad")
	if pad and btns.has(1):
		pad.emit_signal("rep_done")  # skip the niat hold
		await _skip_talk(2.5)
		(btns[1] as Button).pressed.emit()
		await _skip_talk(2.5)
		await snap("wuduk_muka")
	w.call("_abort")
	await wait(2.0)
	var k := _feat("kuiz")
	k.call("play")
	await wait(1.5)
	await snap("kuiz_bab")
	for b: Button in _all_buttons():
		if b.is_visible_in_tree() and b.text.length() > 3 and not ("Tutup" in b.text or b.text == "X"):
			b.pressed.emit()
			break
	await wait(1.5)
	await snap("kuiz_soalan")
	# the round is shuffled: also show one fixed multiple-choice question in the same panel
	var cur: Dictionary = k.get("_cur")
	if cur.has("body"):
		var body: VBoxContainer = cur["body"]
		C.clear(body)
		body.add_child(C.label("Kak Sofia  ·  Pilih jawapan  ·  Soalan 1 / 8", "LabelTeal"))
		k.call("_mcq", body, ["Rukun wuduk yang terakhir ialah...", "Tertib", "Niat", "Basuh kaki", "3"], C.Flow.new())
		await wait(0.5)
		await snap("kuiz_mcq")


func _all_buttons() -> Array:
	var out: Array = []
	var stack: Array = [UI.root]
	while not stack.is_empty():
		var c: Node = stack.pop_back()
		for ch in c.get_children():
			stack.append(ch)
		if c is Button:
			out.append(c)
	return out


## press through dialogue lines (Pak Bilal) for `secs`
func _skip_talk(secs: float) -> void:
	var t := 0.0
	while t < secs:
		if UI._dlg_ticket != null:
			UI._dialog_press()
		await wait(0.4)
		t += 0.4
