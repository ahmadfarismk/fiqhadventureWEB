extends "res://tests/phone_ui_shots.gd"
## Second set of Dec 11 play-through checks (Daniel): phone home + every app, quiz result stars, sapu marker.
##   --resolution 1000x580 -- --probe=res://tests/playtest_fix_shots2.gd --sz=d --out=/some/dir/
## System font fallback off, so missing glyphs show as boxes like on the web build. Not a feature.


func _find(root: Node, needle: String) -> Button:
	if root is Button and needle in (root as Button).text:
		return root
	for c in root.get_children():
		var r := _find(c, needle)
		if r:
			return r
	return null


func _btns(root: Node) -> Array:
	var out: Array = []
	if root is Button:
		out.append(root)
	for c in root.get_children():
		out.append_array(_btns(c))
	return out


func _close_all() -> void:
	for i in 4:
		if UI.modal_open:
			UI.panel_close("")
		await _skip_talk(0.8)


func run() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--out="):
			out_dir = a.substr(6)
	for path in ["res://assets/fonts/Nunito.ttf", "res://assets/fonts/Fredoka.ttf"]:
		(load(path) as FontFile).allow_system_fallback = false
	var tel: Node = Game.telefon
	tel.open()
	await wait(1.0)
	await snap("tel_home")
	for app: Dictionary in tel.apps.duplicate():
		var aid := str(app.get("id", ""))
		if aid in ["latihan"]:
			continue
		print("APP ", aid, " icon=", app.get("icon", ""))
		tel._pick(app)
		await wait(1.5)
		await snap("tel_app_" + aid)
		await _close_all()
		if tel.is_open:
			tel.close()
		await wait(0.4)

	# Quiz round answered right: the result card with drawn stars.
	var q: Node = C.kuiz
	q._play_round("campuran")
	for n in 8:
		var t := 0.0
		while t < 8.0 and (q._cur.is_empty() or q._cur.get("n", -1) != n):
			await wait(0.1)
			t += 0.1
		var cur: Dictionary = q._cur
		var body: Node = cur["body"]
		var it: Array = cur["it"]
		match str(cur["jenis"]):
			"mcq":
				var b := _find(body, str(it[1]))
				if b:
					b.pressed.emit()
			"eja":
				var word := ""
				for ch in str(it[1]).to_upper():
					if ch >= "A" and ch <= "Z":
						word += ch
				for ch in word:
					for bt: Button in _btns(body):
						if bt.text == ch and not bt.disabled and bt.custom_minimum_size.x == 56.0:
							bt.pressed.emit()
							break
			"padan":
				for p in range(2, it.size()):
					var l := _find(body, str(it[p][0]))
					var r := _find(body, str(it[p][1]))
					if l and r:
						l.pressed.emit()
						r.pressed.emit()
		await wait(1.3)
	await wait(1.0)
	await snap("kuiz_bintang")
	await _close_all()

	# Sapu: start the job, then the "last leaves" cone.
	var sapu_at: Vector2 = Map.POINTS["sapuStesen"]
	Game.player.teleport(Vector3(sapu_at.x, 0.3, sapu_at.y), 0.0)
	await wait(0.8)
	var kerja: Node = _feat("kerja")
	if kerja == null:
		print("SAPU no kerja feature")
		return
	var sapu: Object = kerja.get("sapu") if "sapu" in kerja else null
	print("SAPU obj=", sapu)
	if sapu:
		sapu.call("start")
		await _skip_talk(3.0)
		sapu.call("_mark_last")
		var leaves: Array = sapu.get("_leaves")
		var marked := leaves.filter(func(l): return l.has("mark"))
		print("SAPU marked=", marked.size(), " of ", leaves.size())
		if not marked.is_empty():
			var m: Node3D = marked[0]["mark"]
			Game.player.teleport(m.global_position - Vector3(0, 1.2, -2.5), PI)
			await wait(1.2)
		await snap("sapu_penanda")
