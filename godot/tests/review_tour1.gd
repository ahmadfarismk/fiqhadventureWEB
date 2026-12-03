extends "res://tests/review_base.gd"
## HUD, phone, every phone app
func run() -> void:
	await shot("01_hud"); audit("01_hud")
	Game.telefon.open(); await wait(0.8)
	await shot("02_phone"); audit("02_phone")
	Game.telefon.close(); await wait(0.3)
	for a in Game.telefon.apps:
		print("APP ", a["id"])
	for a in Game.telefon.apps.duplicate():
		var id: String = a["id"]
		a["open"].call()
		await wait(1.2)
		await shot("app_" + id); audit("app_" + id)
		for i in 3:
			if UI.modal_open: UI.panel_close(null)
			key(KEY_ESCAPE)
			await wait(0.4)
		if Game.player.frozen: Game.player.unfreeze()
