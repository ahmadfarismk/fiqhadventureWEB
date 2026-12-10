extends Node3D
## Water + sparkle particles for the wuduk simulation. CPUParticles3D on purpose (safer on web / gl_compatibility).
## Budget: stream 40 + splash 24 + floor 14 + drip 16 + sparkle 24 = 118 particles (spec limit 120).
## One stream only (Danial, Dec 10): water falls straight down from the spout to where it lands; the body part being
## washed gets splash + drips. (It used to also draw a slanted tube from the spout to the hand: two streams at once.)
## Usage: stream_on(spout_pos) / splash_on(callable returning world pos) / all_off() / sparkle(pos).

var _stream: CPUParticles3D
var _splash: CPUParticles3D
var _drip: CPUParticles3D
var _spark: CPUParticles3D
var _floor: CPUParticles3D
var _fall := 0.9                        # metres from the spout to where the stream lands
var _follow: Callable = Callable()
var _follow_drip: Callable = Callable()
## Visible falling-water ribbon under the spout (G-009: particles alone were too small to read).
var _ribbon: MeshInstance3D
var _spout := Vector3.ZERO


func _ready() -> void:
	name = "WudukFx"
	_stream = _make(40, 0.4, Vector3(0, -1, 0), 2.0, 0.4, 0.6, Color(0.55, 0.84, 1.0, 0.9), 0.03)
	_splash = _make(24, 0.45, Vector3(0, 1, 0), 55.0, 0.7, 1.4, Color(0.7, 0.9, 1.0, 0.95), 0.028)
	_floor = _make(14, 0.35, Vector3(0, 1, 0), 70.0, 0.6, 1.1, Color(0.7, 0.9, 1.0, 0.9), 0.025)
	_drip = _make(16, 0.8, Vector3(0, -1, 0), 10.0, 0.1, 0.4, Color(0.45, 0.78, 1.0, 0.85), 0.035)
	_spark = _make(24, 1.1, Vector3(0, 1, 0), 180.0, 0.6, 1.6, Color(1.0, 0.85, 0.35, 1.0), 0.04)
	var cm := CylinderMesh.new()
	cm.top_radius = 0.022
	cm.bottom_radius = 0.03
	cm.height = 1.0
	cm.radial_segments = 8
	cm.rings = 1
	var rm := StandardMaterial3D.new()
	rm.albedo_color = Color(0.45, 0.78, 1.0, 0.6)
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
	_fall = 0.9
	if is_inside_tree():   # land on the basin / floor under the tap
		var q := PhysicsRayQueryParameters3D.create(spout + Vector3(0, -0.05, 0), spout + Vector3(0, -3.0, 0))
		if Game.player:
			q.exclude = [Game.player.get_rid()]
		var hit := get_world_3d().direct_space_state.intersect_ray(q)
		if not hit.is_empty():
			_fall = maxf(0.15, spout.y - (hit["position"] as Vector3).y)
	_stream.lifetime = maxf(0.12, sqrt(2.0 * _fall / 9.0) * 0.9)   # droplets end where the water lands
	_floor.global_position = spout + Vector3(0, -_fall + 0.02, 0)
	_stream.emitting = true
	_floor.emitting = true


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
	_floor.emitting = false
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
	_ribbon.visible = _stream.emitting
	if _ribbon.visible:   # straight down from the spout, never sideways to the hand
		_ribbon.global_transform = Transform3D(Basis.IDENTITY.scaled(Vector3(1, _fall, 1)), _spout + Vector3(0, -_fall * 0.5, 0))
