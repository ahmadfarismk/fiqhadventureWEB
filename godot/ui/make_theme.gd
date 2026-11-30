extends SceneTree
## Tool script: regenerates res://ui/theme.tres from theme_builder.gd.
## Run: Godot_console.exe --headless --path godot --script res://ui/make_theme.gd


func _init() -> void:
	var t: Theme = preload("res://ui/theme_builder.gd").build()
	print("theme.tres saved: ", ResourceSaver.save(t, "res://ui/theme.tres"))
	quit()
