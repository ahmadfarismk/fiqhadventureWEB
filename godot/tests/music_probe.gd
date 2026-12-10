extends Node
## Music playback probe (docs-web/bgm-plan.md). Headless runs skip decoding, so run it with a window and a silent driver:
##   Godot_console --path godot --audio-driver Dummy --resolution 320x180 -- --probe=res://tests/music_probe.gd
## Checks the title -> game crossfade, the doorway debounce, resume after a shop, the azan cut, the voice dip and the toggle.

var _fails := 0


func _ok(label: String, cond: bool) -> void:
	print(("MUSIC PASS  " if cond else "MUSIC FAIL  ") + label)
	if not cond:
		_fails += 1


func _ready() -> void:
	_run.call_deferred()


func _wait(s: float) -> void:
	await get_tree().create_timer(s).timeout


func _cur() -> AudioStreamPlayer:
	return AudioBus._mp[AudioBus._mi]


func _run() -> void:
	var keep: Dictionary = State.data.duplicate(true)  # put the real save back at the end
	State.update("settings", func(st: Dictionary):
		st["muzik"] = true
		st["suara"] = true)
	await _wait(3.5)
	_ok("title screen plays menu", AudioBus.current_music == "menu" and _cur().playing)
	_ok("menu faded in to MUSIC_DB (%.1f dB)" % _cur().volume_db, absf(_cur().volume_db - AudioBus.MUSIC_DB) < 0.5)

	var menu_p := _cur()
	Game.started = true
	Clock.running = true
	Clock.set_hour(10.0)
	Game.player.teleport(Map.v3(Map.POINTS["spawn"], 0.5), 0.0)
	await _wait(1.2)
	_ok("game start -> siang", AudioBus.current_music == "siang" and _cur().playing)
	_ok("siang plays once, then rests (no loop)", not _cur().stream.get("loop"))
	await _wait(AudioBus.FADE_OUT + 0.3)
	_ok("menu stopped after its fade-out", not menu_p.playing)
	await _wait(2.0)
	var p1 := _cur().get_playback_position()

	Game.player.teleport(Map.v3(Map.PLACES["kedai"]["c"], 0.5), 0.0)
	AudioBus._pick_t = 0.5  # line the polls up: one at +0.5 s, the next at +1.0 s
	await _wait(0.75)
	_ok("one poll inside a doorway doesn't switch yet", AudioBus.current_music == "siang")
	await _wait(0.5)
	_ok("inside the shop -> kedai, looping", AudioBus.current_music == "kedai" and _cur().stream.get("loop"))
	await _wait(2.0)
	Game.player.teleport(Map.v3(Map.POINTS["spawn"], 0.5), 0.0)
	await _wait(1.3)
	var p2 := _cur().get_playback_position()
	_ok("back outside resumes siang (%.1f s -> %.1f s), not from the start" % [p1, p2], AudioBus.current_music == "siang" and p2 > p1)

	AudioBus.hold("azan", "")
	_ok("azan: music cut at once", AudioBus.current_music == "")
	await _wait(AudioBus.FADE_OUT + 0.3)
	_ok("azan: both players silent", not AudioBus._mp[0].playing and not AudioBus._mp[1].playing)
	AudioBus.release("azan")
	_ok("after the azan -> siang again", AudioBus.current_music == "siang")

	var bus := AudioServer.get_bus_index("Music")
	AudioBus.voice("mak.intro1")
	await _wait(0.5)
	_ok("voice line dips the music (%.1f dB)" % AudioServer.get_bus_volume_db(bus), AudioServer.get_bus_volume_db(bus) < AudioBus.DUCK_DB + 0.5)
	AudioBus.stop_voice()
	await _wait(1.0)
	_ok("music back up after the line (%.1f dB)" % AudioServer.get_bus_volume_db(bus), AudioServer.get_bus_volume_db(bus) > -0.5)

	State.update("settings", func(st: Dictionary): st["muzik"] = false)
	Bus.emit_event("tetapan_muzik", {"value": false})
	_ok("Muzik off -> silence at once", AudioBus.current_music == "")

	State.data = keep
	State.write_now()
	print("MUSIC PROBE ", "OK" if _fails == 0 else "FAILED (%d)" % _fails)
	get_tree().quit(_fails)
