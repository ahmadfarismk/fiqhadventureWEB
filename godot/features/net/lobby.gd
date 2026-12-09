extends Node
## "Main Bersama" (G-007): lobby UI + session glue. Buttons only, NO text entry (red line 4).
## Start menu "Main Bersama" (core/hud.gd) or the pause menu -> Buat Bilik / Sertai Bilik (4-picture picker) / Nama.
## When connected: room chip, "Sembang" quick-chat popup, "Pemain" list (Senyapkan, Keluar Bilik).
## The wire client is net/net.gd (NetClient); what you see of other players is remotes.gd.

var id := "net"
var order := 90

## Quick-chat phrases flagged "confirm": true (Assalamualaikum) await user approval. false hides them from the wheel.
const SHOW_CONFIRM := false  # "Assalamualaikum" phrase awaits Faris approval

var _servers: Array = []
var _server_i := 0
var _names: Dictionary = {}
var _phrases: Array = []
var _session_docks: Array = []
var _chip: PanelContainer
var _remotes: NetRemotes
var _popup: Control
var _busy := false


func setup() -> void:
	_servers = NetClient.load_json("res://net/servers.json", [{"id": "local", "label": "Pelayan sendiri", "url": "ws://localhost:9080"}])
	_names = NetClient.load_json("res://net/names.json", NetClient._DEF_NAMES)
	_phrases = NetClient.load_json("res://net/phrases.json", [])
	_servers = _servers.filter(func(sv: Dictionary): return not sv.get("placeholder", false))
	if OS.has_feature("web"):
		var host := str(JavaScriptBridge.eval("location.hostname"))
		var q := str(JavaScriptBridge.eval("(function(){const r=new URLSearchParams(location.search).get('relay'); if(r) localStorage.setItem('relay', r); return r || localStorage.getItem('relay') || '';})()"))  # ?relay=wss://... to try a server without a rebuild
		if q.begins_with("wss://") or q.begins_with("ws://"):
			_servers.push_front({"id": "url", "label": "Pelayan (pautan)", "url": q})
		if host != "localhost" and host != "127.0.0.1":  # a kid's browser can't reach "this computer"
			_servers = _servers.filter(func(sv: Dictionary): return not str(sv["url"]).contains("localhost"))
	if _servers.is_empty():
		return  # no relay deployed yet: no "Main Bersama" button rather than one that can never connect
	_server_i = _default_server()
	var wake := str(_servers[_server_i]["url"]).replace("wss://", "https://").replace("ws://", "http://")
	if OS.has_feature("web") and not wake.contains("localhost"):
		JavaScriptBridge.eval("fetch('%s/health').catch(() => {})" % wake)  # a free host sleeps when idle; wake it while the kid plays
	Bus.on("net_left", _on_left)


## True once a relay is configured (the start and pause menus hide "Main Bersama" otherwise).
func available() -> bool:
	return not _servers.is_empty()


## Plain labelled button in the bottom-right slot (the icon-style Dock needs a picture; we have none).
func _dock_button(label: String, kind: String, on_press: Callable) -> Button:
	var b := UI.button(label, kind, on_press)
	UI.add_to("bottom_right", b)
	return b


## On a hosted build prefer the first non-localhost server; on localhost use the first entry.
func _default_server() -> int:
	if OS.has_feature("web"):
		var host := str(JavaScriptBridge.eval("location.hostname"))
		if host != "localhost" and host != "127.0.0.1":
			for i in _servers.size():
				if not str(_servers[i]["url"]).contains("localhost"):
					return i
	return 0


func _profile() -> Dictionary:
	var p: Variant = State.get_v("net_profil")
	if not p is Dictionary:  # first time: a random name, so two kids who never press "Tukar Nama" aren't both "Aiman Kancil"
		p = {"n": randi() % _names["nama"].size(), "a": randi() % _names["haiwan"].size()}
		State.set_v("net_profil", p)
	var n := 0
	var a := 0
	if p is Dictionary:
		n = clampi(int(p.get("n", 0)), 0, _names["nama"].size() - 1)
		a = clampi(int(p.get("a", 0)), 0, _names["haiwan"].size() - 1)
	return {"n": n, "a": a}


func _my_name() -> String:
	var p := _profile()
	return "%s %s" % [_names["nama"][p["n"]], _names["haiwan"][p["a"]]]


# ------------------------------------------------------------------ menus

func _open_menu() -> void:
	if _busy or UI.modal_open:
		return
	if Game.net:
		await _players_panel()
		return
	_busy = true
	while true:
		var body := VBoxContainer.new()
		body.add_theme_constant_override("separation", 8)
		body.add_child(_rich("Main dengan kawan dalam satu bilik. Pilih [b]Buat Bilik[/b] atau [b]Sertai Bilik[/b] dengan 4 gambar.\nNama anda: [b]%s[/b]" % _my_name()))
		if _servers.size() > 1:
			body.add_child(_rich("Pelayan:"))
			var row := HFlowContainer.new()
			for i in _servers.size():
				var b := UI.button(str(_servers[i]["label"]), "primary")
				UI.style_choice(b, "sah" if i == _server_i else "")
				b.pressed.connect(func():
					_server_i = i
					UI.panel_close("pelayan"))
				row.add_child(b)
			body.add_child(row)
		var pick = await UI.panel({"title": "Main Bersama", "body": body, "buttons": [
			{"label": "Buat Bilik", "value": "buat", "kind": "gold"},
			{"label": "Sertai Bilik", "value": "sertai", "kind": "sah"},
			{"label": "Tukar Nama", "value": "nama", "kind": "primary"},
			{"label": "Main Sendiri", "value": "sendiri", "kind": "ghost"}]})
		if pick == "nama":
			await _name_picker()
		elif pick == "buat":
			await _connect("create", [])
			break
		elif pick == "sertai":
			var code = await _code_picker()
			if code != null:
				await _connect("join", code)
				break
		elif pick != "pelayan":
			break
	_busy = false


func _name_picker() -> void:
	var p := _profile()
	var body := VBoxContainer.new()
	body.add_theme_constant_override("separation", 8)
	var shown := _rich("")
	var refresh := func():
		shown.text = "Nama anda: [b]%s %s[/b]" % [_names["nama"][p["n"]], _names["haiwan"][p["a"]]]
	var btns: Array = [[], []]
	var restyle := func():
		for g in 2:
			for i in btns[g].size():
				UI.style_choice(btns[g][i], "sah" if i == p["n" if g == 0 else "a"] else "")
	body.add_child(shown)
	for g in 2:
		var list: Array = _names["nama" if g == 0 else "haiwan"]
		body.add_child(_rich("Nama pertama:" if g == 0 else "Haiwan:"))
		var grid := GridContainer.new()
		grid.columns = 4
		for i in list.size():
			var b := UI.button(str(list[i]), "primary")
			b.pressed.connect(func():
				p["n" if g == 0 else "a"] = i
				refresh.call()
				restyle.call())
			btns[g].append(b)
			grid.add_child(b)
		body.add_child(grid)
	refresh.call()
	restyle.call()
	await UI.panel({"title": "Pilih Nama", "body": body, "buttons": [{"label": "Siap", "value": true, "kind": "sah"}]})
	State.set_v("net_profil", p)
	State.save_soon()


## 4-picture picker. Returns Array of 4 indexes, or null when cancelled.
func _code_picker() -> Variant:
	var code: Array = []
	while true:
		var body := VBoxContainer.new()
		body.add_theme_constant_override("separation", 10)
		body.add_child(_rich("Tekan 4 gambar yang kawan anda beritahu:"))
		var slots := HBoxContainer.new()
		slots.alignment = BoxContainer.ALIGNMENT_CENTER
		slots.add_theme_constant_override("separation", 12)
		body.add_child(slots)
		var redraw := func():
			for c in slots.get_children():
				c.queue_free()
			for i in NetClient.CODE_LEN:
				slots.add_child(_pic(code[i] if i < code.size() else -1, 64))
		redraw.call()
		var grid := GridContainer.new()
		grid.columns = 4
		grid.add_theme_constant_override("h_separation", 8)
		grid.add_theme_constant_override("v_separation", 8)
		for i in NetClient.PICTURES.size():
			var cell := VBoxContainer.new()
			var b := Button.new()
			b.theme_type_variation = "ChoiceBtn"
			b.focus_mode = Control.FOCUS_NONE
			b.custom_minimum_size = Vector2(84, 84)
			var icon := _pic(i, 64)
			icon.position = Vector2(10, 10)
			b.add_child(icon)
			b.pressed.connect(func():
				AudioBus.sfx("klik")
				if code.size() < NetClient.CODE_LEN:
					code.append(i)
					redraw.call())
			cell.add_child(b)
			var l := Label.new()
			l.text = NetClient.PICTURES[i]
			l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			cell.add_child(l)
			grid.add_child(cell)
		var cc := CenterContainer.new()
		cc.add_child(grid)
		body.add_child(cc)
		var del := UI.button("Padam", "ghost", func():
			if not code.is_empty():
				code.pop_back()
				redraw.call())
		body.add_child(del)
		var r = await UI.panel({"title": "Sertai Bilik", "body": body, "wide": true, "buttons": [
			{"label": "Sertai", "value": "ok", "kind": "sah"}, {"label": "Batal", "value": "batal", "kind": "ghost"}]})
		if r == "ok":
			if code.size() == NetClient.CODE_LEN:
				return code
			UI.toast("Pilih 4 gambar dahulu.", "batal")
		else:
			return null
	return null


func _connect(mode: String, code: Array) -> void:
	var client := NetClient.new()
	client.name = "NetClient"
	add_child(client)
	var url := str(_servers[_server_i]["url"])
	UI.toast("Menyambung ke bilik...", "info", 4.0)
	var look: Dictionary = Game.player.avatar.get("look") if Game.player and Game.player.avatar else {"gender": "L", "age": "kanak"}
	var pr := _profile()
	client.open_room(url, mode, code, {"n": pr["n"], "a": pr["a"], "look": look})
	var res: Array = await client.result
	if not res[0]:
		UI.toast(_error_text(str(res[1])), "batal")
		client.queue_free()
		return
	UI.toast("Anda sudah dalam bilik!", "sah")
	_start_session(client)
	if mode == "create":
		await _show_code(client.room_code)


func _error_text(code: String) -> String:
	return {"tiada_sambungan": "Tidak dapat menyambung ke pelayan. Cuba lagi nanti.", "tiada_bilik": "Bilik itu tidak dijumpai. Semak gambar.",
		"bilik_penuh": "Bilik sudah penuh (10 orang).", "pelan": "Tunggu sekejap, kemudian cuba gambar lagi.", "pelayan_penuh": "Pelayan sibuk. Cuba lagi."}.get(code, "Ada masalah. Cuba lagi.")


func _show_code(code: Array) -> void:
	var body := VBoxContainer.new()
	body.add_theme_constant_override("separation", 10)
	body.add_child(_rich("Beritahu kawan 4 gambar ini untuk Sertai Bilik:"))
	body.add_child(_code_row(code, 72))
	await UI.panel({"title": "Bilik Anda", "body": body, "buttons": [{"label": "Faham", "value": true, "kind": "sah"}]})


# ------------------------------------------------------------------ session

func _start_session(client: NetClient) -> void:
	_remotes = NetRemotes.new()
	_remotes.name = "Remotes"
	add_child(_remotes)
	_chip = UI.chip("", "teal")
	UI.add_to("top_right", _chip)
	_session_docks = [_dock_button("Sembang", "sah", _toggle_chat), _dock_button("Pemain", "primary", _open_menu)]
	client.peers_changed.connect(_draw_chip)
	_draw_chip()


func _draw_chip() -> void:
	if not is_instance_valid(_chip) or Game.net == null:
		return
	var words: Array[String] = []
	for i in Game.net.room_code:
		words.append(NetClient.PICTURES[i])
	UI.chip_set(_chip, "Bilik %s  (%d)" % ["-".join(words), Game.net.peers().size() + 1])


func _on_left(d: Dictionary) -> void:
	if is_instance_valid(_remotes):
		_remotes.queue_free()
	_remotes = null
	for c in _session_docks:
		if is_instance_valid(c):
			c.queue_free()
	_session_docks.clear()
	if is_instance_valid(_chip):
		_chip.queue_free()
	if is_instance_valid(_popup):
		_popup.queue_free()
	var cl := get_node_or_null("NetClient")
	if cl:
		cl.name = "NetClient_old"
		cl.queue_free()
	if d.get("lost", false):
		UI.toast("Terputus daripada bilik.", "batal")


func _players_panel() -> void:
	_busy = true
	var body := VBoxContainer.new()
	body.add_theme_constant_override("separation", 8)
	body.add_child(_rich("Bilik anda (beritahu kawan 4 gambar ini):"))
	body.add_child(_code_row(Game.net.room_code, 48))
	body.add_child(_rich("Pemain: [b]%s[/b] (anda)%s" % [_my_name(), "  [i]hos[/i]" if Game.net.is_host else ""]))
	for pid: String in Game.net.peers():
		var info: Dictionary = Game.net.peers()[pid]
		var row := HBoxContainer.new()
		var l := Label.new()
		l.text = str(info["name"])
		l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(l)
		var mb := UI.button("Dengar" if _remotes.muted.has(pid) else "Senyapkan", "ghost")
		mb.pressed.connect(func():
			if _remotes.muted.has(pid):
				_remotes.muted.erase(pid)
			else:
				_remotes.muted[pid] = true
			mb.text = "Dengar" if _remotes.muted.has(pid) else "Senyapkan")
		row.add_child(mb)
		body.add_child(row)
	if Game.net.peers().is_empty():
		body.add_child(_rich("Belum ada kawan lain dalam bilik."))
	var r = await UI.panel({"title": "Pemain", "body": body, "buttons": [
		{"label": "Keluar Bilik", "value": "keluar", "kind": "ghost"}, {"label": "Tutup", "value": true, "kind": "sah"}]})
	if r == "keluar" and Game.net:
		Game.net.leave()
	_busy = false


# ------------------------------------------------------------------ quick chat + emotes

func _toggle_chat() -> void:
	if is_instance_valid(_popup):
		_popup.queue_free()
		return
	if Game.net == null or _remotes == null:
		return
	var pn := PanelContainer.new()
	pn.theme_type_variation = "ModalPanel"
	pn.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	pn.grow_horizontal = Control.GROW_DIRECTION_BOTH
	pn.grow_vertical = Control.GROW_DIRECTION_BEGIN
	pn.offset_bottom = -110
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 8)
	pn.add_child(col)
	var grid := GridContainer.new()
	grid.columns = 3 if UI.viewport_size().x > 560.0 else 2
	grid.add_theme_constant_override("h_separation", 6)
	grid.add_theme_constant_override("v_separation", 6)
	col.add_child(grid)
	for p: Dictionary in _phrases:
		if p.get("confirm", false) and not SHOW_CONFIRM:
			continue
		grid.add_child(UI.button(str(p["text"]), "primary", func():
			_remotes.send_chat(str(p["id"]))
			_close_popup()))
	var emo := HBoxContainer.new()
	emo.add_theme_constant_override("separation", 6)
	for e in [["wave", "Lambai"], ["clap", "Tepuk"]]:
		var b := UI.button(e[1], "gold", func():
			_remotes.send_emote(e[0])
			_close_popup())
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		emo.add_child(b)
	var x := UI.button("Tutup", "ghost", _close_popup)
	emo.add_child(x)
	col.add_child(emo)
	UI.root.add_child(pn)
	_popup = pn


func _close_popup() -> void:
	if is_instance_valid(_popup):
		_popup.queue_free()


# ------------------------------------------------------------------ small widgets

func _rich(t: String) -> RichTextLabel:
	var rt := RichTextLabel.new()
	rt.bbcode_enabled = true
	rt.fit_content = true
	rt.scroll_active = false
	rt.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	rt.text = t
	return rt


func _pic(idx: int, size: float) -> Control:
	var c := PicIcon.new()
	c.pic = idx
	c.custom_minimum_size = Vector2(size, size)
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return c


func _code_row(code: Array, size: float) -> Control:
	var row := HBoxContainer.new()
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 14)
	for i in code:
		var cell := VBoxContainer.new()
		cell.add_child(_pic(int(i), size))
		var l := Label.new()
		l.text = NetClient.PICTURES[int(i)]
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		cell.add_child(l)
		row.add_child(cell)
	return row


## One of the 8 room pictures drawn with shapes (no image files needed). pic = -1 draws an empty slot.
class PicIcon extends Control:
	var pic := -1

	func _draw() -> void:
		var s := minf(size.x, size.y)
		var o := (size - Vector2(s, s)) / 2.0
		var gold := Color("#E0A03C")
		var teal := Color("#186A72")
		var navy := Color("#0E1A33")
		var green := Color("#2C8F5F")
		var cream := Color("#F4EFE4")
		if pic < 0:
			draw_rect(Rect2(o + Vector2(.1, .1) * s, Vector2(.8, .8) * s), Color("#7A879B", 0.35), false, 3.0)
			return
		match pic:
			0:  # kucing
				draw_colored_polygon(_pts(o, s, [[.2, .45], [.26, .08], [.46, .28]]), gold)
				draw_colored_polygon(_pts(o, s, [[.8, .45], [.74, .08], [.54, .28]]), gold)
				draw_circle(o + Vector2(.5, .56) * s, .33 * s, gold)
				draw_circle(o + Vector2(.38, .5) * s, .045 * s, navy)
				draw_circle(o + Vector2(.62, .5) * s, .045 * s, navy)
				draw_circle(o + Vector2(.5, .62) * s, .04 * s, Color("#B4442E"))
			1:  # bulan
				draw_circle(o + Vector2(.5, .5) * s, .38 * s, gold)
				draw_circle(o + Vector2(.66, .42) * s, .32 * s, cream)
			2:  # padi
				draw_line(o + Vector2(.5, .95) * s, o + Vector2(.5, .1) * s, green, 3.0)
				for i in 5:
					var y := .2 + i * .15
					draw_circle(o + Vector2(.38, y + .06) * s, .08 * s, gold)
					draw_circle(o + Vector2(.62, y + .06) * s, .08 * s, gold)
			3:  # bintang
				var p: PackedVector2Array = []
				for i in 10:
					var r := (.42 if i % 2 == 0 else .18) * s
					var a := -PI / 2.0 + i * PI / 5.0
					p.append(o + Vector2(.5, .52) * s + Vector2(cos(a), sin(a)) * r)
				draw_colored_polygon(p, gold)
			4:  # layang-layang
				draw_colored_polygon(_pts(o, s, [[.5, .05], [.82, .4], [.5, .75], [.18, .4]]), teal)
				draw_line(o + Vector2(.5, .05) * s, o + Vector2(.5, .75) * s, cream, 2.0)
				draw_line(o + Vector2(.18, .4) * s, o + Vector2(.82, .4) * s, cream, 2.0)
				draw_line(o + Vector2(.5, .75) * s, o + Vector2(.38, .95) * s, navy, 2.0)
			5:  # perahu
				draw_colored_polygon(_pts(o, s, [[.5, .08], [.5, .6], [.84, .6]]), teal)
				draw_line(o + Vector2(.5, .06) * s, o + Vector2(.5, .66) * s, navy, 3.0)
				draw_colored_polygon(_pts(o, s, [[.08, .66], [.92, .66], [.74, .9], [.26, .9]]), navy)
			6:  # buku
				draw_rect(Rect2(o + Vector2(.1, .2) * s, Vector2(.4, .62) * s), teal)
				draw_rect(Rect2(o + Vector2(.5, .2) * s, Vector2(.4, .62) * s), green)
				draw_line(o + Vector2(.5, .2) * s, o + Vector2(.5, .82) * s, cream, 2.0)
			7:  # lampu
				draw_circle(o + Vector2(.5, .38) * s, .26 * s, gold)
				draw_rect(Rect2(o + Vector2(.38, .62) * s, Vector2(.24, .2) * s), navy)
				for a in [-1.2, -0.6, 0.0, 0.6, 1.2]:
					var d := Vector2(sin(a), -cos(a))
					draw_line(o + Vector2(.5, .38) * s + d * .32 * s, o + Vector2(.5, .38) * s + d * .44 * s, gold, 2.0)

	func _pts(o: Vector2, s: float, list: Array) -> PackedVector2Array:
		var p: PackedVector2Array = []
		for v: Array in list:
			p.append(o + Vector2(v[0], v[1]) * s)
		return p
