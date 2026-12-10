extends Node
## Runtime references, filled in by main.gd. Features read these; never replace them.

var player: Player = null
var world: Node3D = null          # world/world.gd instance: ground_at(x,z), npc(cfg), marker(pos), clear_marker()
var camera: Camera3D = null
var interact: Interact = null
var net: Node = null              # null offline (net agent)
var telefon: Node = null
var started := false
var is_touch := false             # true on touch devices (also flips on the first touch event)


func _ready() -> void:
	_setup_input()
	is_touch = DisplayServer.is_touchscreen_available()
	if OS.has_feature("web"):
		is_touch = is_touch or bool(JavaScriptBridge.eval("window.matchMedia('(pointer: coarse)').matches"))


## Debug: jump the clock, e.g. Game.debug_hour(12.9) just before Zohor.
## Phones and tablets in the browser get the lighter graphics profile (shadows, view distance).
func low_end() -> bool:
	return OS.has_feature("web_android") or OS.has_feature("web_ios") or (OS.has_feature("web") and is_touch) or "--low" in OS.get_cmdline_user_args()


func debug_hour(h: float, d: int = -1) -> void:
	Clock.set_hour(h, d)


func _setup_input() -> void:
	var map := {
		"move_forward": [KEY_W, KEY_UP], "move_back": [KEY_S, KEY_DOWN],
		"move_left": [KEY_A, KEY_LEFT], "move_right": [KEY_D, KEY_RIGHT],
		"run": [KEY_SHIFT], "jump": [KEY_SPACE], "interact": [KEY_E], "toggle_debug": [KEY_F3],
	}
	for action: String in map:
		if not InputMap.has_action(action):
			InputMap.add_action(action)
		for k: int in map[action]:
			var ev := InputEventKey.new()
			ev.physical_keycode = k as Key
			InputMap.action_add_event(action, ev)
