extends Node
## Start menu + pause menu screenshots: `-- --probe=res://tests/menu_shots.gd [--sz=phone]`. Shots in build/menu/.
const OUT := "C:/Users/faris/Documents/Projects/D_Blox/flyhigh/Ibadah UPKK/build/menu/"
var tag := "d"

func _ready() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--sz="): tag = a.substr(5)
	DirAccess.make_dir_recursive_absolute(OUT)
	_run.call_deferred()

func shot(n: String) -> void:
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(OUT + n + "_" + tag + ".png")

func _press(label: String) -> void:
	var st: Array = [UI.root]
	while not st.is_empty():
		var c: Node = st.pop_back()
		for ch in c.get_children(): st.append(ch)
		if c is Button and (c as Button).text.to_lower() == label.to_lower() and (c as Button).is_visible_in_tree():
			(c as Button).pressed.emit()
			return
	push_error("no button " + label)

func _run() -> void:
	await get_tree().create_timer(2.0).timeout
	await shot("1_menu")
	_press("Main Bersama")
	await get_tree().create_timer(0.5).timeout
	await shot("2_bersama")
	_press("Kembali")
	await get_tree().create_timer(0.3).timeout
	_press("Main Sendiri")
	await get_tree().create_timer(3.0).timeout
	for i in 20:  # clear the prologue's panels/dialogues
		if not UI.modal_open: break
		UI._panels[-1].close(0) if not UI._panels.is_empty() else UI._dialog_press()
		await get_tree().create_timer(0.4).timeout
	await shot("3_game")
	get_parent().get_node("Hud")._pause()
	await get_tree().create_timer(0.6).timeout
	await shot("4_pause")
	get_tree().quit()
