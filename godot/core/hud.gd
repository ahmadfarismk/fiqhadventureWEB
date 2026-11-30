class_name Hud
extends Node
## Base HUD (port of web/src/features/hud.js): day/clock chip, next-prayer chip with countdown,
## Syiling + mata chips, and the title screen. Emits Bus "game_start" from the Main button.

var _clock: PanelContainer
var _next: PanelContainer
var _wang: PanelContainer
var _mata: PanelContainer
var _title: Control
var _acc := 0.0


func _ready() -> void:
	_clock = UI.chip("", "teal")
	_next = UI.chip("")
	_wang = UI.chip("", "gold")
	_mata = UI.chip("")
	UI.add_to("top_left", _clock)
	UI.add_to("top_left", _next)
	UI.add_to("top_right", _wang)
	UI.add_to("top_right", _mata)
	Bus.on("clock_minute", _draw_clock)
	Bus.on("state_wang", _draw_money)
	Bus.on("state_mata", _draw_money)
	_draw_clock()
	_draw_money()
	_build_title()


func _process(dt: float) -> void:
	_acc += dt
	if _acc >= 0.5:  # the prayer countdown ticks in real seconds
		_acc = 0.0
		_draw_clock()


func _draw_clock() -> void:
	UI.chip_set(_clock, "%s · Hari %d · %s" % [Clock.hari, Clock.day, Clock.label()])
	var w := Clock.open_window()
	if not w.is_empty() and State.solat_done(Clock.day, w["waktu"]["id"]):
		w = {}  # already prayed: stop the countdown
	var gold := not w.is_empty()
	if gold:
		UI.chip_set(_next, "Waktu %s - %ds" % [w["waktu"]["label"], ceili(w["remaining"])])
	else:
		UI.chip_set(_next, "Seterusnya: %s" % Clock.next_waktu()["label"])
	_next.theme_type_variation = "ChipGold" if gold else "Chip"
	((_next.get_child(0)) as Label).theme_type_variation = "LabelNavy" if gold else "LabelOnDark"


func _draw_money() -> void:
	UI.chip_set(_wang, "%d Syiling" % State.get_v("wang"))
	UI.chip_set(_mata, "%d mata" % State.get_v("mata"))


func _build_title() -> void:
	_title = PanelContainer.new()
	(_title as PanelContainer).theme_type_variation = "TitlePanel"
	_title.set_anchors_preset(Control.PRESET_FULL_RECT)
	UI.root.add_child(_title)
	var center := CenterContainer.new()
	_title.add_child(center)
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 10)
	col.alignment = BoxContainer.ALIGNMENT_CENTER
	center.add_child(col)
	var cover := UI.tex("cover")
	if cover:  # cover.webp is not shipped yet; the title simply skips it
		var tr := TextureRect.new()
		tr.texture = cover
		tr.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		tr.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		tr.custom_minimum_size = Vector2(420, 236)
		col.add_child(tr)
	var h := Label.new()
	h.text = "Fiqh Adventure"
	h.theme_type_variation = "LabelTitle"
	h.add_theme_font_size_override("font_size", 52)  # title is the one deliberate exception to the type scale
	h.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(h)
	var sub := Label.new()
	sub.text = "Dunia UPKK"
	sub.theme_type_variation = "LabelGold"
	sub.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(sub)
	var by := Label.new()
	by.text = "Berdasarkan buku UPKK Itu Mudah: Skor 9A - Ibadah"
	by.theme_type_variation = "LabelSmallLight"
	by.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(by)
	var play := UI.button("Main", "gold", _start)
	play.custom_minimum_size = Vector2(240, 56)
	play.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	col.add_child(play)
	var hint := Label.new()
	hint.text = "Sentuh skrin untuk bergerak dan pusing kamera" if Game.is_touch else "WASD / anak panah untuk berjalan · Shift lari · E berinteraksi · seret untuk pusing kamera"
	hint.theme_type_variation = "LabelSmallLight"
	hint.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(hint)


func _start() -> void:
	Game.started = true
	Clock.running = true
	var tw := create_tween()
	tw.tween_property(_title, "modulate:a", 0.0, 0.5)
	tw.tween_callback(_title.queue_free)
	_title.mouse_filter = Control.MOUSE_FILTER_IGNORE
	Bus.emit_event("game_start")
