extends Node
## Content JSON loader: Data.get("ibadah_wuduk") -> Dictionary/Array parsed from res://data/ibadah_wuduk.json (cached).
## Works through the virtual _get(): Object.get() falls back to it for unknown properties (Data.ibadah_wuduk works too).
## (A real `func get()` override is NOT used: GDScript binds Data.get() statically to Object.get and returns null.)
## Data.table(name) is the explicit call, and also warns about missing files.

var _cache: Dictionary = {}


func _get(property: StringName) -> Variant:
	if _cache.has(property) or FileAccess.file_exists("res://data/%s.json" % property):
		return table(String(property))
	return null


func table(name: String) -> Variant:
	if _cache.has(name):
		return _cache[name]
	var path := "res://data/%s.json" % name
	var v: Variant = null
	if FileAccess.file_exists(path):
		v = JSON.parse_string(FileAccess.get_file_as_string(path))
	if v == null:
		push_warning("Data: missing or invalid %s" % path)
		v = {}
	_cache[name] = v
	return v
