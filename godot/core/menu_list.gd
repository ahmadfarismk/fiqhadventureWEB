extends VBoxContainer
## Title-screen style menu: frameless, outlined capitals; the chosen row gets a flat lamp-gold bar that runs off the left
## screen edge and a round badge with a star at its end. Mouse hover, arrow keys and Enter all work; a tap selects + presses.
## set_items([{"label": "Main Sendiri", "fn": Callable}, ...]).

const NAVY := Color("0E1A33")
const LAMP := Color("E0A03C")

var row_w := 380.0
var row_h := 54.0
var _rows: Array = []   # [{bar, badge, btn, fn}]
var _sel := -1


func _init() -> void:
	add_theme_constant_override("separation", 2)


func set_items(items: Array) -> void:
	for c in get_children():
		remove_child(c)
		c.queue_free()
	_rows.clear()
	_sel = -1
	for i in items.size():
		_rows.append(_row(str(items[i]["label"]), items[i]["fn"], i))
	select(0, true)


func _row(label: String, fn: Callable, i: int) -> Dictionary:
	var row := Control.new()
	row.custom_minimum_size = Vector2(row_w, row_h)
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(row)
	var bar := Panel.new()  # runs past the left screen edge (the parent is not clipped)
	var sb := StyleBoxFlat.new()
	sb.bg_color = LAMP
	sb.skew = Vector2(0.35, 0)  # slanted right end, echoing the side panel
	bar.add_theme_stylebox_override("panel", sb)
	bar.position = Vector2(-400, 4)
	bar.size = Vector2(row_w + 400 - row_h * 0.5, row_h - 8)
	bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	bar.pivot_offset = Vector2(400, 0)
	row.add_child(bar)
	var badge := Panel.new()
	var bb := StyleBoxFlat.new()
	bb.bg_color = Color.WHITE
	bb.set_corner_radius_all(int(row_h))
	bb.set_border_width_all(4)
	bb.border_color = NAVY
	badge.add_theme_stylebox_override("panel", bb)
	var d := row_h - 2
	badge.size = Vector2(d, d)
	badge.position = Vector2(row_w - d, 1)
	badge.pivot_offset = badge.size / 2
	badge.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var star := Polygon2D.new()
	var pts := PackedVector2Array()
	for k in 10:  # 5-point star
		var r := d * (0.3 if k % 2 == 0 else 0.13)
		var a := -PI / 2 + k * PI / 5
		pts.append(Vector2(d / 2, d / 2) + Vector2(cos(a), sin(a)) * r)
	star.polygon = pts
	star.color = LAMP
	badge.add_child(star)
	row.add_child(badge)
	var btn := Button.new()
	btn.text = label.to_upper()
	btn.flat = true
	btn.focus_mode = Control.FOCUS_NONE
	btn.alignment = HORIZONTAL_ALIGNMENT_LEFT
	btn.set_anchors_preset(Control.PRESET_FULL_RECT)
	for st in ["normal", "hover", "pressed", "hover_pressed", "focus"]:
		var e := StyleBoxEmpty.new()
		e.content_margin_left = 8
		btn.add_theme_stylebox_override(st, e)
	btn.add_theme_font_size_override("font_size", int(row_h * 0.5))  # title-screen size, outside the HUD type scale
	btn.add_theme_color_override("font_outline_color", NAVY)
	btn.mouse_entered.connect(select.bind(i))
	btn.pressed.connect(func():
		select(i)
		AudioBus.sfx("klik")
		fn.call())
	row.add_child(btn)
	return {"bar": bar, "badge": badge, "btn": btn}


func select(i: int, quiet := false) -> void:
	if i == _sel or i < 0 or i >= _rows.size():
		return
	_sel = i
	if not quiet:
		AudioBus.sfx("pilih")
	for k in _rows.size():
		var r: Dictionary = _rows[k]
		var on := k == i
		var btn: Button = r["btn"]
		for c in ["font_color", "font_hover_color", "font_pressed_color", "font_hover_pressed_color"]:
			btn.add_theme_color_override(c, NAVY if on else Color.WHITE)
		btn.add_theme_constant_override("outline_size", 0 if on else 10)
		r["bar"].visible = on
		r["badge"].visible = on
		if on:  # bar sweeps in from the left, badge pops
			var bar: Panel = r["bar"]
			bar.scale = Vector2(0.6, 1)
			var badge: Panel = r["badge"]
			badge.scale = Vector2(0.4, 0.4)
			var tw := create_tween().set_parallel()
			tw.tween_property(bar, "scale", Vector2.ONE, 0.18).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
			tw.tween_property(badge, "scale", Vector2.ONE, 0.25).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)


func _unhandled_input(e: InputEvent) -> void:
	if not is_visible_in_tree() or _rows.is_empty() or not UI._panels.is_empty() or UI._dlg_ticket or e.is_echo():
		return
	if e.is_action_pressed("ui_down"):
		select((_sel + 1) % _rows.size())
	elif e.is_action_pressed("ui_up"):
		select((_sel - 1 + _rows.size()) % _rows.size())
	elif e.is_action_pressed("ui_accept"):
		(_rows[_sel]["btn"] as Button).pressed.emit()
	else:
		return
	get_viewport().set_input_as_handled()
