extends PanelContainer
## A card the child can drag (mouse or touch) onto a drop_bin.gd target. `payload` is what the bin receives.
## Used by the kelas "sort" check. Text only (verbatim from the lesson data).

var payload: Variant = null
var text := ""


func _ready() -> void:
	mouse_default_cursor_shape = Control.CURSOR_DRAG
	var l := Label.new()
	l.text = text
	l.theme_type_variation = "LabelTitle"
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(l)


func _get_drag_data(_at: Vector2) -> Variant:
	var pv := PanelContainer.new()
	pv.theme_type_variation = "Chip"
	var l := Label.new()
	l.text = text
	l.theme_type_variation = "LabelOnDark"
	pv.add_child(l)
	set_drag_preview(pv)
	return {"card": payload}
