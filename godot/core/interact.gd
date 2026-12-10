class_name Interact
extends Node
## Proximity prompts ("E · Ambil wuduk") and enter/exit zones. Game.interact is the single instance.
##
## Game.interact.add({id, at: Vector2(x,z), radius = 2.2, label, key = "E", enabled: Callable, on_use: Callable}) -> id
## Game.interact.zone({id, at: Vector2, radius | box: Rect2, on_enter: Callable, on_exit: Callable}) -> id
## Game.interact.remove(id);  await Game.interact.run(fn) runs an action with prompts hidden (no double triggers).
## Zones also emit Bus "zone_enter" / "zone_exit" {id}.

var busy := false
var _prompts: Dictionary = {}
var _zones: Dictionary = {}
var _current: Dictionary = {}
var _button: Button


func _ready() -> void:
	_button = Button.new()
	_button.theme_type_variation = "Prompt"
	_button.focus_mode = Control.FOCUS_NONE
	_button.custom_minimum_size = Vector2(0, 52)
	_button.visible = false
	_button.pressed.connect(_use)
	UI.root.add_child(_button)
	_button.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM, Control.PRESET_MODE_MINSIZE, 0)
	_button.offset_top -= 130
	_button.offset_bottom -= 130
	_button.grow_horizontal = Control.GROW_DIRECTION_BOTH
	_button.grow_vertical = Control.GROW_DIRECTION_BEGIN


func add(p: Dictionary) -> String:
	var d := {"radius": 2.2, "key": "E", "label": ""}
	d.merge(p, true)
	_prompts[d["id"]] = d
	return d["id"]


func zone(z: Dictionary) -> String:
	var d := z.duplicate()
	d["inside"] = false
	_zones[d["id"]] = d
	return d["id"]


func remove(id: String) -> void:
	_prompts.erase(id)
	_zones.erase(id)
	if _current.get("id", "") == id:
		_hide()


## Run an async action with prompts hidden; ignored while another one runs.
func run(fn: Callable) -> void:
	if busy:
		return
	busy = true
	_hide()
	await fn.call()
	busy = false


func _process(_dt: float) -> void:
	if Game.player == null:
		return
	var pos := Vector2(Game.player.global_position.x, Game.player.global_position.z)
	for z: Dictionary in _zones.values():
		var inside: bool = z["box"].has_point(pos) if z.has("box") else pos.distance_to(z["at"]) <= float(z.get("radius", 2.0))
		if inside != z["inside"]:
			z["inside"] = inside
			var cb: Callable = z.get("on_enter" if inside else "on_exit", Callable())
			if cb.is_valid():
				cb.call()
			Bus.emit_event("zone_enter" if inside else "zone_exit", {"id": z["id"]})
	var blocked := busy or UI.modal_open or Game.player.frozen or not Game.started
	var best: Dictionary = {}
	var best_d := INF
	if not blocked:
		for p: Dictionary in _prompts.values():
			var d := pos.distance_to(p["at"])
			if d > float(p["radius"]):
				continue
			var score := d - float(p.get("priority", 0)) * 1000.0  # higher priority (story objectives) beats nearer generic prompts
			if score >= best_d:
				continue
			var en: Callable = p.get("enabled", Callable())
			if en.is_valid() and not en.call():
				continue
			best = p
			best_d = score
	if best.get("id", "") != _current.get("id", ""):
		_current = best
		if best.is_empty():
			_hide()
		else:
			_button.text = str(best["label"]) if Game.is_touch else "%s  ·  %s" % [best["key"], best["label"]]  # phones tap the button; no "E"
			_button.visible = true
			_button.pivot_offset = _button.size / 2.0
			_button.scale = Vector2(0.8, 0.8)
			create_tween().tween_property(_button, "scale", Vector2.ONE, 0.3).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)


func _unhandled_input(e: InputEvent) -> void:
	if e.is_action_pressed("interact") and not e.is_echo():
		_use()


func _hide() -> void:
	_current = {}
	if _button:
		_button.visible = false


func _use() -> void:
	if _current.is_empty() or busy:
		return
	var p := _current
	var cb: Callable = p.get("on_use", Callable())
	if cb.is_valid():
		run(cb)
