extends RefCounted
## Models exported from the Fiqh Adventure Roblox place (Daniel). Only meshes and textures our own team
## uploaded are exported; third-party Creator Store pieces were left out or rebuilt as simple stand-ins.
## Exporter + builder live outside the repo (FiqhAdventure-RobloxExport/tools); see README.md here.
##
## build(W) places each model at its map spot and gives it a static trimesh collider (layer 1, like the
## procedural buildings). A model whose .glb is missing or fails to load is skipped with a warning, and
## the procedural piece it stands in for stays (replaces(key) is false then).
## Call order in world.gd: after Buildings.build (so W.blocked holds the buildings), before Nature.build
## (so trees and bushes keep clear of the models).

const DIR := "res://roblox/models/"

## glb: file in DIR
## at: map point (x, z) for the footprint centre, or try: candidate points, first free one wins
## yaw: degrees around Y; fit: largest footprint (w, d) in metres, uniform scale down to fit (omit = native 0.28 m/stud)
## y: fixed height of the model's lowest point (omit = ground height at the centre)
## solid: trimesh collider (default true); replaces: procedural piece to leave out
const MODELS := [
	{"glb": "padang.glb", "at": Vector2(22, 52), "fit": Vector2(36, 26), "replaces": "padang"},
	{"glb": "fountain.glb", "try": [Vector2(-22, -32), Vector2(-26, -40), Vector2(-20, -8)]},
	{"glb": "torre_reloj.glb", "try": [Vector2(24, -18), Vector2(30, -10), Vector2(-14, -16)]},
	{"glb": "feri.glb", "at": Vector2(-100, 57.5), "y": -1.0, "solid": false},
]


## true when a Roblox model will stand in for this procedural piece (only "padang" for now)
static func replaces(key: String) -> bool:
	for m: Dictionary in MODELS:
		if str(m.get("replaces", "")) == key and ResourceLoader.exists(DIR + str(m["glb"])):
			return true
	return false


static func build(W) -> void:
	var root := Node3D.new()
	root.name = "RobloxModels"
	W.add_child(root)
	for m: Dictionary in MODELS:
		var path := DIR + str(m["glb"])
		if not ResourceLoader.exists(path):
			push_warning("RobloxModels: missing " + path)
			continue
		var ps := load(path) as PackedScene
		if ps == null:
			push_warning("RobloxModels: cannot load " + path)
			continue
		var node := ps.instantiate() as Node3D
		var box := _aabb(node)
		var s := 1.0
		var fit: Vector2 = m.get("fit", Vector2.ZERO)
		if fit != Vector2.ZERO and box.size.x > 0.0 and box.size.z > 0.0:
			s = minf(1.0, minf(fit.x / box.size.x, fit.y / box.size.z))
		var yaw := deg_to_rad(float(m.get("yaw", 0.0)))
		var foot := Vector2(box.size.x, box.size.z) * s
		if absf(sin(yaw)) > 0.7:
			foot = Vector2(foot.y, foot.x)
		var at := _spot(W, m, foot)
		if at == Vector2.INF:
			push_warning("RobloxModels: no free spot for " + path)
			node.free()
			continue
		var y: float = float(m["y"]) if m.has("y") else W.ground_at(at.x, at.y)
		# the builder puts the origin at the footprint centre and lowest point; re-centre in case it moved
		var off := Vector3(box.get_center().x, box.position.y, box.get_center().z)
		var basis := Basis(Vector3.UP, yaw).scaled(Vector3.ONE * s)
		node.transform = Transform3D(basis, Vector3(at.x, y, at.y) - basis * off)
		node.name = str(m["glb"]).get_basename()
		root.add_child(node)
		if bool(m.get("solid", true)):
			for mi: MeshInstance3D in node.find_children("*", "MeshInstance3D", true, false):
				mi.create_trimesh_collision()
				for sb: StaticBody3D in mi.find_children("*", "StaticBody3D", false, false):
					sb.collision_layer = 1
					sb.collision_mask = 0
		W.blocked.append(Rect2(at - foot * 0.5, foot).grow(1.5))


## fixed "at", or the first "try" point whose footprint keeps off roads and blocked rects
static func _spot(W, m: Dictionary, foot: Vector2) -> Vector2:
	# loaded here, not preloaded: terrain.gd preloads this script
	var terrain: GDScript = load("res://world/terrain.gd")
	if m.has("at"):
		return m["at"]
	for c: Vector2 in m.get("try", []):
		var r := Rect2(c - foot * 0.5, foot)
		var ok := true
		for b: Rect2 in W.blocked:
			if b.intersects(r):
				ok = false
				break
		if ok:
			for p: Vector2 in [r.position, r.end, Vector2(r.position.x, r.end.y), Vector2(r.end.x, r.position.y), c]:
				if terrain.on_road(p, 0.5):
					ok = false
					break
		if ok:
			return c
	return Vector2.INF


## local bounding box of every mesh under `node` (node not in the tree yet)
static func _aabb(node: Node3D) -> AABB:
	var out := AABB()
	var first := true
	for mi: MeshInstance3D in node.find_children("*", "MeshInstance3D", true, false):
		if mi.mesh == null:
			continue
		var xf := Transform3D()
		var n: Node = mi
		while n != node and n is Node3D:
			xf = (n as Node3D).transform * xf
			n = n.get_parent()
		var b: AABB = xf * mi.mesh.get_aabb()
		out = b if first else out.merge(b)
		first = false
	return out
