extends "res://tests/review_base.gd"
## Harian line under the objective chip; arrows on a road.

func run() -> void:
	var dl = feat("daily")
	await wait(0.5)
	print("HARIAN: vis=", dl._chip.visible, " text=", dl._chip.get_child(0).text)
	Bus.emit_event("kuiz_selesai")
	await wait(0.3)
	print("HARIAN after kuiz: ", dl._chip.get_child(0).text)
	var p: CharacterBody3D = Game.player
	var m: Vector2 = Map.PLACES["masjid"]["door"]
	var r: Array = Map.ROADS[0]
	var on := Vector2(r[0], r[1]).lerp(Vector2(r[2], r[3]), 0.3)
	p.teleport(Map.v3(on, 0.5), 0.0)
	Game.telefon.objective = {"at": m, "label": "probe"}
	var d := m - on
	p._yaw = atan2(-d.x, -d.y)
	await wait(3.0)
	await shot("arrows_road")
	UI.objective("Pergi ke masjid untuk solat Zohor")
	await wait(4.0)
	await shot("harian_chip")
	var n: Node = dl._chip
	while n != null and n is CanvasItem:
		print("  ", n.name, " vis=", n.visible, " rect=", (n as Control).get_global_rect() if n is Control else "")
		n = n.get_parent()
