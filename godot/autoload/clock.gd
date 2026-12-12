extends Node
## Game clock, port of web/src/core/clock.js. 1 game minute = 1.5 real s by day, night (21:30 -> 05:30) runs 3x faster.
## Events: clock_minute {hour}, clock_day {day}, waktu_azan {waktu}, waktu_tamat {waktu}
## In a shared room (room_start .. room_stop) the time is worked out from when the room opened, so it is the same for
## everyone and nobody's lesson, pause or hidden tab can stop it. The child's own clock waits in the save meanwhile.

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
var _room: Dictionary = {}      # {hour, day, t0}: the room's start and the moment it opened on this device's timer; {} = own clock

var hari: String:
	get: return HARI[(day - 1) % 7]
var paused: bool:
	get: return not _pauses.is_empty()
var is_night: bool:
	get: return hour >= 19.6 or hour < 6.3


func _ready() -> void:
	_load_own()
	# solo play: time stands still while a panel, dialogue or the phone is open, so reading never costs a prayer
	# (playtest Dec 10). A shared room has its own time.
	Bus.on("ui_modal", func(d: Dictionary):
		if d.get("open", false) and Game.net == null:
			pause("modal")
		else:
			resume("modal"))


func _load_own() -> void:
	var s: Dictionary = State.get_v("clock")
	_fired.clear()
	_azan_at.clear()
	if s.has("hour"):
		hour = float(s["hour"])
		day = int(s["day"])
		for k in s.get("fired", []):
			_fired[k] = true
		for k: String in s.get("azan", {}):  # reloading the page during a prayer time must not close it
			_azan_at[k] = float(s["azan"][k])
	_last_min = floori(hour * 60.0)


func _save_own() -> void:
	State.data["clock"] = {"hour": hour, "day": day, "fired": _fired.keys(), "azan": _azan_at.duplicate()}
	State.save_soon()


# ---------------------------------------------------------------- shared room

## start = {hour, day, ago}: when the room opened and how many ms ago (from the server). Called again on every sync.
func room_start(start: Dictionary) -> void:
	var t0 := Time.get_ticks_msec() / 1000.0 - float(start.get("ago", 0)) / 1000.0
	var room := {"hour": float(start.get("hour", 10.0)), "day": int(start.get("day", 1)), "t0": t0}
	if not _room.is_empty():
		# this device's timer slept (locked phone), or the server restarted and the room opened again at a later hour
		if absf(t0 - float(_room["t0"])) > 0.5 or room["hour"] != _room["hour"] or room["day"] != _room["day"]:
			_room = room
		return
	_save_own()
	_room = room
	_fired.clear()
	_azan_at.clear()
	var now := _room_now()
	hour = now[0]
	day = now[1]
	_last_min = floori(hour * 60.0)
	Bus.emit_event("clock_minute", {"hour": hour})


func room_stop() -> void:
	if _room.is_empty():
		return
	_room = {}
	_load_own()
	Bus.emit_event("clock_minute", {"hour": hour})


func _room_now() -> Array:
	return advance(_room["hour"], _room["day"], Time.get_ticks_msec() / 1000.0 - float(_room["t0"]))


## The hour and day `sec` real seconds after hour h of day d. Returns [hour, day].
static func advance(h: float, d: int, sec: float) -> Array:
	while sec > 0.0:
		var night := h >= NIGHT_FROM or h < NIGHT_TO
		var until := 24.0 if h >= NIGHT_FROM else (NIGHT_TO if night else NIGHT_FROM)
		var per_hour := SPM * 60.0 / (NIGHT_X if night else 1.0)
		if (until - h) * per_hour > sec:
			return [h + sec / per_hour, d]
		sec -= (until - h) * per_hour
		h = until
		if h >= 24.0:
			h = 0.0
			d += 1
	return [h, d]


## Real seconds from azan (hour a) to hour h of the same day.
static func _since(a: float, h: float) -> float:
	return (minf(h, NIGHT_FROM) - a) * SPM * 60.0 + maxf(0.0, h - NIGHT_FROM) * SPM * 60.0 / NIGHT_X


func _room_tick() -> void:
	var now := _room_now()
	hour = now[0]
	if now[1] != day:
		day = now[1]
		_fired.clear()
		_azan_at.clear()
		Bus.emit_event("clock_day", {"day": day})
	for w: Dictionary in WAKTU:
		var wid: String = w["id"]
		var since := _since(w["clock"], hour) if hour >= w["clock"] else -1.0
		if since >= 0.0 and since < w["window"]:
			_azan_at[wid] = since
			_fire("%d:%s:azan" % [day, wid], func(): Bus.emit_event("waktu_azan", {"waktu": w}))
		elif _azan_at.has(wid):  # a waktu that passed entirely while the tab was hidden was never open here: not a miss
			_azan_at.erase(wid)
			_fire("%d:%s:tamat" % [day, wid], func(): Bus.emit_event("waktu_tamat", {"waktu": w}))
	var m := floori(hour * 60.0)
	if m != _last_min:
		_last_min = m
		Bus.emit_event("clock_minute", {"hour": hour})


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
	if not _room.is_empty():
		return  # nobody moves the time for the whole room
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
	if running and not _room.is_empty():
		_room_tick()
		return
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
		_save_own()


func _find(id: String) -> Dictionary:
	for w: Dictionary in WAKTU:
		if w["id"] == id:
			return w
	return {}


func _fire(key: String, fn: Callable) -> void:
	if not _fired.has(key):
		_fired[key] = true
		fn.call()
