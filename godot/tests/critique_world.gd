extends "res://tests/review_base.gd"
## G-022 critique probe: world look at day / dusk / night, scale next to the child, HUD in free roam, key screens.
const COUT := "C:/Users/faris/Documents/Projects/D_Blox/flyhigh/Ibadah UPKK/build/critique/"
const RP := preload("res://features/roleplay/rp_util.gd")

func cshot(n: String) -> void:
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(COUT + "w_" + n + "_" + tag + ".png")

func at(p: Vector2, yaw: float = 0.0) -> void:
	Game.player.teleport(Vector3(p.x, Game.world.ground_at(p.x, p.y) + 0.2, p.y), yaw)
	await wait(0.6)

func close_all() -> void:
	for i in 6:
		if not UI.modal_open: return
		if not press_text(["Tutup", "Nanti", "X"]): UI.panel_close()
		await wait(0.3)

func run() -> void:
	State.update("firstDone", func(f): f["intro"] = true)
	await wait(1.0)
	# 1. free-roam HUD at spawn, morning
	await at(Map.POINTS["spawn"], 0.0)
	await close_all()
	await cshot("01_hud_spawn")
	audit("w_hud")
	# 2. places at three times of day
	var spots := {"masjid": [Map.PLACES["masjid"]["door"] + Vector2(0, 10), PI], "sekolah": [Map.PLACES["sekolah"]["door"] + Vector2(0, 9), PI],
		"kedai": [Map.PLACES["kedai"]["door"] + Vector2(0, 8), PI], "wuduk": [Map.PLACES["wuduk"]["door"] + Vector2(0, 7), PI]}
	for h in [10.0, 18.7, 21.0]:
		Clock.set_hour(h, 1)
		for k in spots:
			await at(spots[k][0], spots[k][1])
			Game.player.camera_focus(Game.player, 9.0, 0.25)
			await wait(0.8)
			await cshot("02_%s_%02d" % [k, int(h)])
		Game.player.camera_release()
	Clock.set_hour(10.0, 1)
	# 3. high overview
	await at(Vector2(0, 0), 0.0)
	Game.player.camera_focus(Vector3(0, 0, -10), 90.0, 0.9)
	await wait(1.0)
	await cshot("03_overview")
	Game.player.camera_release()
	# 4. long toast (the missed-prayer copy) at this size
	UI.toast("Solat Subuh terlepas. Solat wajib walau dalam apa keadaan. Solatlah pada awal waktu dan jangan melengahkannya (m/s 7). Waktu seterusnya peluang baharu, ambil wuduk awal.", "batal", 7.0)
	await wait(0.6)
	await cshot("04_long_toast")
	await wait(1.0)
	# 5. screens
	Game.telefon.open(); await wait(0.8); await cshot("05_telefon"); audit("w_telefon"); await close_all(); Game.telefon.close(); await wait(0.4)
	feat("kerja").open_board(true); await wait(0.8); await cshot("06_kerja"); audit("w_kerja"); await close_all()
	RP.reg["kedai"].open_shop("baju"); await wait(0.8); await cshot("07_kedai"); audit("w_kedai"); await close_all()
	feat("net")._open_menu(); await wait(0.8); await cshot("08_lobby"); audit("w_lobby"); await close_all()
	feat("kuiz").play(); await wait(0.8); await cshot("09_kuiz_picker"); await close_all()
	# 6. kelas: first lesson, first slides
	await at(Map.POINTS["kelasPapan"] + Vector2(0, 4), 0.0)
	feat("kelas").run_lesson("silibus_hadas")
	for i in 14:
		await wait(1.2)
		await cshot("10_kelas_%02d" % i)
		if i == 2: audit("w_kelas")
		if not press_text(["Seterusnya", "Teruskan", "Faham", "Mula"]):
			if not press_choice(): key(KEY_ENTER)
	await close_all()
	await wait(1.0)
	# 7. wuduk
	await close_all()
	await at(Map.POINTS["wudukPaip"][2] + Vector2(0, 0.5), 0.0)
	feat("wuduk").start(2)
	for i in 10:
		await wait(1.0)
		await cshot("11_wuduk_%02d" % i)
		if i == 1: audit("w_wuduk")
		press_text(["Mula", "Teruskan", "1.", "NIAT"])
