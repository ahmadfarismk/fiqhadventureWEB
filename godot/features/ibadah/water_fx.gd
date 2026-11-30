extends Node3D
## Water + sparkle particles for the wuduk simulation. CPUParticles3D on purpose (safer on web / gl_compatibility).
## Budget: stream 40 + splash 36 + drip 16 + sparkle 24 = 116 particles (spec limit 120).
## Usage: stream_on(spout_pos) / splash_on(callable returning world pos) / all_off() / sparkle(pos).

var _stream: CPUParticles3D
var _splash: CPUParticles3D
var _drip: CPUParticles3D
var _spark: CPUParticles3D
var _follow: Callable = Callable()
var _follow_drip: Callable = Callable()
## Visible water ribbon from the tap spout to the washing point (G-009: particles alone were too small to read).
var _ribbon: MeshInstance3D
var _spout := Vector3.ZERO


func _ready() -> void:
	name = "WudukFx"
	_stream = _make(40, 0.7, Vector3(0, -1, 0), 4.0, 0.3, 0.7, Color(0.45, 0.78, 1.0, 0.9), 0.05)
	_splash = _make(36, 0.5, Vector3(0, 1, 0), 55.0, 0.9, 1.8, Color(0.7, 0.9, 1.0, 0.95), 0.032)
	_drip = _make(16, 0.8, Vector3(0, -1, 0), 10.0, 0.1, 0.4, Color(0.45, 0.78, 1.0, 0.85), 0.035)
	_spark = _make(24, 1.1, Vector3(0, 1, 0), 180.0, 0.6, 1.6, Color(1.0, 0.85, 0.35, 1.0), 0.04)
	var cm := CylinderMesh.new()
	cm.top_radius = 0.035
	cm.bottom_radius = 0.045
	cm.height = 1.0
	cm.radial_segments = 8
	cm.rings = 1
	var rm := StandardMaterial3D.new()
	rm.albedo_color = Color(0.35, 0.72, 1.0, 0.75)
	rm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	rm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	cm.material = rm
	_ribbon = MeshInstance3D.new()
	_ribbon.mesh = cm
	_ribbon.top_level = true
	_ribbon.visible = false
	add_child(_ribbon)
	_spark.gravity = Vector3(0, -1.2, 0)
	_spark.one_shot = true
	_spark.explosiveness = 0.9


func _make(amount: int, life: float, dir: Vector3, spread: float, v_min: float, v_max: float, col: Color, radius: float) -> CPUParticles3D:
	var p := CPUParticles3D.new()
	p.amount = amount
	p.lifetime = life
	p.emitting = false
	p.local_coords = false
	p.direction = dir
	p.spread = spread
	p.initial_velocity_min = v_min
	p.initial_velocity_max = v_max
	p.gravity = Vector3(0, -9.0, 0)
	var m := SphereMesh.new()
	m.radius = radius
	m.height = radius * 2.0
	m.radial_segments = 6
	m.rings = 3
	var mat := StandardMaterial3D.new()
	mat.albedo_color = col
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.material = mat
	p.mesh = m
	add_child(p)
	return p


## Continuous stream falling from a tap spout (world position).
func stream_on(spout: Vector3) -> void:
	_stream.global_position = spout
	_spout = spout
	_stream.emitting = true


## Splash that follows a moving point (e.g. the avatar's hand). `getter` returns a world Vector3.
func splash_on(getter: Callable) -> void:
	_follow = getter
	_splash.emitting = true


## A few drips under the given point (hair / foot / arm).
func drip_on(getter: Callable) -> void:
	_follow_drip = getter
	_drip.emitting = true


func all_off() -> void:
	_stream.emitting = false
	_ribbon.visible = false
	_splash.emitting = false
	_drip.emitting = false
	_follow = Callable()
	_follow_drip = Callable()


func sparkle(pos: Vector3) -> void:
	_spark.global_position = pos
	_spark.restart()
	_spark.emitting = true


func _process(_dt: float) -> void:
	if _follow.is_valid():
		_splash.global_position = _follow.call()
	if _follow_drip.is_valid():
		_drip.global_position = _follow_drip.call()
	_ribbon.visible = _stream.emitting and _follow.is_valid()
	if _ribbon.visible:
		var b: Vector3 = _follow.call()
		var d := b - _spout
		var n := d.length()
		if n < 0.05:
			_ribbon.visible = false
			return
		var y := d / n
		var x := y.cross(Vector3.RIGHT if absf(y.x) < 0.9 else Vector3.FORWARD).normalized()
		_ribbon.global_transform = Transform3D(Basis(x, y, x.cross(y)).scaled_local(Vector3(1, n, 1)), _spout + d * 0.5)
