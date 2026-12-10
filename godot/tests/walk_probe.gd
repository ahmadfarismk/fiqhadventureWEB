extends "res://tests/review_base.gd"
## Walks the player in straight lines (the way a child follows the arrow) and reports where it gets blocked.

func run() -> void:
	var p: CharacterBody3D = Game.player
	await leg(p, Map.POINTS["spawn"], Map.PLACES["wuduk"]["door"])
	await leg(p, Map.PLACES["rumahSaya"]["door"], Map.PLACES["masjid"]["door"])
	await leg(p, Map.POINTS["rumahKatil"], Map.PLACES["wuduk"]["door"])

func leg(p: CharacterBody3D, from: Vector2, to: Vector2) -> void:
	p.teleport(Map.v3(from, 0.5), 0.0)
	Game.telefon.objective = {"at": to, "label": "probe"}
	await wait(1.5)
	var stuck := 0.0
	var last := p.global_position
	var t := 0.0
	Input.action_press("move_forward")
	while t < 40.0:
		var d := Vector2(to.x - p.global_position.x, to.y - p.global_position.z)
		if d.length() < 1.5:
			break
		var k = feat("kompas") if get_parent().has_node("kompas") else null
		if k and k._grid_row >= 160:
			var ahead: Vector2 = k._along(k._live_path(Vector2(p.global_position.x, p.global_position.z)), 2.5)
			d = Vector2(ahead.x - p.global_position.x, ahead.y - p.global_position.z)
		p._yaw = atan2(-d.x, -d.y)
		await get_tree().physics_frame
		var dt := get_physics_process_delta_time()
		t += dt
		if from == Map.POINTS["rumahKatil"] and t > 3.0 and t - dt <= 3.0:
			await shot("route_out")
		if from == Map.POINTS["rumahKatil"] and t > 5.5 and t - dt <= 5.5:
			await shot("route_yard")
		if p.global_position.distance_to(last) < 0.5 * dt:
			stuck += dt
			if stuck > 1.0:
				var hits: Array = []
				for i in p.get_slide_collision_count():
					var c := p.get_slide_collision(i)
					var o := c.get_collider() as Node
					hits.append("%s (%s)" % [o.get_path() if o else "?", c.get_normal()])
				print("STUCK at %s y=%.2f after %.1fs -> %s" % [Vector2(p.global_position.x, p.global_position.z), p.global_position.y, t, hits])
				var kk = feat("kompas")
				print("   path ", kk._path.slice(0, 8), " solid(-29,33)=", kk._grid.is_point_solid(kk._cell(Vector2(-29, 33))), " (-29,31)=", kk._grid.is_point_solid(kk._cell(Vector2(-29, 31))))
				await shot("stuck_%d_%d" % [int(from.x), int(to.x)])
				break
		else:
			stuck = 0.0
		last = p.global_position
	Input.action_release("move_forward")
	var left := Vector2(to.x - p.global_position.x, to.y - p.global_position.z).length()
	print("LEG %s -> %s: %.1fs, %.1f m left" % [from, to, t, left])
