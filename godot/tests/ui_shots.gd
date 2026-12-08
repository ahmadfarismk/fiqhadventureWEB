extends Node
## Debug: `-- --probe=res://tests/ui_shots.gd --out=DIR` saves title, HUD, panel, choice and dialog frames as PNGs.
var out := "user://"

func _shot(n: String) -> void:
	await get_tree().process_frame
	await get_tree().process_frame
	get_viewport().get_texture().get_image().save_png(out.path_join(n + ".png"))

func _ready() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--out="):
			out = a.substr(6)
	await get_tree().create_timer(2.5).timeout
	await _shot("1_title")
	var c: Variant = State.get_v("cerita")
	if c is Dictionary:
		c["prolog"] = true
	Game.started = true
	Clock.running = true
	Bus.emit_event("game_start")
	for n in UI.root.get_children():
		if n is PanelContainer and n.theme_type_variation == "TitlePanel":
			n.queue_free()
	await get_tree().create_timer(4.0).timeout
	UI.panel_close()
	await get_tree().create_timer(0.5).timeout
	await _shot("2_hud")
	UI.panel({"title": "Kelas: Hadas", "image": "cover_hadas", "body": "Hadas ialah keadaan tidak suci pada diri seseorang. [b]Contoh teks tebal[/b] dan teks biasa untuk melihat rupa panel.", "buttons": [{"label": "Tutup", "kind": "ghost", "value": false}, {"label": "Mula", "kind": "gold", "value": true}]})
	await get_tree().create_timer(0.8).timeout
	await _shot("3_panel")
	UI.panel_close()
	await get_tree().create_timer(0.5).timeout
	UI.choice("Kuiz", "Apakah maksud hadas?", ["Keadaan tidak suci", "Keadaan suci", "Tempat solat"])
	await get_tree().create_timer(0.8).timeout
	await _shot("4_choice")
	UI.panel_close()
	await get_tree().create_timer(0.5).timeout
	UI.toast("+5 mata", "sah")
	UI.dialog([{"who": "Ustaz Hakim", "text": "Assalamualaikum, anak-anak. Hari ini kita belajar tentang hadas."}])
	await get_tree().create_timer(0.8).timeout
	await _shot("5_dialog")
	for n in get_tree().root.find_children("*", "", true, false):
		if n.has_method("_picker"):
			n.call("_picker")
			break
	await get_tree().create_timer(1.0).timeout
	await _shot("6_picker")
	UI.panel_close()
	await get_tree().create_timer(0.5).timeout
	const RP := preload("res://features/roleplay/rp_util.gd")
	if RP.reg.has("kenderaan"):
		RP.reg["kenderaan"].open()
		await get_tree().create_timer(1.0).timeout
		await _shot("7_kenderaan")
	get_tree().quit()
