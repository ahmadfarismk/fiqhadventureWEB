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
		if absf(fy - gy) > 0.12: notes.append("floor_y=%.2f vs ground_at=%.2f" % [fy, gy])
	print("GEOM %-34s (%.1f,%.1f) %s" % [tag, p.x, p.y, " | ".join(notes) if not notes.is_empty() else "ok"])
func _run() -> void:
	await get_tree().create_timer(2.0).timeout
	var pts := {"cerita:kawan": Vector2(59.5,22), "cerita:karim": Vector2(11.5,-40), "cerita:faiz": Vector2(-82.5,10), "cerita:sofia": Vector2(65.5,-36), "cerita:hamid": Vector2(-84.5,56), "cerita:encik_faiz": Vector2(-84.5,68), "cerita:abah": Vector2(-36.5,34), "prolog:path0": Vector2(-54,24), "prolog:path1": Vector2(-38,26), "prolog:path2": Vector2(-38,33), "prolog:mak_end": Vector2(-36.6,33.4), "prolog:aisyah": Vector2(-41,24.5), "prolog:hafiz": Vector2(-39,24.5), "kedai:faiz_rp": Vector2(-80.9,8.8), "kuiz:sofia_rp": Vector2(61.5,-34.5), "jeti": Vector2(-90,62)}
	for k in pts: _check(k, pts[k])
	for pt in [Vector2(-38,36), Vector2(-38,38), Vector2(-41,40), Vector2(-41,43), Vector2(-40,41), Vector2(-36,42)]: _check("house_probe", pt)
	get_tree().quit()
