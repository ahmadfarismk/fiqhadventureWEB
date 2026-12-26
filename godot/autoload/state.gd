extends Node
## Persistent save (user://save.json). Same fields as web/src/core/state.js.
## Rule (red line 3): wang (Syiling) only comes from work. Prayer gives mata/streak, never wang.
## NOTE: JSON keys are strings, so per-day maps use str(day): State.get_v("solat")[str(Clock.day)]

const SAVE_PATH := "user://save.json"

var data: Dictionary = {}
var _timer: Timer


static func fresh() -> Dictionary:
	return {
		"v": 1, "mode": "open",
		"wang": 0, "mata": 0, "streak": 0, "ilmu": 0,
		"wuduk": false,
		"solat": {},   # { "<day>": { "subuh": "awal" | "lewat" | "tertinggal" } }
		"kad": {}, "kelas": {}, "kuiz": {}, "kerja": {},
		"owned": {}, "worn": {}, "daily": {},
		"rumah": null, "perabot": {},
		"watak": {"jantina": "lelaki"},
		"firstDone": {}, "story": {"beat": 0},
		"settings": {"suara": true, "muzik": true},
		"clock": {},
	}


func _ready() -> void:
	data = fresh()
	_load()
	_timer = Timer.new()
	_timer.one_shot = true
	_timer.wait_time = 0.3
	_timer.timeout.connect(write_now)
	add_child(_timer)


func _load() -> void:
	if not FileAccess.file_exists(SAVE_PATH):
		return
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(SAVE_PATH))
	if parsed is Dictionary:
		for k in parsed:
			data[k] = parsed[k]
	_take_back()  # the page was closed while in a room
	for k in ["wang", "mata", "streak"]:
		data[k] = int(data[k])  # JSON returns floats


# ---------------------------------------------------------------- shared room
## A room has its own days, so the child's own prayer record, streak and wuduk are put aside on joining and come back
## on leaving, untouched. Everything else (Syiling, mata, kad, lessons) is earned as usual.
const ROOM_OWN := ["solat", "sunat", "streak", "solatBest", "wuduk", "wudukSebab"]


func room_enter() -> void:
	if data.has("bilik"):
		return
	var own := {}
	for k: String in ROOM_OWN:
		own[k] = data.get(k)
	data["bilik"] = own
	data["solat"] = {}
	data["sunat"] = {}
	data["streak"] = 0
	write_now()
	_announce("solat")


func room_exit() -> void:
	if not data.has("bilik"):
		return
	_take_back()
	write_now()
	for k: String in ROOM_OWN:
		_announce(k)


func _take_back() -> void:
	var own: Variant = data.get("bilik")
	data.erase("bilik")
	if own is Dictionary:
		for k: String in own:
			if own[k] == null:
				data.erase(k)
			else:
				data[k] = own[k]


func get_v(key: String) -> Variant:
	return data.get(key)


func set_v(key: String, value: Variant) -> void:
	data[key] = value
	_announce(key)


## Mutate a nested Dictionary/Array in place with fn(value), then announce. For plain values fn returns the new value.
func update(key: String, fn: Callable) -> void:
	var v: Variant = data.get(key)
	var r: Variant = fn.call(v)
	if not (v is Dictionary or v is Array) and r != null:
		data[key] = r
	_announce(key)


func add_wang(n: int, sebab: String = "") -> void:
	set_v("wang", maxi(0, int(data["wang"]) + n))
	Bus.emit_event("wang_delta", {"n": n, "sebab": sebab})


## Ilmu rank: counts only mata from learning (kelas, kuiz, latihan, story), never from solat (red line 3).
const RANKS := [[0, "Murid Baru"], [40, "Pelajar Rajin"], [120, "Bintang Kelas"], [250, "Pelajar Cemerlang"], [450, "Pakar Ilmu"]]
const ILMU_FROM := ["kelas", "kuiz", "latihan", "cerita"]


func rank(ilmu: int = -1) -> Dictionary:
	var v := int(data.get("ilmu", 0)) if ilmu < 0 else ilmu
	var out := {"i": 0, "name": RANKS[0][1], "next": RANKS[1][0]}
	for i in RANKS.size():
		if v >= int(RANKS[i][0]):
			out = {"i": i, "name": RANKS[i][1], "next": int(RANKS[i + 1][0]) if i + 1 < RANKS.size() else -1}
	return out


func add_mata(n: int, sebab: String = "") -> void:
	if sebab.get_slice(" ", 0) in ILMU_FROM and n > 0:
		var before := rank()
		data["ilmu"] = int(data.get("ilmu", 0)) + n
		var after := rank()
		if after["i"] > before["i"]:
			Bus.emit_event("ilmu_naik", after)
	set_v("mata", int(data["mata"]) + n)
	Bus.emit_event("mata_delta", {"n": n, "sebab": sebab})


## True if the given waktu id was already prayed on `day` (any status).
func solat_done(day: int, waktu: String) -> bool:
	var s: Dictionary = data["solat"].get(str(day), {})
	return s.has(waktu)


func save_soon() -> void:
	if _timer:
		_timer.start()


func write_now() -> void:
	var f := FileAccess.open(SAVE_PATH, FileAccess.WRITE)
	if f:
		f.store_string(JSON.stringify(data))


func reset() -> void:
	data = fresh()
	write_now()
	get_tree().reload_current_scene()


func _announce(key: String) -> void:
	save_soon()
	Bus.emit_event("state_" + key, {"key": key, "value": data.get(key)})
	Bus.emit_event("state_change", {"key": key, "value": data.get(key)})


func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_CLOSE_REQUEST or what == NOTIFICATION_APPLICATION_FOCUS_OUT or what == NOTIFICATION_APPLICATION_PAUSED:
		write_now()
