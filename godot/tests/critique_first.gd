extends Node
## G-022 critique probe: a brand-new player. Title -> Main -> prologue -> first minutes, with a slow reader (taps a dialog
## every 3 s, presses panel buttons after 4 s) who does NOT move. Logs objective / toasts / clock / prayer record each second.
const OUT := "C:/Users/faris/Documents/Projects/D_Blox/flyhigh/Ibadah UPKK/build/critique/"
var tag := "d"
var _seen_toasts: Dictionary = {}

func _ready() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--sz="): tag = a.substr(5)
	DirAccess.make_dir_recursive_absolute(OUT)
	_run.call_deferred()

func shot(n: String) -> void:
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(OUT + "first_" + n + "_" + tag + ".png")

func _toasts() -> Array:
	var out: Array = []
	for p in UI._toasts.get_children():
		for l in p.get_children():
			if l is Label: out.append([l.text, (p as Control).size.x])
	return out

func _buttons() -> Array:
	var out: Array = []
	var st: Array = [UI.root]
	while not st.is_empty():
		var c: Node = st.pop_back()
		for ch in c.get_children(): st.append(ch)
		if c is Button and (c as Button).is_visible_in_tree() and not (c as Button).disabled: out.append(c)
	return out

func _run() -> void:
	await get_tree().create_timer(2.0).timeout
	State.data = State.fresh()
	State.set_v("cerita", {"bab": 0, "step": 0, "done": {}, "selesai": {}, "prolog": false})
	await shot("00_title")
	get_parent().get_node("Hud")._start()
	var t0 := Time.get_ticks_msec()
	var last_press := 0.0
	for i in 260:
		await get_tree().create_timer(1.0).timeout
		var t := (Time.get_ticks_msec() - t0) / 1000.0
		var obj: String = UI._objective_label.text if UI._objective.visible else ""
		var ts := _toasts()
		for x in ts:
			if not _seen_toasts.has(x[0]):
				_seen_toasts[x[0]] = true
				print("TOAST t=%.0f w=%.0f vp=%s :: %s" % [t, x[1], UI.viewport_size(), x[0]])
		var btns: Array = []
		for b: Button in _buttons(): btns.append(b.text.left(14))
		print("T t=%.0f hour=%s day=%d paused=%s modal=%s obj='%s' wuduk=%s solat=%s streak=%s btns=%s" % [t, Clock.label(), Clock.day, Clock.paused, UI.modal_open, obj, State.get_v("wuduk"), State.get_v("solat"), State.get_v("streak"), btns])
		if i % 3 == 0 or i < 30:
			await shot("%03d" % i)
		if t - last_press >= 3.0:
			if UI._dlg_ticket != null:
				UI._dialog_press(); last_press = t
			else:
				for nd in ["Tuntut", "Teruskan", "OK", "Faham", "Mula", "Tutup", "Budak perempuan"]:
					var hit := false
					for b: Button in _buttons():
						if nd in b.text and b.text != "Langkau":
							b.pressed.emit(); hit = true; break
					if hit:
						last_press = t; break
	get_tree().quit()
