extends Node
## Soft synthesized SFX + voice lines (res://assets/voice/index.json: id -> mp3).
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

signal voice_done

var current_music := ""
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
		voice_done.emit()


## Music placeholder: no music assets yet. Stores the requested track name.
func music(name: String) -> void:
	current_music = name


func _end_voice(token: int) -> void:
	if token == _voice_token and _voice_active:
		_voice_active = false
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
