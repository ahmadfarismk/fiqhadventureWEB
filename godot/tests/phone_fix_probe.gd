extends "res://tests/review_base.gd"
## Phone check fixes: compass label pinned, arrow off the joystick, touch prompt text, Misi Hari Ini buttons.

func run() -> void:
	Game.is_touch = true
	var p: CharacterBody3D = Game.player
	var m: Vector2 = Map.PLACES["masjid"]["door"]
	p.teleport(Map.v3(Map.POINTS["spawn"], 0.5), 0.0)
	Game.telefon.objective = {"at": m, "label": "probe"}
	UI.objective("Solat di masjid bila masuk waktu")
	feat("daily")._refresh_chip()
	for yaw_off in [0.0, PI * 0.75, -PI * 0.6]:
		var d := m - Map.POINTS["spawn"]
		p._yaw = atan2(-d.x, -d.y) + yaw_off
		await wait(1.5)
		var k = feat("kompas")
		print("yaw+%.2f arrow=%s chip=%s" % [yaw_off, k._wrap.position, k._chip.get_global_rect()])
		await shot("compass_%d" % int(yaw_off * 100))
	print("harian: ", feat("daily")._chip.get_child(0).text)
	feat("guide").open_today()
	await wait(1.0)
	await shot("misi")
