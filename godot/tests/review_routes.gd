extends "res://tests/review_base.gd"
## walk every villager route / kid area / chicken home at 1.5 m steps and report solid overlaps
func run() -> void:
	var L = Game.world._life
	print("ROUTE problems=", L.problems)
	var bad := 0
	for ag: Dictionary in L._agents:
		if ag["kind"] == "v":
			var r: Array = ag["route"]
			for i in r.size() - 1:
				var a: Vector2 = r[i]; var b: Vector2 = r[i + 1]
				var n := int(a.distance_to(b) / 1.5)
				for k in n + 1:
					var p: Vector2 = a.lerp(b, float(k) / maxf(n, 1))
					var s := solid_at(Vector3(p.x, Game.world.ground_at(p.x, p.y), p.y))
					if s != "":
						bad += 1
						if bad < 25: print("ROUTE villager %s at (%.1f,%.1f) solid=%s" % [ag["n"].name, p.x, p.y, s])
	print("ROUTE villager solid hits=", bad)
	for c in L._chickens:
		var p: Vector2 = c["home"]
		var s := solid_at(Vector3(p.x, Game.world.ground_at(p.x, p.y), p.y))
		if s != "": print("ROUTE chicken home ", p, " solid=", s)
	# kids pad
	var pd: Rect2 = L._pad
	var hits := 0
	var x := pd.position.x
	while x < pd.end.x:
		var z := pd.position.y
		while z < pd.end.y:
			if solid_at(Vector3(x, Game.world.ground_at(x, z), z)) != "": hits += 1; print("ROUTE padang solid at ", x, ",", z)
			z += 3.0
		x += 3.0
	print("ROUTE padang hits=", hits)
