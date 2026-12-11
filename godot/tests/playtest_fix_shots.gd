extends "res://tests/phone_ui_shots.gd"
## Checks for the Dec 11 web play-through fixes (Daniel): saves PNGs and prints PASS/FAIL lines.
##   --resolution 1000x580 -- --probe=res://tests/playtest_fix_shots.gd --sz=d --out=/some/dir/
## Turns off the system font fallback first, so text renders like the web build (no OS fonts there).
## Not a feature.


func _ok(what: String, cond: bool) -> void:
	print(("FIX PASS  " if cond else "FIX FAIL  ") + what)


func run() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--out="):
			out_dir = a.substr(6)
	for path in ["res://assets/fonts/Nunito.ttf", "res://assets/fonts/Fredoka.ttf"]:
		(load(path) as FontFile).allow_system_fallback = false

	# 1. Glyphs: Fredoka now falls back to Nunito (√ and ≈), drawn quiz stars instead of ★/☆.
	var fred: FontFile = load("res://assets/fonts/Fredoka.ttf")
	_ok("Fredoka falls back to Nunito", fred.fallbacks.size() > 0)
	_ok("Nunito has √ and ≈", (load("res://assets/fonts/Nunito.ttf") as FontFile).has_char(0x221A) and (load("res://assets/fonts/Nunito.ttf") as FontFile).has_char(0x2248))
	var k: Node = C.kelas
	var lid := str((k.get("_lessons") as Array)[0]["id"])
	State.update("kelas", func(s): s[lid] = {"done": true})
	k.call("open_board")
	await _skip_talk(3.0)
	await snap("fix_papan_glyph")
	UI.panel_close("")
	await _skip_talk(3.0)

	# 2. Wuduk: E at the pavilion door (where the story/azan ring sits) now offers "Ambil wuduk".
	var door: Vector2 = Map.PLACES["wuduk"]["door"]
	Game.player.teleport(Vector3(door.x, 0.2, door.y), 0.0)
	await wait(0.8)
	var cur: Dictionary = Game.interact.get("_current")
	_ok("door prompt is Ambil wuduk (got '%s')" % str(cur.get("label", "")), str(cur.get("label", "")) == "Ambil wuduk")
	await snap("fix_wuduk_pintu")

	# 3. Signboard: camera pulled back toward the Tempat Wuduk sign stops in front of it (was a full green screen).
	Game.player.teleport(Vector3(door.x, 0.2, door.y + 1.2), 0.0)   # facing away from the pavilion
	Game.player.set("_yaw", PI)          # camera behind the child = towards the sign
	Game.player.set("_pitch", 0.55)
	await wait(1.2)
	await snap("fix_papan_tanda_kamera")

	# 4. Tertib camera at the middle tap: no pavilion post filling the frame.
	var w := _feat("wuduk")
	w.call("start", 2)
	await _skip_talk(4.0)
	var t: Dictionary = (w.get("_taps") as Array)[2]
	var a := atan2(t["spout"].x - t["stand"].x, t["spout"].z - t["stand"].z)
	# The step shots go through camera_focus, so test the straight line from the focus to where each camera sits.
	var space := Game.player.get_world_3d().direct_space_state
	for dist in [3.2, 2.5]:
		var yaw: float = a + 1.3
		var focus: Vector3 = Game.player.global_position + Vector3(0, 1.1 - 0.2 * dist, 0)
		var cam: Vector3 = focus + Vector3(sin(yaw) * cos(0.2), sin(0.2), cos(yaw) * cos(0.2)) * dist
		var q := PhysicsRayQueryParameters3D.create(focus, cam)
		q.exclude = [Game.player.get_rid()]
		var hit := space.intersect_ray(q)
		print("TERTIB dist %.1f cam=%s hit=%s" % [dist, cam, hit.get("collider", null)])
		if dist == 2.5:
			_ok("Tertib camera line clear at 2.5 m", hit.is_empty())
	Game.player.camera_focus(Game.player.global_position + Vector3(0, 0.6, 0), 2.5, 0.2, a + 1.3)
	await wait(1.0)
	await snap("fix_tertib")
	w.call("_abort")
	await _skip_talk(3.0)

	# 5. Class step: the story marker now sits at the whiteboard, inside the school.
	var bab: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://features/cerita/bab.json"))
	var kel: Dictionary = (bab["bab"][0]["objectives"] as Array).filter(func(o): return o["id"] == "kelas")[0]
	_ok("Bab 1 kelas marker at kelasPapan", str(kel["at"]) == "kelasPapan")
	var sd: Vector2 = Map.PLACES["sekolah"]["door"]
	Game.player.teleport(Vector3(sd.x, 0.2, sd.y + 2.0), PI)
	Game.world.marker(Map.v3(Map.POINTS["kelasPapan"], 0.0))
	UI.objective("Belajar di Sekolah KAFA")
	await wait(1.5)
	await snap("fix_kelas_penanda")
