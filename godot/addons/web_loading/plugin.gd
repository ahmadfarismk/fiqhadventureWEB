@tool
extends EditorPlugin
## assets/loading/ has a .gdignore, so Godot never packs it; this copies it beside index.html on every Web export.

class Copy extends EditorExportPlugin:
	func _get_name() -> String:
		return "WebLoading"

	func _export_begin(features: PackedStringArray, _is_debug: bool, path: String, _flags: int) -> void:
		if not features.has("web"):
			return
		var src := ProjectSettings.globalize_path("res://assets/loading")
		var dst := path.get_base_dir().path_join("loading")
		DirAccess.make_dir_recursive_absolute(dst)
		for f in DirAccess.get_files_at(src):
			if not f.begins_with("."):
				var err := DirAccess.copy_absolute(src.path_join(f), dst.path_join(f))
				if err != OK:
					push_error("web_loading: copy %s failed (%d)" % [f, err])

var _copy := Copy.new()

func _enter_tree() -> void:
	add_export_plugin(_copy)

func _exit_tree() -> void:
	remove_export_plugin(_copy)
