extends "res://tests/review_base.gd"
func run() -> void:
	var c = feat("cerita")
	var s: Dictionary = c._st()
	s["bab"] = 7; s["step"] = 0; s["done"] = {"7_abah": true, "7_balai": true}; c._save()
	c._busy = false
	c._next_objective()
	await wait(0.4)
	print("KUIZ cur=", c._cur.get("id"))
	var at: Vector2 = c._pos(c._cur.get("at", "spawn"))
	for off in [Vector2(0, 0), Vector2(1, 1), Vector2(-2, 0), Vector2(0, 3), Vector2(3, 0), Vector2(0, -2)]:
		var p: Vector2 = at + off
		Game.player.teleport(Vector3(p.x, 0.5, p.y), 0.0)
		await wait(0.5)
		print("KUIZ at ", p, " dist=", p.distance_to(at), " prompt=", Game.interact._current.get("id", "NONE"))
	var ids := []
	for k in Game.interact._prompts: ids.append(k)
	print("KUIZ prompts-first: ", ids.find("kerja-papan"), " vs ", ids.find("cerita_kuiz"))
