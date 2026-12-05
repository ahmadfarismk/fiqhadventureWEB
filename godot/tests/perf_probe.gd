extends Node
## Perf probe: boot time, frame-time spikes over the first seconds, render counts. Run windowed:
## Godot --path godot --resolution 1280x720 -- --probe=res://tests/perf_probe.gd [--secs=20]

var _t := 0.0
var _secs := 20.0
var _frames: Array[float] = []
var _spikes: Array[String] = []


func _ready() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--secs="):
			_secs = float(a.substr(7))
	print("PERF boot_ms=%d" % Time.get_ticks_msec())
	var lights := 0
	var shadow := 0
	for n in get_tree().root.find_children("*", "Light3D", true, false):
		lights += 1
		if (n as Light3D).shadow_enabled:
			shadow += 1
	print("PERF nodes=%d lights=%d shadow_lights=%d meshes=%d" % [get_tree().get_node_count(), lights, shadow,
		get_tree().root.find_children("*", "MeshInstance3D", true, false).size()])


var _acc := {"proc": 0.0, "phys": 0.0, "nav": 0.0, "n": 0}
func _process(dt: float) -> void:
	_t += dt
	if _t > 3.0:
		_acc["proc"] += Performance.get_monitor(Performance.TIME_PROCESS)
		_acc["phys"] += Performance.get_monitor(Performance.TIME_PHYSICS_PROCESS)
		_acc["n"] += 1
	_frames.append(dt)
	if dt > 0.05:
		_spikes.append("%.2fs:%dms" % [_t, int(dt * 1000)])
	if _t >= _secs:
		set_process(false)
		get_viewport().get_texture().get_image().save_png("res://../build/review/perf_end.png")
		var s := _frames.duplicate()
		s.sort()
		var avg := 0.0
		for f in s:
			avg += f
		avg /= s.size()
		print("PERF frames=%d avg_ms=%.1f p95_ms=%.1f max_ms=%.0f" % [s.size(), avg * 1000, s[int(s.size() * 0.95)] * 1000, s[-1] * 1000])
		print("PERF draw_calls=%d objects=%d prims=%d vram_MB=%.0f" % [
			Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME),
			Performance.get_monitor(Performance.RENDER_TOTAL_OBJECTS_IN_FRAME),
			Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME),
			Performance.get_monitor(Performance.RENDER_VIDEO_MEM_USED) / 1048576.0])
		var n := maxf(1.0, _acc["n"])
		print("PERF cpu_process_ms=%.2f cpu_physics_ms=%.2f physics_objects=%d nodes=%d" % [_acc["proc"] / n * 1000, _acc["phys"] / n * 1000,
			Performance.get_monitor(Performance.PHYSICS_3D_ACTIVE_OBJECTS), Performance.get_monitor(Performance.OBJECT_NODE_COUNT)])
		print("PERF spikes(>50ms)=%d %s" % [_spikes.size(), " ".join(_spikes.slice(0, 25))])
		get_tree().quit()
