extends Node
## Peta: a corner minimap (top right, player-centred, north up, tap to open) plus the full map app on the phone (key M).
## Both are drawn by MapView straight from Map.PLACES / Map.ROADS / Map.RUMAH, so they follow the layout automatically.
## Tapping a place on the full map sets it as the objective (Game.telefon.set_objective): gold marker in the 3D world
## and a diamond on both maps. No fast travel (the Roblox game had none either).
## Port of web/src/features/peta.js.

const RP := preload("res://features/roleplay/rp_util.gd")

var id := "peta"
var order := 10

# letter + colour per place (PetaConfig.TEMPAT huruf/warna, extended to the kampung's places)
const MARK := {
	"masjid": ["M", "#2E8B57"], "wuduk": ["W", "#3A8FC7"], "sekolah": ["S", "#D89B2B"], "perpustakaan": ["B", "#804CA0"],
	"kedai": ["K", "#C0392B"], "padang": ["P", "#6FA83A"], "surau": ["U", "#186A72"], "rumahSaya": ["R", "#E0A03C"],
	"balai": ["J", "#8A6A43"], "kedaiRuncit": ["C", "#C86E28"],
}
const ABOVE := ["wuduk", "sekolah"]
const FRIEND := Color("7B4FA3")

var _mini: MapView


## The drawing control, used for both the minimap (labels = false) and the full map (labels = true).
class MapView extends Control:
	var cx := 0.0            # world centre being shown
	var cz := 0.0
	var radius := 45.0       # metres from centre to edge
	var labels := false
	var follow := true       # centre on the player

	func _init(p_labels: bool, p_radius: float) -> void:
		labels = p_labels
		radius = p_radius
		clip_contents = true

	func _px(x: float, z: float) -> Vector2:
		var s := size.x / (2.0 * radius)
		return Vector2((x - cx) * s + size.x / 2.0, (z - cz) * s + size.y / 2.0)

	func world_at(p: Vector2) -> Vector2:
		var s := size.x / (2.0 * radius)
		return Vector2((p.x - size.x / 2.0) / s + cx, (p.y - size.y / 2.0) / s + cz)

	func _draw() -> void:
		var S := size.x
		var s := S / (2.0 * radius)
		var font := ThemeDB.fallback_font
		if follow and Game.player:
			cx = Game.player.global_position.x
			cz = Game.player.global_position.z
		draw_rect(Rect2(Vector2.ZERO, size), Color("8bc769"))
		var t: Dictionary = Map.PLACES.get("tasik", {})
		if not t.is_empty():
			var c: Vector2 = _px(t["c"].x, t["c"].y)
			var sz: Vector2 = t["size"] * s
			draw_set_transform(c, 0.0, Vector2(1.0, sz.y / maxf(sz.x, 0.01)))
			draw_circle(Vector2.ZERO, sz.x / 2.0, Color("5fb3e6"))
			draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)
		for r: Array in Map.ROADS:
			draw_line(_px(r[0], r[1]), _px(r[2], r[3]), Color("d8ccb0"), maxf(2.0, float(r[4]) * s))
		var fs := roundi(S * (0.034 if labels else 0.075))
		fs = clampi(fs, 10, 40)
		for key: String in Map.PLACES:
			if key == "tasik":
				continue
			var p: Dictionary = Map.PLACES[key]
			var c: Vector2 = _px(p["c"].x, p["c"].y)
			var wh: Vector2 = p["size"] * s
			var m: Array = MARK.get(key, ["*", "#666666"])
			var rc := Rect2(c - wh / 2.0, wh)
			draw_rect(rc, Color("a8d86a") if key == "padang" else Color("f4efe4"))
			draw_rect(rc, Color(m[1]), false, maxf(2.0, s * 0.5))
			if labels or radius < 60.0:
				var ls := font.get_string_size(m[0], HORIZONTAL_ALIGNMENT_LEFT, -1, fs)
				draw_string(font, c + Vector2(-ls.x / 2.0, ls.y * 0.32), m[0], HORIZONTAL_ALIGNMENT_LEFT, -1, fs, Color(m[1]))
			if labels:
				var lab := str(p["label"])
				var lf := clampi(roundi(S * 0.026), 11, 20)
				var ws := font.get_string_size(lab, HORIZONTAL_ALIGNMENT_LEFT, -1, lf)
				var ly := c.y - wh.y / 2.0 - S * 0.012 if key in ABOVE else c.y + wh.y / 2.0 + S * 0.03
				draw_string(font, Vector2(c.x - ws.x / 2.0, ly), lab, HORIZONTAL_ALIGNMENT_LEFT, -1, lf, Color("0E1A33"))
		var mine: Variant = State.get_v("rumah")
		for h: Dictionary in Map.RUMAH:
			var c: Vector2 = _px(h["c"].x, h["c"].y)
			var q := 10.0 * s
			var own: bool = h["id"] == mine
			var rc := Rect2(c.x - q / 2.0, c.y - q * 0.4, q, q * 0.8)
			draw_rect(rc, Color("E0A03C") if own else Color("e9dcc4"))
			draw_rect(rc, Color("a8752a") if own else Color("b49a74"), false, 1.5)
		var ob: Dictionary = Game.telefon.objective if Game.telefon else {}
		if not ob.is_empty():
			var o: Vector2 = _px(ob["at"].x, ob["at"].y)
			var e := S * 0.06
			o = Vector2(clampf(o.x, e, S - e), clampf(o.y, e, S - e))
			var pulse := 1.0 + 0.2 * sin(Time.get_ticks_msec() / 250.0)
			var r := S * 0.04 * pulse
			var diamond := PackedVector2Array([o + Vector2(0, -r), o + Vector2(r, 0), o + Vector2(0, r), o + Vector2(-r, 0)])
			draw_colored_polygon(diamond, Color("E0A03C"))
			draw_polyline(PackedVector2Array([diamond[0], diamond[1], diamond[2], diamond[3], diamond[0]]), Color("0E1A33"), 3.0)
		if Game.net:
			for f: Dictionary in Game.net.peers().values():
				if f["pos"] != null:
					var at := _px(f["pos"].x, f["pos"].z)
					draw_circle(at, S * (0.018 if labels else 0.045) + 2.0, Color.WHITE)
					draw_circle(at, S * (0.018 if labels else 0.045), FRIEND)
		if Game.player:
			var pp := _px(Game.player.global_position.x, Game.player.global_position.z)
			var yaw: float = Game.player.avatar.rotation.y      # facing = (sin, cos) in (x, z)
			var f := Vector2(sin(yaw), cos(yaw))
			var rt := Vector2(-f.y, f.x)
			var ar := S * (0.03 if labels else 0.07)
			var tri := PackedVector2Array([pp + f * ar, pp - f * ar * 0.8 + rt * ar * 0.8, pp - f * ar * 0.4, pp - f * ar * 0.8 - rt * ar * 0.8])
			draw_colored_polygon(tri, Color("186A72"))
			draw_polyline(PackedVector2Array([tri[0], tri[1], tri[2], tri[3], tri[0]]), Color.WHITE, 2.5)
		draw_rect(Rect2(Vector2.ZERO, size), Color("0E1A33"), false, 3.0)


func setup() -> void:
	RP.reg["peta"] = self
	_mini = MapView.new(false, 45.0)
	_mini.custom_minimum_size = Vector2(150, 150)
	_mini.mouse_filter = Control.MOUSE_FILTER_STOP
	_mini.gui_input.connect(func(ev: InputEvent):
		if (ev is InputEventMouseButton and ev.pressed) or (ev is InputEventScreenTouch and ev.pressed):
			AudioBus.sfx("klik")
			open())
	UI.add_to("top_right", _mini)
	if Game.telefon:
		Game.telefon.register({"id": "peta", "label": "Peta", "icon": "app_peta", "open": open})


func _process(_dt: float) -> void:
	_mini.visible = Game.started
	if _mini.visible and Engine.get_process_frames() % 6 == 0:
		_mini.queue_redraw()


func _unhandled_input(e: InputEvent) -> void:
	if Game.started and not UI.modal_open and e is InputEventKey and e.pressed and not e.echo and e.physical_keycode == KEY_M:
		open()


## Full map. Tap a place to set it as the objective.
func open() -> void:
	if UI.modal_open or not Game.started or Game.player.frozen:  # frozen = cutscene (prologue) or a minigame
		return
	var vp := UI.viewport_size()
	var side := clampf(minf(vp.y * 0.46, vp.x - 60.0), 240.0, 560.0)
	var body := VBoxContainer.new()
	body.add_theme_constant_override("separation", 8)
	var mv := MapView.new(true, Map.HALF)
	mv.follow = false
	mv.cx = 0.0
	mv.cz = 0.0
	mv.custom_minimum_size = Vector2(side, side)
	mv.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	body.add_child(mv)
	body.add_child(RP.lbl("Anak panah teal = kamu. Berlian emas = tempat yang kamu nak pergi. Rumah emas = Rumah Saya. Sentuh satu tempat untuk menandanya.%s" % (" Bulatan ungu = kawan." if Game.net else ""), "LabelSmall"))
	var note := RP.lbl("", "LabelBold")
	body.add_child(note)
	if Game.telefon and not Game.telefon.objective.is_empty():
		note.text = "Pergi ke: %s" % Game.telefon.objective["label"]
	mv.gui_input.connect(func(ev: InputEvent):
		if (ev is InputEventMouseButton and ev.pressed) or (ev is InputEventScreenTouch and ev.pressed):
			var w := mv.world_at(ev.position)
			var hit := _place_at(w)
			if hit.is_empty():
				return
			AudioBus.sfx("kad")
			Game.telefon.set_objective(hit["door"], hit["label"])
			UI.toast("Penanda: %s" % hit["label"], "gold")
			UI.panel_close(true))
	var redraw := Timer.new()
	redraw.wait_time = 0.1
	redraw.autostart = true
	redraw.timeout.connect(mv.queue_redraw)
	body.add_child(redraw)
	var r: Variant = await RP.panel({"title": "Peta Kampung", "body": body, "wide": true,
		"buttons": [{"label": "Padam penanda", "value": "padam", "kind": "ghost"}, {"label": "Tutup", "value": true, "kind": "ghost"}]})
	if str(r) == "padam" and Game.telefon:
		Game.telefon.clear_objective()


## Nearest place whose footprint (grown a little for easy tapping) contains world point w. {label, door} or {}.
func _place_at(w: Vector2) -> Dictionary:
	var best := {}
	var best_d := INF
	for key: String in Map.PLACES:
		var p: Dictionary = Map.PLACES[key]
		var half: Vector2 = p["size"] / 2.0 + Vector2(6, 6)
		var d: Vector2 = (w - p["c"]).abs()
		if d.x <= half.x and d.y <= half.y and d.length() < best_d:
			best_d = d.length()
			best = {"label": p["label"], "door": p["door"]}
	return best
