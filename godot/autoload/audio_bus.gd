extends Node
## Soft synthesized SFX + voice lines (res://assets/voice/index.json: id -> mp3) + background music by scene, place and time.
## Red line 6: there is NO error/buzzer sound. 'salah' is a soft neutral tick.

const RATE := 22050
const VOICE_DIR := "res://assets/voice/"
## name -> [[frequency Hz, seconds], ...]
const TONES := {
	"klik": [[660.0, 0.05]],
	"pilih": [[880.0, 0.025]],  # menu highlight moves (core/menu_list.gd)
	"betul": [[523.0, 0.09], [784.0, 0.14]],
	"salah": [[392.0, 0.12]],
	"syiling": [[988.0, 0.06], [1319.0, 0.12]],
	"buka": [[440.0, 0.06], [660.0, 0.08]],
	"kad": [[523.0, 0.08], [659.0, 0.08], [784.0, 0.16]],
	"air": [[300.0, 0.05], [260.0, 0.05], [320.0, 0.05]],
	"azan_chime": [[392.0, 0.4], [523.0, 0.4], [659.0, 0.6]],
}

## Background music (D-04, plan: docs-web/bgm-plan.md). res://assets/audio/music/<name>.ogg; a missing file is silence.
const MUSIC_DIR := "res://assets/audio/music/"
const MUSIC_DB := -8.0          # the files are loudness-matched (bgm-plan.md); this sits music ~6 LU under the voices
const FADE_OUT := 1.2           # the old track leaves a little faster than the new one arrives: smoother than a symmetric fade
const FADE_IN := 2.0
const MUTE_DB := -40.0          # fades start / end here: below it a dB fade is inaudible, so time spent there is wasted
const DUCK_DB := -8.0           # music under a voice line
const REST_TRACKS := ["siang", "malam"]  # play once, rest, play again (a day phase lasts ~10 real minutes)
const REST_SECONDS := 30.0
## Clock pause reason -> track while that activity runs ("" = silence). First match wins.
const ACTIVITY := [["solat", ""], ["wuduk", ""], ["cerita_prolog", "malam"], ["kuiz", "kuiz"], ["kelas", "kelas"]]
const QUIET_PLACES := ["masjid", "surau", "wuduk"]
const PLACE_TRACK := {"kedai": "kedai", "kedaiRuncit": "kedai"}

signal voice_done

var current_music := ""
var _mp: Array[AudioStreamPlayer] = []  # two players, crossfaded
var _mi := 0                            # index of the one playing current_music
var _mtw: Tween
var _duck_tw: Tween
var _bus := 0
var _holds: Dictionary = {}             # reason -> track, set by features through hold() / release()
var _pick_t := 0.0
var _want := ""                         # last pick: a place / time change must hold for two polls
var _pos: Dictionary = {}               # roam track -> where it was, so leaving a shop resumes it instead of restarting
var _shell_go := false                  # web: the loading screen's button was pressed
var _menu_at := 0.0                     # web: where the loading screen's copy of `menu` was, so the game carries it on
var _sfx: Dictionary = {}          # name -> AudioStreamWAV
var _pool: Array[AudioStreamPlayer] = []
var _next := 0
var _voice_index: Dictionary = {}
var _voice_player: AudioStreamPlayer
var _voice_token := 0
var _voice_active := false


func _ready() -> void:
	for n: String in TONES:
		_sfx[n] = _make_tone(TONES[n])
	for i in 6:
		var p := AudioStreamPlayer.new()
		p.volume_db = -10.0
		add_child(p)
		_pool.append(p)
	_voice_player = AudioStreamPlayer.new()
	add_child(_voice_player)
	_bus = AudioServer.bus_count
	AudioServer.add_bus()
	AudioServer.set_bus_name(_bus, "Music")
	for i in 2:
		var m := AudioStreamPlayer.new()
		m.bus = "Music"
		m.volume_db = MUTE_DB
		m.finished.connect(_on_music_end.bind(i))
		add_child(m)
		_mp.append(m)
	Bus.on("tetapan_muzik", func(_d: Dictionary): _apply_now())
	var path := VOICE_DIR + "index.json"
	if FileAccess.file_exists(path):
		var j: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
		if j is Dictionary:
			_voice_index = j


func sfx(name: String) -> void:
	if not _sfx.has(name) or not State.get_v("settings").get("muzik", true):  # Tetapan "Muzik & bunyi" off = no sound effects
		return
	var p := _pool[_next]
	_next = (_next + 1) % _pool.size()
	p.stream = _sfx[name]
	p.play()


func has_voice(id: String) -> bool:
	return _voice_index.has(id)


## Speak a voice line; returns when done (or after a reading-time estimate if there is no file / voice is off).
func voice(id: String, text: String = "") -> void:
	stop_voice()
	_voice_token += 1
	var my := _voice_token
	_voice_active = true
	var stream: AudioStream = null
	if State.get_v("settings").get("suara", true) and _voice_index.has(id):
		stream = load(VOICE_DIR + str(_voice_index[id])) as AudioStream
	if stream:
		_voice_player.stream = stream
		_voice_player.play()
		_voice_player.finished.connect(_end_voice.bind(my), CONNECT_ONE_SHOT)
		_duck(true)
	else:
		get_tree().create_timer(minf(6.0, 0.9 + text.length() * 0.045)).timeout.connect(_end_voice.bind(my))
	await voice_done


func stop_voice() -> void:
	_voice_player.stop()
	for c in _voice_player.finished.get_connections():  # an interrupted line leaves its one-shot connected
		_voice_player.finished.disconnect(c.callable)
	if _voice_active:
		_voice_token += 1
		_voice_active = false
		_duck(false)
		voice_done.emit()


## Crossfade to a track ("" = silence). The picker calls this twice a second; features use hold() instead.
func music(name: String) -> void:
	if name == current_music:
		return
	var old := _mp[_mi]
	if REST_TRACKS.has(current_music):
		_pos[current_music] = old.get_playback_position() if old.playing else 0.0
	current_music = name
	var path := MUSIC_DIR + name + ".ogg"
	var stream: AudioStream = null
	if name != "" and ResourceLoader.exists(path) and DisplayServer.get_name() != "headless":  # headless (tests): no speakers, and a forced quit mid-song reports the stream as leaked
		stream = load(path) as AudioStream
	if _mtw:
		_mtw.kill()
	_mi = 1 - _mi
	var nw := _mp[_mi]
	nw.stop()  # a switch inside the fade left it fading out with its stop() callback killed
	_mtw = null
	if not old.playing and stream == null:
		return  # silence to silence: nothing to fade (an empty Tween is an error)
	_mtw = create_tween().set_parallel()
	if old.playing:
		_mtw.tween_property(old, "volume_db", MUTE_DB, FADE_OUT)
		_mtw.tween_callback(old.stop).set_delay(FADE_OUT)
	if stream:
		stream.set("loop", not REST_TRACKS.has(name))
		var at: float = _pos.get(name, 0.0)
		if name == "menu" and _menu_at > 0.0:
			at = fmod(_menu_at, stream.get_length())
			_menu_at = 0.0
		nw.stream = stream
		nw.volume_db = MUTE_DB
		nw.play(at)
		_mtw.tween_property(nw, "volume_db", MUSIC_DB, FADE_IN)


## While an activity runs, play `track` ("" = silence) over place and time. Keyed by reason; the newest hold wins.
func hold(reason: String, track: String) -> void:
	_holds.erase(reason)  # re-insert so it becomes the newest
	_holds[reason] = track
	_apply_now()


func release(reason: String) -> void:
	if _holds.erase(reason):
		_apply_now()


## Activities, the azan and the Muzik toggle switch at once; only place / time changes wait for a second poll.
func _apply_now() -> void:
	_want = _pick()
	music(_want)


## Which track should play now (see docs-web/bgm-plan.md, "Which track wins").
func _pick() -> String:
	if not State.get_v("settings").get("muzik", true):
		return ""
	if not Game.started:
		_holds.clear()  # "Padam simpanan" reloads the scene mid-activity; its release() never runs
		return "menu" if _shell_ready() else ""
	if _holds.values().has(""):
		return ""
	for a: Array in ACTIVITY:
		if Clock.paused_for(a[0]):
			return a[1]
	if not _holds.is_empty():
		return _holds.values().back()
	var place := _place()
	if QUIET_PLACES.has(place):
		return ""
	if PLACE_TRACK.has(place):
		return PLACE_TRACK[place]
	if place == "balai":
		var c: Variant = State.get_v("cerita")
		if c is Dictionary and int(c.get("bab", 0)) == 7 and not (c.get("selesai", {}) as Dictionary).has("7"):
			return "hari_ilmu"
	return "malam" if Clock.is_night else "siang"


## Key of the building the player stands in (world.gd buildings: masjid, wuduk, surau, sekolah, kedai, balai, rumah_N ...), or "".
func _place() -> String:
	if Game.player == null or Game.world == null:
		return ""
	var p := Vector2(Game.player.global_position.x, Game.player.global_position.z)
	for b: Dictionary in Game.world.buildings:
		if (b["rect"] as Rect2).has_point(p):
			return str(b["key"])
	return ""


## Web: no music behind the loading screen (web_shell.html). Once its button is pressed, carry on its copy of `menu`
## from the same spot while the page fades its own out, so the song never restarts.
func _shell_ready() -> bool:
	if _shell_go or not OS.has_feature("web"):
		return true
	if not JavaScriptBridge.eval("!!window.fqGo", true):
		return false
	_shell_go = true
	_menu_at = float(JavaScriptBridge.eval("window.fqLoadMusic ? fqLoadMusic.pos() : -1", true))
	return true


func _process(dt: float) -> void:
	_pick_t -= dt
	if _pick_t > 0.0:
		return
	_pick_t = 0.5
	var want := _pick()
	if want == _want or not Game.started:  # twice in a row: walking past a doorway doesn't flip the track
		music(want)
	_want = want


func _exit_tree() -> void:  # a stream still playing at quit is reported as leaked
	for p: AudioStreamPlayer in _mp + [_voice_player]:
		p.stop()
		p.stream = null


func _on_music_end(i: int) -> void:
	var track := current_music
	if i != _mi or not REST_TRACKS.has(track):
		return
	await get_tree().create_timer(REST_SECONDS).timeout
	if track == current_music and i == _mi and not _mp[i].playing:
		_mp[i].play()


func _duck(on: bool) -> void:
	if _duck_tw:
		_duck_tw.kill()
	_duck_tw = create_tween()
	# dips quickly under a voice, comes back slowly so the music doesn't jump in between lines
	_duck_tw.tween_method(func(v: float): AudioServer.set_bus_volume_db(_bus, v), AudioServer.get_bus_volume_db(_bus), DUCK_DB if on else 0.0, 0.3 if on else 0.8)


func _end_voice(token: int) -> void:
	if token == _voice_token and _voice_active:
		_voice_active = false
		_duck(false)
		voice_done.emit()


func _make_tone(seq: Array) -> AudioStreamWAV:
	var total := 0
	for n: Array in seq:
		total += int(n[1] * RATE)
	var pcm := PackedByteArray()
	pcm.resize(total * 2)
	var idx := 0
	for n: Array in seq:
		var f: float = n[0]
		var d: float = n[1]
		for i in int(d * RATE):
			var t := float(i) / RATE
			var env := exp(-5.0 * t / d) * minf(1.0, t * 300.0)
			pcm.encode_s16(idx * 2, int(sin(TAU * f * t) * env * 0.5 * 32767.0))
			idx += 1
	var w := AudioStreamWAV.new()
	w.format = AudioStreamWAV.FORMAT_16_BITS
	w.mix_rate = RATE
	w.stereo = false
	w.data = pcm
	return w
