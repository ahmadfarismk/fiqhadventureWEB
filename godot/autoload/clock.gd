extends Node
## Game clock, port of web/src/core/clock.js. 1 game minute = 1.5 real s by day, night (21:30 -> 05:30) runs 3x faster.
## Events: clock_minute {hour}, clock_day {day}, waktu_azan {waktu}, waktu_tamat {waktu}

const WAKTU: Array = [
	{"id": "subuh", "label": "Subuh", "rakaat": 2, "clock": 6.0, "window": 105.0},
	{"id": "zohor", "label": "Zohor", "rakaat": 4, "clock": 13.0, "window": 150.0},
	{"id": "asar", "label": "Asar", "rakaat": 4, "clock": 16.0, "window": 150.0},
	{"id": "maghrib", "label": "Maghrib", "rakaat": 3, "clock": 18.4, "window": 112.0},
	{"id": "isyak", "label": "Isyak", "rakaat": 4, "clock": 20.5, "window": 150.0},
]
const HARI := ["Isnin", "Selasa", "Rabu", "Khamis", "Jumaat", "Sabtu", "Ahad"]
const SPM := 1.5          # real seconds per game minute
const NIGHT_FROM := 21.5
const NIGHT_TO := 5.5
const NIGHT_X := 3.0

var hour := 5.75          # start just before Subuh
var day := 1
var running := false      # set true by main on game_start
var speed := 1.0
var _pauses: Dictionary = {}
var _last_min := 0
var _fired: Dictionary = {}     # "<day>:<id>:azan|tamat" -> true
var _azan_at: Dictionary = {}   # waktu id -> real seconds since azan (absent when closed)

var hari: String:
	get: return HARI[(day - 1) % 7]
var paused: bool:
	get: return not _pauses.is_empty()
var is_night: bool:
	get: return hour >= 19.6 or hour < 6.3


func _ready() -> void:
	var s: Dictionary = State.get_v("clock")
	if s.has("hour"):
		hour = float(s["hour"])
		day = int(s["day"])
		for k in s.get("fired", []):
			_fired[k] = true
	_last_min = floori(hour * 60.0)
	# solo play: time stands still while a panel, dialogue or the phone is open, so reading never costs a prayer
	# (playtest Dec 10). A shared room keeps the host's time.
	Bus.on("ui_modal", func(d: Dictionary):
		if d.get("open", false) and Game.net == null:
			pause("modal")
		else:
			resume("modal"))


func label() -> String:
	var h := floori(hour)
	var m := floori((hour - h) * 60.0)
	return "%02d:%02d" % [h, m]


func pause(reason: String) -> void:
	_pauses[reason] = true


func resume(reason: String) -> void:
	_pauses.erase(reason)


func paused_for(reason: String) -> bool:
	return _pauses.has(reason)


## Debug / story helper: jump to an hour (and optionally day).
func set_hour(h: float, d: int = -1) -> void:
	hour = h
	if d > 0:
		day = d
	_last_min = floori(h * 60.0)


## Current open prayer window: {waktu: Dictionary, remaining: float}, or {} when none.
func open_window() -> Dictionary:
	for w: Dictionary in WAKTU:
		if _azan_at.has(w["id"]):
			return {"waktu": w, "remaining": maxf(0.0, w["window"] - _azan_at[w["id"]])}
	return {}


## The next waktu after now (wraps to Subuh).
func next_waktu() -> Dictionary:
	for w: Dictionary in WAKTU:
		if w["clock"] > hour:
			return w
	return WAKTU[0]


func _process(dt: float) -> void:
	if not running or not _pauses.is_empty():
		return  # a paused clock (lesson, cutscene, panel) also stops the prayer window, so time spent learning never costs a prayer
	for id: String in _azan_at.keys():
		_azan_at[id] += dt
		var w := _find(id)
		if _azan_at[id] >= w["window"]:
			_azan_at.erase(id)
			_fire("%d:%s:tamat" % [day, id], func(): Bus.emit_event("waktu_tamat", {"waktu": w}))
	var night := hour >= NIGHT_FROM or hour < NIGHT_TO
	hour += (dt / SPM / 60.0) * (NIGHT_X if night else 1.0) * speed
	if hour >= 24.0:
		hour -= 24.0
		day += 1
		_fired.clear()
		Bus.emit_event("clock_day", {"day": day})
	var m := floori(hour * 60.0)
	if m != _last_min:
		_last_min = m
		Bus.emit_event("clock_minute", {"hour": hour})
		for w: Dictionary in WAKTU:
			if hour >= w["clock"] and hour < w["clock"] + 1.5:
				_fire("%d:%s:azan" % [day, w["id"]], func():
					_azan_at[w["id"]] = 0.0
					Bus.emit_event("waktu_azan", {"waktu": w}))
		State.data["clock"] = {"hour": hour, "day": day, "fired": _fired.keys()}
		State.save_soon()


func _find(id: String) -> Dictionary:
	for w: Dictionary in WAKTU:
		if w["id"] == id:
			return w
	return {}


func _fire(key: String, fn: Callable) -> void:
	if not _fired.has(key):
		_fired[key] = true
		fn.call()
