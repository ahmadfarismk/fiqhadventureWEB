extends Node
## G-019: checks every interact point / zone / NPC / Map point against building footprints, lake, and physics colliders.
func _ready() -> void:
	_run.call_deferred()
func _lake(p: Vector2) -> float:
	var t: Dictionary = Map.PLACES["tasik"]
	var r: Vector2 = (t["size"] as Vector2) * 0.5
	return sqrt(pow((p.x - t["c"].x) / r.x, 2.0) + pow((p.y - t["c"].y) / r.y, 2.0))
func _check(tag: String, p: Vector2) -> void:
	var W = Game.world
	var gy: float = W.ground_at(p.x, p.y)
	var notes: Array = []
	for k in Map.PLACES:
		var pl: Dictionary = Map.PLACES[k]
		var r := Rect2(pl["c"] - pl["size"] * 0.5, pl["size"])
		if r.has_point(p): notes.append("in_footprint:" + k)
	for b: Dictionary in W.buildings:
		if (b["rect"] as Rect2).has_point(p): notes.append("in_building:" + str(b["key"]))
	for rid in Map.RUMAH:
		var r := Rect2(rid["c"] - Vector2(5, 4), Vector2(10, 8))
		if r.has_point(p): notes.append("in_rumah:" + rid["id"])
	if _lake(p) < 1.05: notes.append("LAKE u=%.2f" % _lake(p))
	if gy < -0.2: notes.append("below_ground y=%.2f" % gy)
	if absf(p.x) > 158 or absf(p.y) > 158: notes.append("OFFMAP")
	# physics: capsule at body height
	var space: PhysicsDirectSpaceState3D = get_viewport().world_3d.direct_space_state
	var cap := CapsuleShape3D.new(); cap.radius = 0.3; cap.height = 1.2
	var q := PhysicsShapeQueryParameters3D.new()
	q.shape = cap
	q.transform = Transform3D(Basis(), Vector3(p.x, gy + 0.95, p.y))
	var hits := space.intersect_shape(q, 8)
	var names: Array = []
	for h in hits: names.append(str((h["collider"] as Node).get_path()).get_slice("/", 3) + "/" + str((h["collider"] as Node).name))
	if not hits.is_empty(): notes.append("SOLID:" + ",".join(names))
	# floor under feet
	var rq := PhysicsRayQueryParameters3D.create(Vector3(p.x, gy + 3.0, p.y), Vector3(p.x, gy - 3.0, p.y))
	var rh := space.intersect_ray(rq)
	if rh.is_empty(): notes.append("NO_FLOOR")
	else:
		var fy: float = rh["position"].y
		if absf(fy - gy) > 0.35: notes.append("floor_y=%.2f vs ground_at=%.2f" % [fy, gy])
	print("GEOM %-34s (%.1f,%.1f) %s" % [tag, p.x, p.y, " | ".join(notes) if not notes.is_empty() else "ok"])
func _run() -> void:
	await get_tree().create_timer(2.0).timeout
	var I = Game.interact
	for id in I._prompts: _check("prompt:" + str(id), I._prompts[id]["at"])
	for id in I._zones:
		var z: Dictionary = I._zones[id]
		_check("zone:" + str(id), z["at"] if z.has("at") else (z["box"] as Rect2).get_center())
	for k in Map.POINTS:
		var v: Variant = Map.POINTS[k]
		if v is Array:
			for i in v.size(): _check("point:%s[%d]" % [k, i], v[i])
		else: _check("point:" + k, v)
	for k in Map.PLACES: _check("door:" + k, Map.PLACES[k]["door"])
	for r in Map.RUMAH: _check("rumahdoor:" + r["id"], r["door"])
	for id in Game.world._npcs:
		var n: Node3D = Game.world._npcs[id]
		if is_instance_valid(n): _check("npc:" + str(id), Vector2(n.position.x, n.position.z))
	get_tree().quit()
