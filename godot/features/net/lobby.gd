extends Node
## "Main Bersama" (G-007): lobby UI + session glue. Buttons only, NO text entry (red line 4).
## Start menu "Main Bersama" (core/hud.gd) or the pause menu -> Buat Bilik / Sertai Bilik (4-picture picker) / Nama.
## The look (boy / girl) is chosen first, then the room is joined, and only then does the game start, so a failed join never
## leaves the child alone in the village by surprise.
## When connected: a row at the top left (as Roblox does on phones, away from the walking buttons) with the room's 4 pictures
## + player count (opens "Pemain") and "Sembang". A lost connection is rejoined by net.gd; after that this offers Cuba Lagi.
## The wire client is net/net.gd (NetClient); what you see of other players is remotes.gd.

var id := "net"
var order := 90

const RP := preload("res://features/roleplay/rp_util.gd")
const SLOW_AFTER := 4.0  # connecting longer than this: say that the server is waking up

var _servers: Array = []
var _server_i := 0
var _names: Dictionary = {}
var _phrases: Array = []
var _row: HBoxContainer       # the room button + Sembang
var _chip: Button
var _pics: HBoxContainer
var _count: Label
var _chat_btn: Button
var _remotes: NetRemotes
var _client: NetClient
var _popup: Control
var _busy := false
var _joining := false
var _last_code: Array = []    # for going back in after the connection was lost for good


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
	Bus.on("net_lost", func():
		UI.toast("Sambungan terputus. Sedang sambung semula...", "info")
		_draw_chip())
	Bus.on("net_back", func():
		UI.toast("Sudah sambung semula!", "sah")
		_draw_chip())


## True once a relay is configured (the start and pause menus hide "Main Bersama" otherwise).
func available() -> bool:
	return not _servers.is_empty()


## On a hosted build prefer the first non-localhost server; on localhost use the first entry.
func _default_server() -> int:
	if OS.has_feature("web"):
		var host := str(JavaScriptBridge.eval("location.hostname"))
		if host != "localhost" and host != "127.0.0.1":
			for i in _servers.size():
				if not str(_servers[i]["url"]).contains("localhost"):
					return i
	return 0


## Our name: random the first time, and again when it no longer fits a boy or girl (so a boy is never "Aisyah").
func _profile() -> Dictionary:
	var p: Variant = State.get_v("net_profil")
	var fits := _fitting()
	if not p is Dictionary or not int(p.get("n", -1)) in fits:
		p = {"n": fits.pick_random(), "a": int(p["a"]) if p is Dictionary and p.has("a") else randi() % _names["haiwan"].size()}
		State.set_v("net_profil", p)
	return {"n": int(p["n"]), "a": clampi(int(p["a"]), 0, _names["haiwan"].size() - 1)}


## Indexes of the first names for a boy or a girl, whichever the child plays as.
func _fitting() -> Array:
	var girls: Array = (_names.get("perempuan", []) as Array).map(func(i): return int(i))
	var girl: bool = RP.reg["kedai"].jantina() == "perempuan"
	return range(_names["nama"].size()).filter(func(i: int): return girls.has(i) == girl)


func _my_name() -> String:
	var p := _profile()
	return "%s %s" % [_names["nama"][p["n"]], _names["haiwan"][p["a"]]]


# ------------------------------------------------------------------ menus

func _open_menu() -> void:
	if _busy or _joining or UI.modal_open:
		return
	if Game.net:
		await _players_panel()
		return
	_busy = true
	await RP.reg["kedai"].ask_jantina()
	while true:
		var body := VBoxContainer.new()
		body.add_theme_constant_override("separation", 8)
		body.add_child(_rich("Main dengan kawan dalam satu bilik. Pilih [b]Buat Bilik[/b] atau [b]Masuk Bilik[/b] dengan 4 gambar.\nNama anda: [b]%s[/b]" % _my_name()))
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
			{"label": "Masuk Bilik", "value": "sertai", "kind": "sah"},
			{"label": "Tukar Nama", "value": "nama", "kind": "primary"},
			{"label": "Main Sendiri", "value": "sendiri", "kind": "ghost"}]})
		if pick == "nama":
			await _name_picker()
		elif pick == "buat":
			await _connect("create", [])
			break
		elif pick == "sertai":
			if await _join_by_code():
				break
		elif pick != "pelayan":
			break
	_busy = false


func _name_picker() -> void:
	var p := _profile()
	var body := VBoxContainer.new()
	body.add_theme_constant_override("separation", 8)
	var shown := _rich("")
	var btns := {"n": {}, "a": {}}
	var refresh := func():
		shown.text = "Nama anda: [b]%s %s[/b]" % [_names["nama"][p["n"]], _names["haiwan"][p["a"]]]
		for g: String in btns:
			for i: int in btns[g]:
				UI.style_choice(btns[g][i], "sah" if i == p[g] else "")
	body.add_child(shown)
	var sides := HFlowContainer.new()  # side by side; one under the other on a narrow screen
	sides.alignment = FlowContainer.ALIGNMENT_CENTER
	sides.add_theme_constant_override("h_separation", 28)
	sides.add_theme_constant_override("v_separation", 10)
	body.add_child(sides)
	for g: String in btns:
		var col := VBoxContainer.new()
		col.add_child(_lbl("Nama pertama:" if g == "n" else "Haiwan:"))
		var grid := GridContainer.new()
		grid.columns = 3
		col.add_child(grid)
		var list: Array = _names["nama" if g == "n" else "haiwan"]
		for i: int in (_fitting() if g == "n" else range(list.size())):
			var b := UI.button(str(list[i]), "primary")
			b.custom_minimum_size = Vector2(112, 48)
			b.pressed.connect(func():
				p[g] = i
				refresh.call())
			btns[g][i] = b
			grid.add_child(b)
		sides.add_child(col)
	refresh.call()
	await UI.panel({"title": "Pilih Nama", "body": body, "wide": true, "buttons": [{"label": "Siap", "value": true, "kind": "sah"}]})
	State.set_v("net_profil", p)
	State.save_soon()


## 4-picture picker. Returns Array of 4 indexes, or null when cancelled. code = pictures already filled in (after a wrong try).
func _code_picker(code: Array = []) -> Variant:
	while true:
		var body := VBoxContainer.new()
		body.add_theme_constant_override("separation", 10)
		body.add_child(_rich("Tekan 4 gambar yang kawan anda beritahu:"))
		var top := HBoxContainer.new()
		top.alignment = BoxContainer.ALIGNMENT_CENTER
		top.add_theme_constant_override("separation", 16)
		body.add_child(top)
		var slots := HBoxContainer.new()
		slots.add_theme_constant_override("separation", 12)
		top.add_child(slots)
		var redraw := func():
			for c in slots.get_children():
				c.queue_free()
			for i in NetClient.CODE_LEN:
				slots.add_child(_pic(code[i] if i < code.size() else -1, 56))
		redraw.call()
		top.add_child(UI.button("Padam", "ghost", func():
			if not code.is_empty():
				code.pop_back()
				redraw.call()))
		var grid := HFlowContainer.new()  # one row of 8 on a phone, wraps on narrower screens
		grid.alignment = FlowContainer.ALIGNMENT_CENTER
		grid.add_theme_constant_override("h_separation", 6)
		grid.add_theme_constant_override("v_separation", 8)
		for i in NetClient.PICTURES.size():
			var cell := VBoxContainer.new()
			var b := Button.new()
			b.theme_type_variation = "ChoiceBtn"
			b.focus_mode = Control.FOCUS_NONE
			b.custom_minimum_size = Vector2(80, 80)
			var icon := _pic(i, 60)
			icon.position = Vector2(10, 10)
			b.add_child(icon)
			b.pressed.connect(func():
				AudioBus.sfx("klik")
				if code.size() < NetClient.CODE_LEN:
					code.append(i)
					redraw.call())
			cell.add_child(b)
			cell.add_child(_lbl(NetClient.PICTURES[i]))
			grid.add_child(cell)
		body.add_child(grid)
		var r = await UI.panel({"title": "Masuk Bilik", "body": body, "wide": true, "buttons": [
			{"label": "Masuk", "value": "ok", "kind": "sah"}, {"label": "Batal", "value": "batal", "kind": "ghost"}]})
		if r != "ok":
			return null
		if code.size() == NetClient.CODE_LEN:
			return code
		UI.toast("Pilih 4 gambar dahulu.", "batal")
	return null


## Pick the pictures and join; after a wrong code the picker comes back with them still filled in. false = went back.
func _join_by_code() -> bool:
	var code: Variant = []
	while true:
		code = await _code_picker(code)
		if code == null:
			return false
		if await _connect("join", code) != "tiada_bilik":
			return true
	return false


## Connect behind a waiting screen, then start the session (and the game, when called from the title screen).
## Returns "" when in the room, or the reason why not.
func _connect(mode: String, code: Array) -> String:
	if _joining or Game.net:
		return "batal"
	_joining = true
	var why := ""
	while true:
		var client := NetClient.new()
		add_child(client)
		_client = client
		var pr := _profile()
		client.open_room(str(_servers[_server_i]["url"]), mode, code, {"n": pr["n"], "a": pr["a"], "look": RP.reg["kedai"].wire_look()})
		why = await _wait_for(client)
		if why == "":
			_last_code = client.room_code
			_start_session(client)
			break
		client.queue_free()
		if why == "batal":
			break
		if why == "tiada_bilik":
			UI.toast(_error_text(why), "batal")
			break
		var again: Variant = await UI.panel({"title": "Main Bersama", "body": _error_text(why), "buttons": [
			{"label": "Main Sendiri" if not Game.started else "Tutup", "value": "sendiri", "kind": "ghost"},
			{"label": "Cuba Lagi", "value": "lagi", "kind": "gold"}]})
		if again != "lagi":
			if again == "sendiri" and not Game.started:
				get_node("../Hud")._start()
			break
	_joining = false
	if why == "" and mode == "create":
		await _show_code(_last_code)
	return why


## The waiting screen. Returns "" once joined, else the error code ("batal" when the child pressed Batal).
func _wait_for(client: NetClient) -> String:
	var out := []
	var body := _rich("Sedang masuk bilik...")
	body.custom_minimum_size.y = 56.0  # the longer message needs two lines and a panel does not grow
	var tick := Timer.new()
	tick.wait_time = 0.5
	tick.autostart = true
	tick.timeout.connect(func():
		if client.waited() > SLOW_AFTER:
			body.text = "Server sedang bangun. Ini boleh ambil masa seminit.\nTunggu ya... %d saat" % int(client.waited()))
	body.add_child(tick)
	client.result.connect(func(ok: bool, code: String):
		out.append("" if ok else code)
		UI.panel_close("siap"))
	if await UI.panel({"title": "Main Bersama", "body": body, "closable": false,
			"buttons": [{"label": "Batal", "value": "batal", "kind": "ghost"}]}) == "batal" and out.is_empty():
		client.cancel()
	return out[0]


func _error_text(code: String) -> String:
	return {"tiada_sambungan": "Tidak dapat sambung ke server. Semak internet, kemudian cuba lagi.", "tiada_bilik": "Bilik itu tidak dijumpai. Semak gambar.",
		"bilik_penuh": "Bilik sudah penuh (10 orang).", "pelan": "Terlalu banyak cubaan. Tunggu beberapa minit, kemudian cuba lagi.",
		"pelayan_penuh": "Server sibuk. Tunggu seminit, kemudian cuba lagi."}.get(code, "Ada masalah. Cuba lagi.")


func _show_code(code: Array) -> void:
	var body := VBoxContainer.new()
	body.add_theme_constant_override("separation", 10)
	body.add_child(_rich("Beritahu kawan 4 gambar ini untuk Masuk Bilik:"))
	body.add_child(_code_row(code, 72))
	await UI.panel({"title": "Bilik Anda", "body": body, "buttons": [{"label": "Faham", "value": true, "kind": "sah"}]})


# ------------------------------------------------------------------ session

func _start_session(client: NetClient) -> void:
	_remotes = NetRemotes.new()
	_remotes.name = "Remotes"
	add_child(_remotes)
	_row = HBoxContainer.new()
	_row.add_theme_constant_override("separation", 8)
	_chip = UI.button("", "primary", _open_menu)
	var in_chip := HBoxContainer.new()
	in_chip.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT, Control.PRESET_MODE_MINSIZE, 10)
	in_chip.mouse_filter = Control.MOUSE_FILTER_IGNORE
	in_chip.add_theme_constant_override("separation", 10)
	_chip.add_child(in_chip)
	_pics = HBoxContainer.new()
	_pics.mouse_filter = Control.MOUSE_FILTER_IGNORE
	in_chip.add_child(_pics)
	_count = _lbl("", "LabelOnDark")
	_count.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	in_chip.add_child(_count)
	for i in client.room_code:
		var back := PanelContainer.new()  # the pictures are drawn for a light background
		back.theme_type_variation = "ChoiceBtn"
		var sb := StyleBoxFlat.new()
		sb.bg_color = Color("#F4EFE4")
		sb.set_corner_radius_all(6)
		sb.set_content_margin_all(3)
		back.add_theme_stylebox_override("panel", sb)
		back.mouse_filter = Control.MOUSE_FILTER_IGNORE
		back.add_child(_pic(int(i), 26))
		back.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		_pics.add_child(back)
	_row.add_child(_chip)
	_chat_btn = UI.button("Sembang", "sah", _toggle_chat)
	_row.add_child(_chat_btn)
	UI.add_to("top_left", _row)
	client.peers_changed.connect(_draw_chip)
	_draw_chip()
	if not Game.started:
		get_node("../Hud")._start()
		NetClient.settle(NetClient.start_spots(), PI)


func _draw_chip() -> void:
	if not is_instance_valid(_chip) or Game.net == null:
		return
	_count.text = "%d orang" % (Game.net.peers().size() + 1) if Game.net.joined else "Sambung..."
	_chip.custom_minimum_size.x = 4 * 32 + 3 * 4 + 30 + _count.get_theme_font("font").get_string_size(_count.text, HORIZONTAL_ALIGNMENT_LEFT, -1, _count.get_theme_font_size("font_size")).x


func _process(_dt: float) -> void:
	if is_instance_valid(_chat_btn) and is_instance_valid(_remotes):
		_chat_btn.disabled = _remotes.chat_wait() > 0.0 or not Game.net or not Game.net.joined


func _on_left(d: Dictionary) -> void:
	for c: Variant in [_remotes, _row, _popup, _client]:
		if is_instance_valid(c):
			c.queue_free()
	_remotes = null
	if d.get("lost", false):
		await _offer_back()
	await _calm()
	if not Game.net and not _joining:
		Bus.emit_event("net_alone", {})  # the story may go on (cerita.gd)


## Until the child has nothing open and is free to walk.
func _calm() -> void:
	while UI.modal_open or Game.interact.busy or Game.player.frozen:
		await get_tree().create_timer(0.5).timeout


## The connection stayed away too long. Ask when the child has nothing else open.
func _offer_back() -> void:
	UI.toast("Terputus daripada bilik.", "batal")
	await _calm()
	if Game.net or _joining:
		return
	if await UI.panel({"title": "Terputus daripada bilik", "body": "Masuk semula ke bilik yang sama?", "buttons": [
			{"label": "Main Sendiri", "value": false, "kind": "ghost"}, {"label": "Cuba Lagi", "value": true, "kind": "gold"}]}) == true:
		await _connect("join", _last_code)


func _players_panel() -> void:
	_busy = true
	var body := VBoxContainer.new()
	body.add_theme_constant_override("separation", 8)
	body.add_child(_rich("Bilik anda (beritahu kawan 4 gambar ini):"))
	body.add_child(_code_row(Game.net.room_code, 48))
	var list := VBoxContainer.new()
	list.add_theme_constant_override("separation", 8)
	body.add_child(list)
	var client: NetClient = Game.net
	var fill := func():
		for c in list.get_children():
			list.remove_child(c)
			c.queue_free()
		if Game.net != client:  # the connection was lost while the list was open
			UI.panel_close(true)
			return
		list.add_child(_rich("Pemain: [b]%s[/b] (anda)" % client.my_name()))
		for pid: String in client.peers():
			var row := HBoxContainer.new()
			var l := _lbl(str(client.peers()[pid]["name"]))
			l.horizontal_alignment = HORIZONTAL_ALIGNMENT_LEFT
			l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			row.add_child(l)
			var mb := UI.button("Dengar" if _remotes.muted.has(pid) else "Senyapkan", "ghost")
			mb.pressed.connect(func():
				if not _remotes.muted.erase(pid):
					_remotes.muted[pid] = true
				mb.text = "Dengar" if _remotes.muted.has(pid) else "Senyapkan")
			row.add_child(mb)
			list.add_child(row)
		if client.peers().is_empty():
			list.add_child(_rich("Belum ada kawan lain dalam bilik."))
	fill.call()
	client.peers_changed.connect(fill)
	Bus.on("net_left", fill)
	var r = await UI.panel({"title": "Pemain", "body": body, "buttons": [
		{"label": "Keluar Bilik", "value": "keluar", "kind": "ghost"}, {"label": "Tutup", "value": true, "kind": "sah"}]})
	Bus.off("net_left", fill)
	if is_instance_valid(client):
		client.peers_changed.disconnect(fill)
		if str(r) == "keluar" and Game.net == client:
			client.leave()
	_busy = false


# ------------------------------------------------------------------ quick chat + emotes

func _toggle_chat() -> void:
	if is_instance_valid(_popup):
		_popup.queue_free()
		return
	if Game.net == null or _remotes == null:
		return
	var back := Control.new()  # a tap anywhere else closes it
	back.set_anchors_preset(Control.PRESET_FULL_RECT)
	back.gui_input.connect(func(e: InputEvent):
		if (e is InputEventMouseButton or e is InputEventScreenTouch) and e.pressed:
			_close_popup())
	var pn := PanelContainer.new()
	pn.theme_type_variation = "ModalPanel"
	back.add_child(pn)
	var edge := MarginContainer.new()
	for side in ["left", "right", "top", "bottom"]:
		edge.add_theme_constant_override("margin_" + side, 12)
	pn.add_child(edge)
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 8)
	edge.add_child(col)
	var vp := UI.viewport_size()
	var scroll := ScrollContainer.new()
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	col.add_child(scroll)
	var grid := GridContainer.new()
	grid.columns = 4 if vp.x > 760.0 else (3 if vp.x > 560.0 else 2)
	grid.add_theme_constant_override("h_separation", 6)
	grid.add_theme_constant_override("v_separation", 6)
	scroll.add_child(grid)
	for p: Dictionary in _phrases:
		var b := UI.button(str(p["text"]), "primary", func():
			_remotes.send_chat(str(p["id"]))
			_close_popup())
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		grid.add_child(b)
	var emo := HBoxContainer.new()
	emo.add_theme_constant_override("separation", 6)
	for e in [["wave", "Lambai"], ["clap", "Tepuk"]]:
		var b := UI.button(e[1], "gold", func():
			_remotes.send_emote(e[0])
			_close_popup())
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		emo.add_child(b)
	emo.add_child(UI.button("Tutup", "ghost", _close_popup))
	col.add_child(emo)
	UI.root.add_child(back)
	_popup = back
	scroll.custom_minimum_size = Vector2(grid.get_combined_minimum_size().x, minf(grid.get_combined_minimum_size().y, vp.y - 130.0))
	pn.reset_size()
	pn.position = ((vp - pn.size) / 2.0).max(Vector2(4, 4))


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


func _lbl(t: String, kind := "LabelBold") -> Label:
	var l := Label.new()
	l.text = t
	l.theme_type_variation = kind
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	return l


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
		cell.add_child(_lbl(NetClient.PICTURES[int(i)]))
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
				var m: PackedVector2Array = []  # crescent: the outer edge one way, the bite back
				for i in 25:
					var a := lerpf(0.75, TAU - 0.75, i / 24.0)
					m.append(o + Vector2(.54, .5) * s + Vector2(cos(a), sin(a)) * .4 * s)
				var c := Vector2(.54 + .4 * cos(.75), .5)
				for i in range(1, 24):
					var a := lerpf(-PI / 2.0, -PI * 1.5, i / 24.0)
					m.append(o + c * s + Vector2(cos(a) * .4, sin(a) * .4 * sin(.75)) * s)
				draw_colored_polygon(m, gold)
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
