extends Node3D
## Debug lineup for Avatar (G-003). Run: Godot --path godot res://avatar/lineup.tscn
##   Keys: Left/Right pan, Up/Down zoom, Space = next anim for everybody, E = next emote, G = toggle gulung (wuduk ready),
##         H = swap headwear songkok/kopiah, P = auto_props on/off.  Without keys the whole row cycles anims every 3 s.
## Screenshot mode (user args after "--"):  --shot=<png path> --presets=a,b,c --anims=x,y --t=0.4 --cam=front|side|close|top
##   --gulung   (rolled sleeves + hems)   --emote=happy
## With --anims the avatars take the anims in order (avatar i gets anims[i % n]); frozen at time t, then the game quits.

const SPACING := 1.15

var avs: Array = []
var cam: Camera3D
var info: Label
var anim_i := 0
var emote_i := 0
var timer := 0.0
var cam_x := 0.0
var cam_d := 5.2


func _ready() -> void:
	var args := {}
	for a in OS.get_cmdline_user_args():
		var kv := a.lstrip("-").split("=", true, 1)
		args[kv[0]] = kv[1] if kv.size() > 1 else "1"
	var ids: Array = Avatar.PRESETS.keys()
	if args.has("presets"):
		ids = (args["presets"] as String).split(",")
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color("#8FD0DE")
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("#BFD7E6")
	env.ambient_light_energy = 0.55
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-42, 28, 0)
	sun.light_energy = 0.8
	add_child(sun)
	var ground := MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = Vector2(60, 12)
	ground.mesh = pm
	var gm := StandardMaterial3D.new()
	gm.albedo_color = Color("#8DB36B")
	ground.material_override = gm
	add_child(ground)
	for i in range(ids.size()):
		var av := Avatar.new_avatar(ids[i])
		av.position = Vector3((i - (ids.size() - 1) / 2.0) * SPACING, 0, 0)
		add_child(av)
		avs.append(av)
		var l := Label3D.new()
		l.text = ids[i]
		l.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		l.pixel_size = 0.004
		l.position = av.position + Vector3(0, 2.0, 0)
		l.no_depth_test = true
		add_child(l)
	cam = Camera3D.new()
	cam.fov = 40
	add_child(cam)
	info = Label.new()
	info.position = Vector2(8, 8)
	var cl := CanvasLayer.new()
	cl.add_child(info)
	add_child(cl)
	if args.has("count"):
		for a: Avatar in avs:
			var n := 0
			var stack: Array = [a]
			while not stack.is_empty():
				var x: Node = stack.pop_back()
				if x is MeshInstance3D:
					n += 1
				stack.append_array(x.get_children())
			print("MESHES ", a.look.get("style"), " ", a.look.get("headwear"), " ", n)
		var a0: Avatar = avs[0]
		for pn in ["hand_r", "hand_l", "head", "foot_r", "foot_l", "mouth", "broom"]:
			print("POINT ", pn, " ", a0.point(pn) != a0)
		print("PRESETS ", Avatar.PRESETS.size(), " ANIMS ", Avatar.ANIMS.size())
		get_tree().quit()
		return
	if args.has("shot"):
		await _shot(args)
	else:
		cam_d = maxf(5.2, ids.size() * SPACING * 0.62)
		_apply_anim()


func _shot(args: Dictionary) -> void:
	var anims: Array = (args.get("anims", "idle") as String).split(",")
	var t0 := float(args.get("t", "0.3"))
	for i in range(avs.size()):
		var a: Avatar = avs[i]
		if args.has("gulung"):
			a.set_wuduk_ready(true)
		if args.has("emote"):
			a.set_emote(args["emote"])
		if args.has("auto_props"):
			a.auto_props = true
		if args.has("yaw"):
			a.rotation_degrees.y = float(args["yaw"])
		a.play(anims[i % anims.size()])
		a.set_process(false)
		a._t = t0 - 1.0 + float(args.get("tstep", "0")) * i
		for f in range(60):
			a._process(1.0 / 60.0)
	var n := avs.size()
	var cw := str(args.get("cam", "front"))
	var cx := 0.0
	var focus := Vector3(0, 0.75, 0)
	match cw:
		"front":
			cam.fov = 26
			cam.position = Vector3(cx, 1.0, maxf(4.5, n * SPACING * 1.25))
			cam.look_at(Vector3(cx, 0.78, 0))
		"faces":
			cam.fov = 14
			cam.position = Vector3(0, 1.4, maxf(7.0, n * SPACING * 1.75))
			cam.look_at(Vector3(0, 1.25, 0))
		"side":
			cam.position = Vector3(4.0, 1.0, 0)
			cam.look_at(Vector3(0, 0.78, 0))
		"close":
			cam.fov = 30
			var who: Node3D = avs[0]
			var hp: Vector3 = who.global_position + Vector3(0, 1.1 * who.scale.y, 0)
			cam.position = hp + Vector3(0.9, 0.05, 2.2) * (1.0 if args.get("cam2", "") != "side" else 0.0) + (Vector3(3.0, 0.0, 0.4) if args.get("cam2", "") == "side" else Vector3.ZERO)
			cam.look_at(hp)
		"top":
			cam.position = Vector3(0, 5, 2.5)
			cam.look_at(Vector3(0, 0.5, 0))
	await RenderingServer.frame_post_draw
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(str(args["shot"]))
	get_tree().quit()


func _apply_anim() -> void:
	var an: String = Avatar.ANIMS[anim_i % Avatar.ANIMS.size()]
	for a: Avatar in avs:
		a.play(an)
	info.text = "anim: %s   emote: %s   (Space/E/G/H/P, arrows)" % [an, Avatar.EMOTES.keys()[emote_i % Avatar.EMOTES.size()]]


func _unhandled_input(e: InputEvent) -> void:
	if e is InputEventKey and e.pressed:
		match e.keycode:
			KEY_SPACE:
				anim_i += 1
				timer = 0.0
				_apply_anim()
			KEY_E:
				emote_i += 1
				for a: Avatar in avs:
					a.set_emote(Avatar.EMOTES.keys()[emote_i % Avatar.EMOTES.size()])
				_apply_anim()
			KEY_G:
				for a: Avatar in avs:
					a.set_wuduk_ready(not a.lengan_gulung)
			KEY_H:
				for a: Avatar in avs:
					a.set_headwear("kopiah" if a.look.get("headwear") == "songkok" else "songkok" if a.look.get("headwear") == "kopiah" else str(a.look.get("headwear")), "#FFFFFF" if a.look.get("headwear") == "songkok" else null)
			KEY_P:
				for a: Avatar in avs:
					a.auto_props = not a.auto_props


func _process(dt: float) -> void:
	if avs.is_empty() or cam == null or not info:
		return
	if Input.is_key_pressed(KEY_LEFT):
		cam_x -= dt * 4.0
	if Input.is_key_pressed(KEY_RIGHT):
		cam_x += dt * 4.0
	if Input.is_key_pressed(KEY_UP):
		cam_d = maxf(1.5, cam_d - dt * 4.0)
	if Input.is_key_pressed(KEY_DOWN):
		cam_d += dt * 4.0
	if info.text != "" and not OS.get_cmdline_user_args().has("--shot"):
		timer += dt
		if timer > 3.0:
			timer = 0.0
			anim_i += 1
			_apply_anim()
		cam.position = Vector3(cam_x, 1.1, cam_d)
		cam.look_at(Vector3(cam_x, 0.8, 0))
