extends Node
## Kenderaan: ride a basikal / skuter you bought (Kedai Baju > Kenderaan). Riding = a speed multiplier on top of the
## player's own walk plus a simple low-poly model under the child. No crashes, no physics (KenderaanConfig).
## Not allowed inside the masjid compound or the wuduk area: the vehicle is put away at the door (adab: walk in).
## Dismount: Shift, or the "Turun" button (bottom left), or the Kenderaan phone app.
## core/player.gd has no speed hook, so the extra distance is added with move_and_collide each physics frame (it still
## respects walls). PROPOSAL for core: Player.speed_mul so this is exact. The avatar is held in the `sit` anim for
## seated rides (basikal, skuter klasik).
## Port of web/src/features/kenderaan.js.

const RP := preload("res://features/roleplay/rp_util.gd")

var id := "kenderaan"
var order := 25

# KenderaanConfig.JENIS speeds 24/32/40 studs vs 16 walking -> x1.5 / x2 / x2.5
const JENIS := {
	"basikal": {"nama": "Basikal", "mul": 1.5, "seated": true},
	"skuter": {"nama": "Skuter Elektrik", "mul": 2.0, "seated": false},
	"skuter_klasik": {"nama": "Skuter Klasik", "mul": 2.5, "seated": true},
}

var riding := ""
var _model: Node3D
var _btn: Button
var _last := Vector3.ZERO
var _have_last := false
var _wheels: Array = []


func setup() -> void:
	RP.reg["kenderaan"] = self
	Game.telefon.register({"id": "kenderaan", "label": "Kenderaan", "icon": "app_kenderaan", "open": open})


func owns(vid: String) -> bool:
	return (State.get_v("owned") as Dictionary).get(vid, false)


## No riding in the masjid compound or the wuduk area (KenderaanConfig.NO_RIDE).
func no_ride(x: float, z: float) -> bool:
	for key: String in ["masjid", "wuduk"]:
		var p: Dictionary = Map.PLACES[key]
		var m := 8.0 if key == "masjid" else 4.0
		if absf(x - p["c"].x) < p["size"].x / 2.0 + m and absf(z - p["c"].y) < p["size"].y / 2.0 + m:
			return true
	return false


## The vehicle model. wheels receives the nodes to roll. Also used for friends (features/net/remotes.gd).
func build(vid: String, wheels: Array) -> Node3D:
	var g := Node3D.new()
	var wheel := func(r: float, z: float, c: Color):
		var pivot := Node3D.new()
		pivot.position = Vector3(0, r, z)
		var mi := MeshInstance3D.new()
		var tm := TorusMesh.new()
		tm.inner_radius = r * 0.78
		tm.outer_radius = r
		mi.mesh = tm
		mi.rotation_degrees.z = 90.0                 # torus axis along x so it rolls forward
		mi.material_override = RP.mat(c)
		pivot.add_child(mi)
		g.add_child(pivot)
		wheels.append(pivot)
	var blue := Color("3465A4")
	var dark := Color("222222")
	match vid:
		"basikal":
			wheel.call(0.34, 0.55, dark)
			wheel.call(0.34, -0.55, dark)
			RP.box_mesh(g, Vector3(0.05, 0.05, 1.1), blue, Vector3(0, 0.6, 0))
			RP.box_mesh(g, Vector3(0.05, 0.5, 0.05), blue, Vector3(0, 0.75, 0.5))
			RP.box_mesh(g, Vector3(0.5, 0.04, 0.04), dark, Vector3(0, 1.0, 0.5))
			RP.box_mesh(g, Vector3(0.22, 0.06, 0.3), dark, Vector3(0, 0.78, -0.3))
		"skuter":
			wheel.call(0.14, 0.55, dark)
			wheel.call(0.14, -0.55, dark)
			RP.box_mesh(g, Vector3(0.3, 0.07, 1.1), Color("2B2B2B"), Vector3(0, 0.2, 0))
			RP.box_mesh(g, Vector3(0.05, 0.95, 0.05), Color("2B2B2B"), Vector3(0, 0.7, 0.55))
			RP.box_mesh(g, Vector3(0.5, 0.04, 0.04), Color("2B2B2B"), Vector3(0, 1.15, 0.55))
		_:
			var orange := Color("E8541E")
			wheel.call(0.22, 0.6, Color("111111"))
			wheel.call(0.22, -0.6, Color("111111"))
			RP.box_mesh(g, Vector3(0.45, 0.35, 1.0), orange, Vector3(0, 0.45, -0.1))
			RP.box_mesh(g, Vector3(0.4, 0.12, 0.5), dark, Vector3(0, 0.72, -0.25))
			RP.box_mesh(g, Vector3(0.4, 0.6, 0.08), orange, Vector3(0, 0.6, 0.45))
			RP.box_mesh(g, Vector3(0.5, 0.04, 0.04), dark, Vector3(0, 1.0, 0.5))
	return g


## How high the avatar sits on it (the sit anim lowers the body).
func seat_y(vid: String) -> float:
	return 0.35 if JENIS.get(vid, {}).get("seated", false) else 0.0


func mount(vid: String) -> void:
	if riding != "":
		dismount()
	if not owns(vid):
		UI.toast("Kamu belum ada kenderaan ini. Beli di Kedai Baju.", "batal")
		return
	var p := Game.player.global_position
	if no_ride(p.x, p.z):
		UI.toast("Tidak boleh naik kenderaan di kawasan masjid. Berjalan kaki, ya.", "batal")
		return
	riding = vid
	_wheels.clear()
	_model = build(vid, _wheels)
	Game.player.add_child(_model)
	_have_last = false
	Game.player.avatar.position.y = seat_y(vid)
	_btn = UI.button("Turun", "gold", dismount)
	_btn.custom_minimum_size = Vector2(110, 52)
	UI.slot("bottom_left").add_child(_btn)
	AudioBus.sfx("buka")
	UI.toast("Naik %s. Tekan Shift atau butang Turun untuk turun." % JENIS[vid]["nama"], "info")
	Bus.emit_event("kenderaan_naik", {"id": vid})


func dismount(why: String = "") -> void:
	if riding == "":
		return
	var vid := riding
	riding = ""
	if _model:
		_model.queue_free()
		_model = null
	if Game.player and Game.player.avatar:
		Game.player.avatar.position.y = 0.0
		Game.player.avatar.play("idle")
	if _btn:
		_btn.queue_free()
		_btn = null
	if why != "":
		UI.toast(why, "info")
	Bus.emit_event("kenderaan_turun", {"id": vid})


## Off the bicycle before sitting in class or standing in the saf (the surau door lets vehicles through).
static func park() -> void:
	var kd: Node = RP.reg.get("kenderaan")
	if kd != null and kd.riding != "":
		kd.dismount()


func _input(e: InputEvent) -> void:
	if riding != "" and e is InputEventKey and e.pressed and not e.echo and e.physical_keycode == KEY_SHIFT and not UI.modal_open:
		dismount()


func _physics_process(dt: float) -> void:
	if riding == "" or Game.player == null:
		return
	var pl: Player = Game.player
	var p := pl.global_position
	if no_ride(p.x, p.z):
		dismount("Kenderaan disimpan di pintu masjid. Masuk dengan berjalan kaki.")
		return
	if JENIS[riding]["seated"]:
		pl.avatar.play("sit")
	_model.rotation.y = pl.avatar.rotation.y  # only the avatar turns, not the player node
	if _have_last:
		var d := Vector3(p.x - _last.x, 0.0, p.z - _last.z)
		var step := d.length()
		if step > 1e-4 and step < 2.0:
			pl.move_and_collide(d * (float(JENIS[riding]["mul"]) - 1.0))
			for w: Node3D in _wheels:
				w.rotation.x += step * 3.0
	_last = pl.global_position
	_have_last = true


func open() -> void:
	var body := VBoxContainer.new()
	body.add_theme_constant_override("separation", 8)
	body.add_child(RP.lbl("Kenderaan membuat kamu bergerak lebih laju. Tidak boleh di kawasan masjid.", "LabelBold"))
	var any := false
	for it: Dictionary in RP.reg["kedai"].items:
		if it["kedai"] != "kenderaan":
			continue
		var vid: String = it["id"]
		var has := owns(vid)
		any = any or has
		var J: Dictionary = JENIS[vid]
		var sub := "Kelajuan ×%s" % str(J["mul"]) + ("" if has else " · %d Syiling di Kedai Baju" % int(it["harga"]))
		var act: Control = null
		if has:
			act = UI.button("Turun" if riding == vid else "Naik", "ghost" if riding == vid else "sah", UI.panel_close.bind("turun" if riding == vid else vid))
		body.add_child(RP.row(RP.icon_tile("app_kenderaan"), str(J["nama"]), sub, act))
	if not any:
		body.add_child(RP.lbl("Belum ada kenderaan. Bekerja untuk dapat Syiling, lalu beli di Kedai Baju, tab Kenderaan.", "LabelSmall"))
	var r: Variant = await RP.panel({"title": "Kenderaan", "body": body, "wide": true, "buttons": [{"label": "Tutup", "value": null, "kind": "ghost"}]})
	if r == "turun":
		dismount()
	elif r != null:
		mount(str(r))
