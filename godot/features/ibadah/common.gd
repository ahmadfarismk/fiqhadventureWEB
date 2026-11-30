extends RefCounted
## Shared helpers for the ibadah feature group (wuduk, solat, kelas, kad ilmu, kuiz, kamus).
## Use as:  const C := preload("res://features/ibadah/common.gd")   (static funcs, no class_name on purpose).
##
## Wuduk validity lives HERE (C.wuduk_set / C.wuduk_has) because solat, wuduk and other agents all need it.
## Red lines: no TextEdit, Arabic only via UI.arab(), wrong answers neutral (batal grey-blue, 'salah' sfx).

const TB := preload("res://ui/theme_builder.gd")
const GAMBAR_DATA := "ibadah_gambar"

## Set by kad_ilmu.gd / wuduk.gd on setup so other features can call them without scene-tree lookups.
static var kad: Node = null
static var wuduk: Node = null
static var solat: Node = null
static var kelas: Node = null
static var kamus: Node = null
static var kuiz: Node = null


# ---------------------------------------------------------------- small utilities

## Randomised copy (cosmetic shuffling only, never a reward roll: red line 2).
static func shuffled(a: Array) -> Array:
	var b := a.duplicate()
	b.shuffle()
	return b


## "img/cover_hbesar.png" -> "cover_hbesar" (UI.tex() loads res://assets/img/<key>.webp).
static func img_key(path: String) -> String:
	return path.get_file().get_basename()


## A dialogue line from ibadah_dialog.json plus its voice id: {who, text, voice}.
static func line(id: String) -> Dictionary:
	var d: Dictionary = Data.table("ibadah_dialog").get("D", {})
	var l: Dictionary = d.get(id, {"who": "", "text": ""}).duplicate()
	l["voice"] = id
	return l


static var _bad: Dictionary = {}

## UI.tex() guarded against pictures whose import failed (animated-flag WebP -> valid=false): returns null silently.
static func tex(key: String) -> Texture2D:
	if key.is_empty():
		return null
	if not _bad.has(key):
		var imp := "res://assets/img/%s.webp.import" % key
		_bad[key] = FileAccess.file_exists(imp) and "valid=false" in FileAccess.get_file_as_string(imp)
	return null if _bad[key] else UI.tex(key)


## Icon key for UI.dock / phone apps, or "" when that picture cannot be loaded (avoids load errors).
static func icon(key: String) -> String:
	return key if tex(key) != null else ""


static func label(text: String, variation: String = "", wrap: bool = true) -> Label:
	var l := Label.new()
	l.text = text
	if variation != "":
		l.theme_type_variation = variation
	if wrap:
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	return l


static func spacer(h: float = 8.0) -> Control:
	var c := Control.new()
	c.custom_minimum_size = Vector2(0, h)
	return c


## Rounded flat panel (for custom overlays). Uses the brand box() builder.
static func panel_box(bg: Color, radius: int = 14, pad: Vector4 = Vector4(14, 10, 14, 10)) -> PanelContainer:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", TB.box(bg, radius, Color(0, 0, 0, 0.25), 3, Color.TRANSPARENT, 0, pad))
	return p


## Neutral wrong-answer feedback on a Button: grey-blue style, soft sfx, short shake. Never red.
static func wrong_flash(b: Button, hold: float = 0.7) -> void:
	AudioBus.sfx("salah")
	UI.style_choice(b, "batal")
	b.pivot_offset = b.size / 2.0
	var tw := b.create_tween()
	tw.tween_property(b, "rotation", 0.035, 0.05)
	tw.tween_property(b, "rotation", -0.035, 0.08)
	tw.tween_property(b, "rotation", 0.0, 0.05)
	tw.tween_interval(hold)
	tw.tween_callback(func():
		if is_instance_valid(b):
			UI.style_choice(b, ""))


## Fixed-height body for panels whose content is swapped (UI.panel sizes its scroll area once, at open).
static func flow_body(min_h: float = 360.0) -> VBoxContainer:
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 10)
	v.custom_minimum_size = Vector2(0, minf(min_h, UI.viewport_size().y * 0.55))
	return v


static func clear(node: Node) -> void:
	for c in node.get_children():
		node.remove_child(c)
		c.queue_free()


# ---------------------------------------------------------------- await helper for swapped-body panels

## One running modal flow. `await flow.wait()` returns the next pulse; if the panel was closed (X / Esc) `aborted` is true.
## Usage:  var f := C.Flow.new(); C.show_panel(opts, f); ... var v = await f.wait(); if f.aborted: return
class Flow extends RefCounted:
	signal pulse(v: Variant)
	var aborted := false

	func wait() -> Variant:
		if aborted:
			return null
		return await pulse

	func send(v: Variant = true) -> void:
		pulse.emit(v)

	func abort() -> void:
		aborted = true
		pulse.emit(null)


## Fire-and-forget panel that aborts `flow` when the player closes it. Close it from code with UI.panel_close().
static func show_panel(o: Dictionary, flow: Flow) -> void:
	var v: Variant = await UI.panel(o)
	flow.abort()
	flow.set_meta("result", v)


# ---------------------------------------------------------------- avatar helpers (tolerant of the avatar agent's API)

## Toggle a cosmetic switch such as "lengan_gulung" / "kaki_gulung" if this avatar supports it.
static func av_toggle(av: Node, toggle: String, on: bool) -> void:
	if av == null:
		return
	if av.has_method("set_toggle"):
		av.call("set_toggle", toggle, on)
	elif av.has_method("set_" + toggle):
		av.call("set_" + toggle, on)
	elif toggle in av:
		av.set(toggle, on)


## World position of a named avatar point ("hand_r", "hand_l", "head", "foot_r"...). Fallback: estimated from the body.
static func av_point(av: Node3D, point_name: String) -> Vector3:
	if av == null:
		return Vector3.ZERO
	if av.has_method("point"):
		var r: Variant = av.call("point", point_name)
		if r is Node3D:
			return (r as Node3D).global_position
		if r is Vector3:
			return av.to_global(r)  # local-to-avatar convention
	var fwd := Vector3(sin(av.global_rotation.y), 0, cos(av.global_rotation.y))
	var side := Vector3(-fwd.z, 0, fwd.x)
	var base := av.global_position
	match point_name:
		"hand_r": return base + Vector3(0, 0.95, 0) + fwd * 0.35 - side * 0.2
		"hand_l": return base + Vector3(0, 0.95, 0) + fwd * 0.35 + side * 0.2
		"head": return base + Vector3(0, 1.35, 0) + fwd * 0.12
		"foot_r": return base + Vector3(0, 0.12, 0) + fwd * 0.15 - side * 0.1
		"foot_l": return base + Vector3(0, 0.12, 0) + fwd * 0.15 + side * 0.1
	return base + Vector3(0, 1.0, 0)


# ---------------------------------------------------------------- world helpers (null-safe)

static func world_has(method: String) -> bool:
	return Game.world != null and Game.world.has_method(method)


## world.npc(cfg) when the world exists. Returns the avatar Node3D or null.
static func npc(cfg: Dictionary) -> Node3D:
	if Game.world == null or not Game.world.has_method("npc"):
		return null
	var ex := Game.world.get_node_or_null(NodePath(str(cfg.get("id", "")))) if cfg.has("id") else null
	if ex is Node3D:
		return ex
	return Game.world.npc(cfg) as Node3D


static func marker(p: Vector2) -> void:
	if world_has("marker"):
		Game.world.marker(Map.v3(p))


static func clear_marker() -> void:
	if world_has("clear_marker"):
		Game.world.clear_marker()


static func ground(p: Vector2) -> float:
	return Game.world.ground_at(p.x, p.y) if world_has("ground_at") else 0.0


# ---------------------------------------------------------------- wuduk validity (state.wuduk) and Kad Ilmu

static func wuduk_has() -> bool:
	return bool(State.get_v("wuduk"))


static func batal_copy(reason: String) -> Dictionary:
	var t: Dictionary = Data.table("ibadah_solat").get("WUDUK_BATAL", {})
	return t.get(reason, t.get("default", {"title": "Belum ada wuduk", "body": "Ambil wuduk dahulu sebelum solat."}))


## valid=true: wuduk sah. valid=false: batal with a reason (keys of WUDUK_BATAL). Always neutral wording (red line 6).
static func wuduk_set(valid: bool, reason: String = "selesai") -> void:
	var was := wuduk_has()
	if was != valid:
		State.set_v("wuduk", valid)
	State.set_v("wudukSebab", null if valid else reason)
	if valid:
		Bus.emit_event("wuduk_sah")
	elif was:
		Bus.emit_event("wuduk_batal", {"reason": reason})
		if reason != "selesai solat":
			var c := batal_copy(reason)
			UI.toast("%s. %s" % [c["title"], c["body"]], "batal", 4.5)


## Give a Kad Ilmu card (idempotent). Returns true when new. Same as Bus.emit_event("kad_give", {id}).
static func kad_give(id: String, silent: bool = false) -> bool:
	if kad != null and kad.has_method("unlock"):
		return kad.call("unlock", id, silent)
	Bus.emit_event("kad_give", {"id": id})
	return false


static func kad_has(id: String) -> bool:
	return bool(State.get_v("kad").get(id, false))


static func today_key() -> String:
	return Time.get_date_string_from_system()


## Phone app registration: Game.telefon.register(...) when the roleplay agent's phone exists, else null (caller docks).
static func register_app(o: Dictionary) -> bool:
	if Game.telefon != null and Game.telefon.has_method("register"):
		Game.telefon.call("register", o)
		return true
	return false
