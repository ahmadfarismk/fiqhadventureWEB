class_name Player
extends CharacterBody3D
## Third-person kid: gravity, camera-relative movement, SpringArm camera, mouse/touch look, joystick.
## Red line 1: the player only ever walks / idles / sits. No prayer poses exist here.
##
## API: teleport(pos, yaw), face_towards(pos), freeze()/unfreeze(), set_seated(b), hold_anim(name)/release_anim(),
##      camera_focus(target, dist, pitch, yaw?) / camera_release(), avatar, frozen, camera.
## Avatar models face +Z; rotation.y = atan2(dir.x, dir.z).

const WALK := 4.2
const RUN := 7.0
const GRAVITY := 22.0
const ACCEL := 12.0
const JUMP_V := 6.5         # ~1 m hop for the 1.4 m child
const TouchControls := preload("res://core/touch_controls.gd")

var avatar: Node3D
var camera: Camera3D
var seated := false
var frozen: bool:
	get: return _freeze > 0

var _yaw := PI           # camera yaw (web convention: camera sits at +offset(sin yaw, ., cos yaw))
var _pitch := 0.35
var _dist := 6.5
var _freeze := 0
var _pivot: Node3D
var _arm: SpringArm3D
var _touch: TouchControls
var _mouse_drag := false
var _touches: Dictionary = {}   # look touches: index -> position
var _mouse_finger := -1         # the finger the engine turns into mouse clicks: only the first one down
var _taps: Dictionary = {}      # any other finger: index -> where it came down
var _focus: Variant = null      # Node3D or Vector3 while a cinematic shot is active
var _focus_dist := 5.0
var _focus_pitch := 0.3
var _anim := ""
var _anim_hold := ""
var _emote := ""
var _emote_left := 0.0


func _ready() -> void:
	collision_layer = 2
	collision_mask = 1
	var cs := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.3
	cap.height = 1.4
	cs.shape = cap
	cs.position.y = 0.7
	add_child(cs)

	avatar = Avatar.new_avatar(_look_from_state())
	add_child(avatar)

	_pivot = Node3D.new()
	_pivot.top_level = true
	add_child(_pivot)
	_arm = SpringArm3D.new()
	_arm.spring_length = _dist
	_arm.margin = 0.2
	_arm.collision_mask = 1
	_arm.shape = SphereShape3D.new()
	(_arm.shape as SphereShape3D).radius = 0.25
	_arm.add_excluded_object(get_rid())
	_pivot.add_child(_arm)
	camera = Camera3D.new()
	camera.fov = 60.0
	camera.near = 0.1
	camera.far = 300.0 if Game.low_end() else 800.0  # phones: fog hides the far edge, fewer triangles
	_arm.add_child(camera)
	camera.make_current()

	_touch = TouchControls.new()
	UI.root.add_child(_touch)
	UI.root.move_child(_touch, 0)  # behind every other widget
	_snap_camera()


func _look_from_state() -> Dictionary:
	var w: Dictionary = State.get_v("watak")
	if w.has("look"):
		return w["look"]
	return {"gender": "P" if w.get("jantina", "lelaki") == "perempuan" else "L", "age": "kanak"}


# ---------------------------------------------------------------- public API

func teleport(pos: Vector3, yaw: float = NAN) -> void:
	global_position = pos
	velocity = Vector3.ZERO
	if not is_nan(yaw):
		avatar.rotation.y = yaw
		_yaw = yaw + PI
	_snap_camera()


func face_towards(pos: Vector3) -> void:
	avatar.rotation.y = atan2(pos.x - global_position.x, pos.z - global_position.z)


func freeze() -> void:
	_freeze += 1


func unfreeze() -> void:
	_freeze = maxi(0, _freeze - 1)


func set_seated(b: bool) -> void:
	seated = b


## Force an avatar animation (talk, read, wuduk_*...) until release_anim(); movement input does not override it.
func hold_anim(anim: String) -> void:
	_anim_hold = anim


func release_anim() -> void:
	_anim_hold = ""


## Wave / clap for a moment while standing (multiplayer). Wins over hold_anim, and walking away ends it.
func emote(anim: String, seconds: float) -> void:
	_emote = anim
	_emote_left = seconds


## Cinematic shot: pivot on a Node3D / Vector3 with the given distance and pitch (yaw optional). camera_release() ends it.
func camera_focus(target: Variant, dist: float = 5.0, pitch: float = 0.3, yaw: float = NAN) -> void:
	_focus = target
	_focus_dist = dist
	_focus_pitch = pitch
	if not is_nan(yaw):
		_yaw = yaw


func camera_release() -> void:
	_focus = null


# ---------------------------------------------------------------- input

func _unhandled_input(e: InputEvent) -> void:
	if e is InputEventScreenTouch or e is InputEventScreenDrag:
		Game.is_touch = true
	if e is InputEventScreenTouch or e is InputEventScreenDrag:
		if _touch.handle(e):
			return
		_look_touch(e)
	elif e is InputEventMouseButton:
		if e.device == InputEvent.DEVICE_ID_EMULATION:
			return  # touch-emulated mouse; real touches are handled above
		if e.button_index == MOUSE_BUTTON_LEFT or e.button_index == MOUSE_BUTTON_RIGHT:
			_mouse_drag = e.pressed
		elif e.pressed and e.button_index == MOUSE_BUTTON_WHEEL_UP:
			_dist = clampf(_dist - 0.6, 3.0, 14.0)
		elif e.pressed and e.button_index == MOUSE_BUTTON_WHEEL_DOWN:
			_dist = clampf(_dist + 0.6, 3.0, 14.0)
	elif e is InputEventMouseMotion and _mouse_drag and e.device != InputEvent.DEVICE_ID_EMULATION:
		_orbit(e.relative)


func _input(e: InputEvent) -> void:
	# a drag that ends over a button must still stop
	if e is InputEventMouseButton and not e.pressed:
		_mouse_drag = false
	if e is InputEventScreenTouch:
		_second_finger(e)
	if e is InputEventScreenTouch and not e.pressed:
		_touches.erase(e.index)
		_touch.handle(e)  # a joystick finger lifted over a dialogue/button never reaches _unhandled_input: without this the kid walks on by himself


func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT:  # tab/app switched while a key was held: its key-up never comes
		for a in ["move_forward", "move_back", "move_left", "move_right", "run"]:
			Input.action_release(a)
		_touch.handle(_lift(_touch._id))
		_mouse_finger = -1
		_taps.clear()


## Buttons only hear the first finger, so Sembang or Telefon did nothing while a thumb held the joystick. A short tap of
## another finger is passed on as a click.
func _second_finger(e: InputEventScreenTouch) -> void:
	if e.pressed:
		if _mouse_finger == -1:
			_mouse_finger = e.index
		else:
			_taps[e.index] = e.position
	elif e.index == _mouse_finger:
		_mouse_finger = -1
	elif _taps.has(e.index):
		var moved := e.position.distance_to(_taps[e.index])
		_taps.erase(e.index)
		if moved > 24.0:  # turning the camera
			return
		for down: bool in [true, false]:
			var m := InputEventMouseButton.new()
			m.device = InputEvent.DEVICE_ID_EMULATION
			m.button_index = MOUSE_BUTTON_LEFT
			m.pressed = down
			m.position = e.position
			m.global_position = e.position
			get_viewport().push_input.call_deferred(m, true)


func _lift(index: int) -> InputEventScreenTouch:
	var e := InputEventScreenTouch.new()
	e.index = index
	return e


func _look_touch(e: InputEvent) -> void:
	if e is InputEventScreenTouch:
		if e.pressed:
			_touches[e.index] = e.position
		else:
			_touches.erase(e.index)
	elif e is InputEventScreenDrag and _touches.has(e.index):
		if _touches.size() >= 2:  # pinch zoom
			var other: Vector2 = Vector2.ZERO
			for k in _touches:
				if k != e.index:
					other = _touches[k]
			var before: float = _touches[e.index].distance_to(other)
			var after: float = e.position.distance_to(other)
			_dist = clampf(_dist - (after - before) * 0.02, 3.0, 14.0)
		else:
			# own delta per finger: the web's ScreenDrag.relative jumps when a second finger (the joystick) moves too
			var rel: Vector2 = e.position - _touches[e.index]
			var vp := get_viewport().get_visible_rect().size
			_yaw -= rel.x * 3.0 / vp.x   # a full-width swipe turns ~170 degrees, whatever the screen size
			_pitch = clampf(_pitch + rel.y * 1.5 / vp.y, 0.05, 1.2)
		_touches[e.index] = e.position


func _orbit(rel: Vector2) -> void:
	_yaw -= rel.x * 0.006
	_pitch = clampf(_pitch + rel.y * 0.004, 0.05, 1.2)


# ---------------------------------------------------------------- simulation

func _physics_process(dt: float) -> void:
	var inp := Vector2.ZERO
	var running := false
	var jump := false
	if _freeze == 0 and not UI.modal_open and Game.started:  # arrow keys pick start-menu items before play
		inp = Input.get_vector("move_left", "move_right", "move_back", "move_forward")  # x right, y forward
		if _touch.move.length() > 0.05:
			inp = _touch.move
		running = Input.is_action_pressed("run") or _touch.run or _touch.run_lock
		jump = Input.is_action_just_pressed("jump") or _touch.take_jump()
	if seated and inp.length() > 0.5:
		seated = false  # walking stands you up
	if seated:
		inp = Vector2.ZERO
	# camera-relative: forward = away from the camera
	var fwd := Vector3(-sin(_yaw), 0.0, -cos(_yaw))
	var right := Vector3(cos(_yaw), 0.0, -sin(_yaw))
	var dir := right * inp.x + fwd * inp.y
	var speed := (RUN if running else WALK) * minf(1.0, inp.length())
	var horiz := Vector3(velocity.x, 0.0, velocity.z).lerp(dir.normalized() * speed, minf(1.0, dt * ACCEL))
	velocity.x = horiz.x
	velocity.z = horiz.z
	if is_on_floor():
		velocity.y = -1.0
		if jump:
			velocity.y = JUMP_V
			seated = false
	else:
		velocity.y -= GRAVITY * dt
	move_and_slide()
	global_position.x = clampf(global_position.x, -Map.HALF, Map.HALF)
	global_position.z = clampf(global_position.z, -Map.HALF, Map.HALF)
	if global_position.y < -20.0:
		NetClient.settle(NetClient.start_spots(), PI)

	if dir.length() > 0.05:
		avatar.rotation.y = lerp_angle(avatar.rotation.y, atan2(dir.x, dir.z), minf(1.0, dt * 12.0))
	var v := horiz.length()
	var want := "idle"
	if seated:
		want = "sit"
	elif v > 5.0:
		want = "run"
	elif v > 0.3:
		want = "walk"
	if _anim_hold != "" and v < 0.3 and not seated:
		want = _anim_hold
	_emote_left -= dt
	if _emote_left > 0.0 and v < 0.3 and not seated:
		want = _emote
	if want != _anim:
		_anim = want
		avatar.play(want)


func _process(dt: float) -> void:
	var k := 1.0 - exp(-10.0 * dt)
	var target := global_position + Vector3(0, 1.3, 0)
	var d := _dist
	var p := _pitch
	if is_instance_valid(_focus) and _focus is Node3D:  # validity first: `is` on a freed object errors
		target = (_focus as Node3D).global_position + Vector3(0, 1.2, 0)
		d = _focus_dist
		p = _focus_pitch
	elif _focus is Vector3:
		target = _focus
		d = _focus_dist
		p = _focus_pitch
	_pivot.global_position = _pivot.global_position.lerp(target, k)
	_pivot.rotation = Vector3(-p, _yaw, 0.0)
	_arm.spring_length = lerpf(_arm.spring_length, d, k)
	if Game.world:  # never below the ground (the one-sided terrain mesh let the arm slip into hills)
		var cp := camera.global_position
		var gy: float = Game.world.ground_at(cp.x, cp.z) + 0.4
		if cp.y < gy:
			camera.global_position.y = gy


func _snap_camera() -> void:
	_pivot.global_position = global_position + Vector3(0, 1.3, 0)
	_pivot.rotation = Vector3(-_pitch, _yaw, 0.0)
	_arm.spring_length = _dist
