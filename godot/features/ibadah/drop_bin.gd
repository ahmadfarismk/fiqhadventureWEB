extends Button
## A bin a drag_card.gd can be dropped on. Tapping the bin also places the current card (touch / keyboard friendly).
signal dropped(payload: Variant)


func _can_drop_data(_at: Vector2, data: Variant) -> bool:
	return data is Dictionary and data.has("card")


func _drop_data(_at: Vector2, data: Variant) -> void:
	dropped.emit(data["card"])
