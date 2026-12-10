extends Node
## Play bot (Daniel): plays a fresh save from the title screen like a child would, with real mouse clicks and key
## presses only: clicks the menu, reads dialogue by clicking, follows the on-screen objective / compass target by
## holding W, presses E near it, and answers panels by clicking buttons. Logs what is on screen and saves screenshots.
##   --resolution 1000x580 -- --probe=res://tests/play_bot.gd --out=/some/dir/ --secs=420
## Move user://save.json away first so it plays as a brand-new child (the bot does not touch the save itself).
## Not a feature.

var out_dir := "user://"
var secs := 420.0
var _n := 0
var _t0 := 0
var _last_shot := -100.0
var _seen_panels: Dictionary = {}
var _last_obj := ""
var _last_pos := Vector3.ZERO
var _stuck := 0.0
var _log: Array = []


func _ready() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--out="):
			out_dir = a.substr(6)
		if a.begins_with("--secs="):
			secs = float(a.substr(7))
	pass   # run with no user://save.json: a new child on a new device
	_t0 = Time.get_ticks_msec()
	_run.call_deferred()


func now() -> float:
	return (Time.get_ticks_msec() - _t0) / 1000.0


func say(s: String) -> void:
	var line := "[%6.1f] %s" % [now(), s]
	print("BOT ", line)
	_log.append(line)


func wait(s: float) -> void:
	await get_tree().create_timer(s).timeout


func snap(tag: String) -> void:
	await RenderingServer.frame_post_draw
	_n += 1
	var p := "%s%03d_%s.png" % [out_dir, _n, tag.validate_filename().left(40)]
	get_viewport().get_texture().get_image().save_png(p)
	say("SHOT " + p.get_file())
	_last_shot = now()


func click(c: Control) -> void:
	var pos: Vector2 = get_viewport().get_final_transform() * (c.get_global_transform_with_canvas() * (c.size * 0.5))
	for down in [true, false]:
		var e := InputEventMouseButton.new()
		e.button_index = MOUSE_BUTTON_LEFT
		e.pressed = down
		e.position = pos
		e.global_position = pos
		Input.parse_input_event(e)
		await wait(0.06)


func key(k: Key) -> void:
	for down in [true, false]:
		var e := InputEventKey.new()
		e.keycode = k
		e.physical_keycode = k
		e.pressed = down
		Input.parse_input_event(e)
		await wait(0.06)


func visible_buttons() -> Array:
	var out: Array = []
	var stack: Array = [UI.root]
	while not stack.is_empty():
		var c: Node = stack.pop_back()
		for ch in c.get_children():
			stack.append(ch)
		if c is BaseButton and (c as Control).is_visible_in_tree() and not (c as BaseButton).disabled:
			var r := (c as Control).get_global_rect()
			if r.size.x > 4 and r.size.y > 4:
				out.append(c)
	return out


func texts_on_screen() -> String:
	var out: PackedStringArray = []
	var stack: Array = [UI.root]
	while not stack.is_empty():
		var c: Node = stack.pop_back()
		for ch in c.get_children():
			stack.append(ch)
		if c is Label and (c as Control).is_visible_in_tree() and (c as Label).text.strip_edges() != "":
			out.append((c as Label).text.strip_edges().replace("\n", " ").left(70))
	return " | ".join(out)


func _run() -> void:
	await wait(1.5)
	await snap("title")
	say("TITLE texts: " + texts_on_screen())
	var started := false
	for b: BaseButton in visible_buttons():
		var t := (b as Button).text if b is Button else ""
		if t.to_lower().contains("sendiri"):
			say("click title button '%s'" % t)
			await click(b)
			started = true
			break
	if not started:
		say("no start button found; pressing Enter")
		await key(KEY_ENTER)
	await wait(1.5)
	while now() < secs:
		await _tick()
	Input.action_release("move_forward")
	Input.action_release("run")
	await snap("end")
	say("END objective=%s harian=%s money=%s" % [_obj_text(), _harian(), State.get_v("wang")])
	var f := FileAccess.open(out_dir + "bot_log.txt", FileAccess.WRITE)
	f.store_string("\n".join(_log))
	get_tree().quit()


func _target() -> Dictionary:
	var o: Dictionary = Game.telefon.objective if Game.telefon else {}
	if o.is_empty() and Game.world:   # the same fallback the Kompas uses: the gold marker
		var mk: Variant = Game.world.get("_marker")
		if mk is Node3D and is_instance_valid(mk):
			o = {"at": Vector2((mk as Node3D).global_position.x, (mk as Node3D).global_position.z), "label": "marker"}
	return o


func _obj_text() -> String:
	var o := _target()
	if o.is_empty():
		return "(none)"
	var ui_obj: Variant = UI.get("_objective_label")
	var chip := (ui_obj as Label).text if ui_obj is Label and (UI.get("_objective") as Control).visible else ""
	return "%s @%s [%s]" % [str(o.get("label", "")), o["at"], chip]


func _harian() -> String:
	var d: Node = get_parent().get_node_or_null("daily")
	if d and d.get("_chip") and (d.get("_chip") as Control).visible:
		return (d.get("_chip").get_child(0) as Label).text
	return "(hidden)"


func _tick() -> void:
	# 1) dialogue box: read it, click to go on
	if UI.get("_dlg_ticket") != null:
		Input.action_release("move_forward")
		var txt := texts_on_screen()
		var key2 := txt.left(90)
		if not _seen_panels.has(key2):
			_seen_panels[key2] = true
			say("DIALOG " + txt.left(220))
			if now() - _last_shot > 4.0:
				await snap("dialog")
		await wait(0.9)   # a child reads for a moment
		var box: Control = UI.get("_dlg_box") if UI.get("_dlg_box") is Control else null
		if box:
			await click(box)
		else:
			await key(KEY_SPACE)
		return
	# 2) any modal: panel, choice, job view
	if int(UI.get("_modal_count")) > 0:
		Input.action_release("move_forward")
		var btns := visible_buttons()
		var names: PackedStringArray = []
		for b in btns:
			names.append((b as Button).text if b is Button and (b as Button).text != "" else str(b.get_meta("gid", b.name)))
		var sig := texts_on_screen().left(120)
		if not _seen_panels.has(sig):
			_seen_panels[sig] = true
			say("PANEL texts=" + texts_on_screen().left(300))
			say("PANEL buttons=" + ", ".join(names))
			await snap("panel")
		var pick: BaseButton = _choose(btns)
		if pick:
			say("click '%s'" % ((pick as Button).text if pick is Button and (pick as Button).text != "" else str(pick.get_meta("gid", pick.name))))
			await click(pick)
		else:
			say("PANEL no button to press; Esc")
			await key(KEY_ESCAPE)
		await wait(0.8)
		return
	# 3) walk to the objective (what the compass / arrows point at)
	var o := _target()
	var ot := _obj_text()
	if ot != _last_obj:
		_last_obj = ot
		say("OBJECTIVE -> %s | harian: %s | screen: %s" % [ot, _harian(), texts_on_screen().left(160)])
		await snap("objective")
	var p: CharacterBody3D = Game.player
	if o.is_empty():
		Input.action_release("move_forward")
		if now() - _last_shot > 10.0:
			say("IDLE no objective. screen: " + texts_on_screen().left(200))
			await snap("idle")
		await key(KEY_E)
		await wait(0.5)
		return
	var at: Vector2 = o["at"]
	var d := at - Vector2(p.global_position.x, p.global_position.z)
	if d.length() < 2.2:
		Input.action_release("move_forward")
		say("at objective '%s' -> press E" % ot)
		await key(KEY_E)
		await wait(1.0)
		if _obj_text() == ot and UI.get("_dlg_ticket") == null and int(UI.get("_modal_count")) == 0:
			say("E did nothing at '%s' (dist %.1f). screen: %s" % [ot, d.length(), texts_on_screen().left(160)])
			await snap("e_nothing")
			# step around: maybe the trigger is a little off
			p.set("_yaw", p.get("_yaw") + 1.2)
			Input.action_press("move_forward")
			await wait(0.6)
			Input.action_release("move_forward")
		return
	var kp: Node = get_parent().get_node_or_null("kompas")   # follow the gold trail like a child would, not a straight line
	var steer := d
	if kp and kp.has_method("_live_path"):
		var me := Vector2(p.global_position.x, p.global_position.z)
		var path: PackedVector2Array = kp.call("_live_path", me)
		for i in range(1, path.size()):
			if path[i].distance_to(me) > 1.2:
				steer = path[i] - me
				break
	p.set("_yaw", atan2(-steer.x, -steer.y))
	Input.action_press("move_forward")
	Input.action_press("run")
	await wait(0.3)
	var moved := p.global_position.distance_to(_last_pos)
	_last_pos = p.global_position
	_stuck = _stuck + 0.3 if moved < 0.05 else 0.0
	if _stuck > 2.0:
		say("STUCK at %s going to '%s' (%.1f m left)" % [p.global_position, ot, d.length()])
		await snap("stuck")
		await key(KEY_SPACE)
		p.set("_yaw", p.get("_yaw") + 0.9)
		await wait(0.6)
		_stuck = 0.0
	if now() - _last_shot > 20.0:
		await snap("walk")


## A child's choice: the main (non-ghost) action, a garment that fits, or the first answer.
func _choose(btns: Array) -> BaseButton:
	var skip := ["berhenti", "tutup", "x", "ii", "batal", "keluar", "tidak"]
	var good := ["tudung_labuh", "baju_kurung", "kain_labuh", "songkok", "kemeja_longgar", "seluar_panjang"]
	for b in btns:   # Kedai Baju: pick the right garments one by one, then Sudah Kemas
		if b.has_meta("gid") and good.has(b.get_meta("gid")) and (b as Button).theme_type_variation != "ChoiceSah":
			return b
	var best: BaseButton = null
	for b in btns:
		var t := ((b as Button).text if b is Button else "").strip_edges().to_lower()
		if t == "" or skip.has(t):
			continue
		if b.get_parent() and str(b.get_parent().name).begins_with("Slot"):
			continue
		if best == null:
			best = b
		if (b as Button).theme_type_variation in ["BtnSah", "BtnGold", "BtnPrimary"]:
			return b
	return best
