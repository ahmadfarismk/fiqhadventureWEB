extends "res://tests/phone_ui_shots.gd"
## Wuduk water close-ups (Daniel): the tap stream while washing hands, face and feet, from the side.
##   --resolution 1000x580 -- --probe=res://tests/wuduk_air_shots.gd --sz=d --out=/some/dir/
## Not a feature.

func run() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--out="):
			out_dir = a.substr(6)
	var w := _feat("wuduk")
	w.call("start", 2)
	await _skip_talk(6.0)
	var t: Dictionary = w.get("_taps")[2]
	print("AIR tap stand=", t["stand"], " spout=", t["spout"], " player=", Game.player.global_position)
	var btns: Dictionary = w.get("_card_btns")
	var pad: Control = w.get("_pad")
	(btns[0] as Button).pressed.emit()
	await _skip_talk(2.0)
	pad.emit_signal("rep_done")
	await _skip_talk(2.0)
	var av: Node3D = Game.player.avatar
	for step in [1, 4]:
		(btns[step] as Button).pressed.emit()
		await _skip_talk(2.0)
		w.call("_flow", true)
		await wait(0.9)
		await snap("air_%d_depan" % step)
		var side: float = av.rotation.y + PI / 2.0
		Game.player.camera_focus(av.global_position + Vector3(0, 0.9, 0), 2.6, 0.15, side)
		await wait(0.9)
		await snap("air_%d_sisi" % step)
		w.call("_flow", false)
		await wait(0.3)
