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
	Bus.on("ilmu_naik", func(r: Dictionary):
		AudioBus.sfx("betul")
		UI.toast("Naik pangkat ilmu: %s!" % r["name"], "gold", 4.0))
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
	UI.chip_set(_mata, "%d mata · %s" % [State.get_v("mata"), State.rank()["name"]])


func _build_title() -> void:
	_title = PanelContainer.new()
	(_title as PanelContainer).theme_type_variation = "TitlePanel"  # gradient over the live kampung scene
	_title.set_anchors_preset(Control.PRESET_FULL_RECT)
	UI.root.add_child(_title)
	var center := CenterContainer.new()
	_title.add_child(center)
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 12)
	col.alignment = BoxContainer.ALIGNMENT_CENTER
	center.add_child(col)
	var small := UI.viewport_size().y < 520.0  # phone landscape: smaller fan + logo
	# A fan of the book's lesson covers (existing art) gives the title colour and says "this is about the book".
	var fan := HBoxContainer.new()
	fan.alignment = BoxContainer.ALIGNMENT_CENTER
	fan.add_theme_constant_override("separation", -18 if small else -26)
	col.add_child(fan)
	var keys := ["cover_hadas", "cover_aurat", "cover_fardhu", "cover_jumaat", "cover_puasa"]
	for i in keys.size():
		var t := UI.tex(keys[i])
		if t == null:
			continue
		var card := PanelContainer.new()
		card.theme_type_variation = "ArabBox"  # white rounded frame
		var w := 96.0 if small else 150.0
		card.custom_minimum_size = Vector2(w, w * 0.62)
		var tr := TextureRect.new()
		tr.texture = t
		tr.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		tr.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
		tr.clip_contents = true
		card.add_child(tr)
		var holder := Control.new()  # containers reset rotation on their direct children, so tilt inside a holder
		holder.custom_minimum_size = card.custom_minimum_size
		fan.add_child(holder)
		holder.add_child(card)
		card.size = card.custom_minimum_size
		card.pivot_offset = card.size / 2.0
		card.rotation_degrees = (i - 2) * 6.0
		card.position.y = absf(i - 2) * 8.0
	var h := Label.new()
	h.text = "Fiqh Adventure"
	h.theme_type_variation = "LabelLogo"
	h.add_theme_font_size_override("font_size", 44 if small else 64)  # title is the one deliberate exception to the type scale
	h.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(h)
	var sub_wrap := CenterContainer.new()
	col.add_child(sub_wrap)
	var sub_pill := PanelContainer.new()
	sub_pill.theme_type_variation = "ChipGold"
	sub_wrap.add_child(sub_pill)
	var sub := Label.new()
	sub.text = "Dunia UPKK"
	sub.theme_type_variation = "LabelNavy"
	sub.add_theme_font_size_override("font_size", 22)
	sub_pill.add_child(sub)
	var by := Label.new()
	by.text = "Berdasarkan buku UPKK Itu Mudah: Skor 9A - Ibadah"
	by.theme_type_variation = "LabelSmallLight"
	by.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(by)
	var play := UI.button("Main", "gold", _start)
	play.custom_minimum_size = Vector2(260, 64)
	play.add_theme_font_size_override("font_size", 22)
	play.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	col.add_child(play)
	var hint_wrap := CenterContainer.new()
	col.add_child(hint_wrap)
	var hint_pill := PanelContainer.new()
	hint_pill.theme_type_variation = "Chip"
	hint_wrap.add_child(hint_pill)
	var hint := Label.new()
	hint.text = "Sentuh skrin untuk bergerak dan pusing kamera" if Game.is_touch else "WASD / anak panah untuk berjalan · Shift lari · E berinteraksi · seret untuk pusing kamera"
	hint.theme_type_variation = "LabelSmallLight"
	hint_pill.add_child(hint)


func _start() -> void:
	Game.started = true
	Clock.running = true
	var tw := create_tween()
	tw.tween_property(_title, "modulate:a", 0.0, 0.5)
	tw.tween_callback(_title.queue_free)
	_title.mouse_filter = Control.MOUSE_FILTER_IGNORE
	Bus.emit_event("game_start")
