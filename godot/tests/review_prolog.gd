extends Node
## G-019 review probe: runs the prologue, saves a frame + positions every second.
const OUT := "C:/Users/faris/Documents/Projects/D_Blox/flyhigh/Ibadah UPKK/build/review/"
func _ready() -> void:
	_run.call_deferred()
func _shot(n: String) -> void:
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(OUT + n + ".png")
func _run() -> void:
	await get_tree().create_timer(1.0).timeout
	State.data = State.fresh()
	State.set_v("cerita", {"bab": 0, "step": 0, "done": {}, "selesai": {}, "prolog": false})
	get_parent().get_node("Hud")._start()
	var mak = null
	for i in 40:
		await get_tree().create_timer(1.0).timeout
		mak = Game.world.get_npc("cerita_mak")
		var p = Game.player
		var s := "t=%d player=%s yaw=%.2f ground=%.2f" % [i, p.global_position, p.avatar.rotation.y, Game.world.ground_at(p.global_position.x, p.global_position.z)]
		if mak: s += " mak=%s yaw=%.2f" % [mak.position, mak.rotation.y]
		for k in ["cerita_aisyah_p","cerita_hafiz_p"]:
			var n = Game.world.get_npc(k)
			if n and is_instance_valid(n): s += " %s=%s" % [k, n.position]
		s += " hour=%.2f modal=%s" % [Clock.hour, UI.modal_open]
		print("PRO ", s)
		await _shot("pro_%02d" % i)
		if UI.modal_open:
			var e := InputEventKey.new(); e.keycode = KEY_ENTER; e.pressed = true
			Input.parse_input_event(e)
		if State.get_v("cerita").get("prolog", false) and i > 5:
			break
	get_tree().quit()
