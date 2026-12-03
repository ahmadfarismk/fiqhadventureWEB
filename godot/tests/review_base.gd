extends Node
## G-019 shared helpers for review probes. Not a feature. Use: extends "res://tests/review_base.gd"
const OUT := "C:/Users/faris/Documents/Projects/D_Blox/flyhigh/Ibadah UPKK/build/review/"
var tag := "d"   # size tag from --sz=
func _ready() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--sz="): tag = a.substr(5)
	_main.call_deferred()
func _main() -> void:
	await wait(0.8)
	State.data = State.fresh()
	State.set_v("cerita", {"bab": 99, "step": 0, "done": {}, "selesai": {}, "prolog": true})
	var hud = get_parent().get_node("Hud")
	hud._title.queue_free()
	Game.started = true; Clock.running = true
	Game.player.teleport(Map.v3(Map.POINTS["spawn"], 0.5), 0.0)
	Clock.set_hour(10.0, 1)
	await wait(0.5)
	await run()
	print("BASE run returned -> quit")
	get_tree().quit()
func run() -> void: pass
func wait(s: float) -> void: await get_tree().create_timer(s).timeout
func feat(n: String) -> Node: return get_parent().get_node(n)
func shot(n: String) -> void:
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(OUT + n + "_" + tag + ".png")
## audit visible UI: controls outside the viewport, tiny buttons (physical px), report counts
func audit(n: String) -> void:
	var vp := UI.viewport_size()
	var sc: float = float(get_window().size.x) / vp.x
	var off: Array = []
	var small: Array = []
	var stack: Array = [UI.root]
	while not stack.is_empty():
		var c: Node = stack.pop_back()
		for ch in c.get_children(): stack.append(ch)
		if not (c is Control) or not (c as Control).is_visible_in_tree(): continue
		var ct := c as Control
		if ct.size.x < 2 or ct.size.y < 2: continue
		var r := ct.get_global_rect()
		var in_scroll := false
		var p: Node = ct.get_parent()
		while p and p != UI.root:
			if p is ScrollContainer: in_scroll = true
			p = p.get_parent()
		if (ct is Button or ct is Label or ct is RichTextLabel or ct is PanelContainer) and not in_scroll and ct.modulate.a > 0.5:
			if r.position.x < -2 or r.position.y < -2 or r.end.x > vp.x + 2 or r.end.y > vp.y + 2:
				off.append("%s[%s] %s" % [ct.get_class(), ct.name, r])
		if ct is Button and not in_scroll and (ct as Button).disabled == false and ct.mouse_filter != Control.MOUSE_FILTER_IGNORE:
			if minf(r.size.x, r.size.y) * sc < 44.0:
				small.append("%s '%s' %dx%d(logical) -> %dx%d px" % [ct.name, (ct as Button).text.left(20), r.size.x, r.size.y, r.size.x * sc, r.size.y * sc])
	print("AUDIT %s_%s vp=%s scale=%.2f offscreen=%d smallbtn=%d" % [n, tag, vp, sc, off.size(), small.size()])
	for s in off.slice(0, 8): print("   OFF ", s)
	for s in small.slice(0, 6): print("   SMALL ", s)
func buttons() -> Array:
	var out: Array = []
	var stack: Array = [UI.root]
	while not stack.is_empty():
		var c: Node = stack.pop_back()
		for ch in c.get_children(): stack.append(ch)
		if c is Button and (c as Button).is_visible_in_tree() and not (c as Button).disabled: out.append(c)
	return out
func press_text(needles: Array) -> bool:
	for nd in needles:
		for b: Button in buttons():
			if nd in b.text:
				b.pressed.emit(); return true
	return false
var _rot := 0
func press_choice() -> bool:
	var list: Array = []
	for b: Button in buttons():
		if b.theme_type_variation.begins_with("Choice") or (b.size.x > 300 and b.theme_type_variation == ""): list.append(b)
	if list.is_empty(): return false
	_rot += 1
	(list[_rot % list.size()] as Button).pressed.emit()
	return true
func key(k: Key) -> void:
	var e := InputEventKey.new(); e.keycode = k; e.physical_keycode = k; e.pressed = true
	Input.parse_input_event(e)
	var e2 := InputEventKey.new(); e2.keycode = k; e2.physical_keycode = k; e2.pressed = false
	Input.parse_input_event(e2)
## generic autoplay: press through whatever UI is showing. returns when nothing modal/overlay for 3 ticks
func autoplay(prefix: String, secs: float, shot_every: int, until: Callable = Callable()) -> void:
	var t := 0.0
	var tick := 0
	var idle := 0
	var last := ""
	while t < secs:
		await wait(0.45); t += 0.45; tick += 1
		if until.is_valid() and until.call(): break
		var bs := buttons()
		var sig := ""
		for b: Button in bs: sig += b.text.left(8)
		if tick % shot_every == 0 or (sig != last and tick < 6):
			await shot("%s_%03d" % [prefix, tick])
		last = sig
		if bs.is_empty() and not UI.modal_open:
			idle += 1
			if idle > 6: break
			continue
		idle = 0
		if not press_text(["Seterusnya","Teruskan","Faham","Sambung","Mula","Siap","Lagi","Ya, jom","Ya"]):
			if not press_choice():
				# DragCard-based activities: try the gold/sah buttons last
				if not press_text(["Tutup","OK"]): key(KEY_ENTER)
func solid_at(p: Vector3) -> String:
	var space: PhysicsDirectSpaceState3D = get_viewport().world_3d.direct_space_state
	var cap := CapsuleShape3D.new(); cap.radius = 0.3; cap.height = 1.2
	var q := PhysicsShapeQueryParameters3D.new()
	q.shape = cap
	q.transform = Transform3D(Basis(), p + Vector3(0, 0.95, 0))
	var names: Array = []
	for h in space.intersect_shape(q, 8):
		if h["collider"] != Game.player: names.append(str((h["collider"] as Node).name))
	return ",".join(names)
