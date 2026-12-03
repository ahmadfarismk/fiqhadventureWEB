class_name NetClient
extends Node
## Multiplayer client (G-007). One WebSocket (JSON text frames) to the relay in server/index.js.
## Not an autoload: features/net/lobby.gd creates one, awaits `open_room()`, and on success `Game.net` points to it.
##
## Public API (what other agents use, always behind `if Game.net:`):
##   Game.net.broadcast(event: String, data: Dictionary)   send to the OTHER players (never echoed back)
##   Game.net.peers() -> Dictionary                         id -> {name, n, a, look}  (the other players)
##   Game.net.my_id, .is_host, .room_code (Array of 4 picture indexes), .PICTURES
##   Bus.on("net_<event>", func(d): d = {from: peer id, data: Dictionary})
##   Bus events also: net_joined, net_left, net_peer_join {id}, net_peer_leave {id}, net_host {id}
## Events/payloads are validated by the server (see server/README.md); free text is impossible.

signal result(ok: bool, code: String)  # emitted once after open_room(): joined, or failed with an error code
signal peers_changed

const CODE_LEN := 4  # keep in sync with server/index.js CODE_LEN
const PICTURES := ["kucing", "bulan", "padi", "bintang", "layang", "perahu", "buku", "lampu"]
const CONNECT_TIMEOUT := 12.0
const CLOCK_EVERY := 60.0   # host re-sends the world clock this often (real seconds)
const COLOR_KEYS := ["skin", "baju", "seluar", "kain", "kopiah", "tudung", "hair"]
const ID_KEYS := ["hair_style", "rambut", "tudung_style", "aksesori"]
# Built-in copies in case the web export did not include net/*.json (see report: add "net/*.json" to include_filter).
const _DEF_NAMES := {"nama": ["Aiman", "Aisyah", "Hafiz", "Nurul", "Danish", "Irfan", "Sofea", "Amir", "Alya", "Zikri", "Balqis", "Haikal"],
	"haiwan": ["Kancil", "Arnab", "Helang", "Harimau", "Penyu", "Murai", "Kura-kura", "Pelanduk"]}

var my_id := ""
var is_host := false
var room_code: Array = []
var url := ""
var joined := false

var _ws := WebSocketPeer.new()
var _opening := false
var _sent_first := false
var _first_msg: Dictionary = {}
var _waited := 0.0
var _peers: Dictionary = {}     # id -> {n, a, look, name}
var _clock_timer := 0.0
var _names: Dictionary = {}


## Read a res://net/*.json file (list/dict), or `fallback` when the export left it out.
static func load_json(path: String, fallback: Variant) -> Variant:
	if FileAccess.file_exists(path):
		var v: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
		if v != null:
			return v
	return fallback


## profile = {n: name index, a: animal index, look: Dictionary}. mode "create" or "join" (code = 4 picture indexes).
## Await `result`; connect failures give code "tiada_sambungan".
func open_room(p_url: String, mode: String, code: Array, profile: Dictionary) -> void:
	url = p_url
	_names = load_json("res://net/names.json", _DEF_NAMES)
	_first_msg = {"t": mode, "n": profile["n"], "a": profile["a"], "look": wire_look(profile["look"])}
	if mode == "join":
		_first_msg["code"] = code
	if _ws.connect_to_url(url) != OK:
		result.emit.call_deferred(false, "tiada_sambungan")
		return
	_opening = true
	_waited = 0.0


func broadcast(event: String, data: Dictionary) -> void:
	if joined and _ws.get_ready_state() == WebSocketPeer.STATE_OPEN:
		_ws.send_text(JSON.stringify({"t": "ev", "e": event, "d": data}))


func peers() -> Dictionary:
	return _peers


## Tell the server we are leaving, then drop everything. Safe to call twice.
func leave() -> void:
	if _ws.get_ready_state() == WebSocketPeer.STATE_OPEN:
		_ws.send_text(JSON.stringify({"t": "leave"}))
		_ws.close()
	_finish("")


func display_name(n: int, a: int) -> String:
	var nama: Array = _names.get("nama", [])
	var haiwan: Array = _names.get("haiwan", [])
	return "%s %s" % [nama[n] if n < nama.size() else "Kawan", haiwan[a] if a < haiwan.size() else ""]


## Avatar look (Colors allowed) -> the hex-string form the server accepts.
static func wire_look(look: Dictionary) -> Dictionary:
	var out := {"gender": str(look.get("gender", "L")), "age": str(look.get("age", "kanak"))}
	for k: String in COLOR_KEYS:
		var v: Variant = look.get(k)
		if v is Color:
			out[k] = "#" + (v as Color).to_html(false)
		elif v is String and (v as String).length() == 7 and (v as String).begins_with("#"):
			out[k] = v
		elif look.has(k) and v == null:
			out[k] = null
	for k: String in ID_KEYS:
		var v: Variant = look.get(k)
		if v is String and not (v as String).is_empty():
			out[k] = v
	return out


func _process(dt: float) -> void:
	if not _opening and not joined:
		return
	_ws.poll()
	var st := _ws.get_ready_state()
	if st == WebSocketPeer.STATE_OPEN:
		if not _sent_first:
			_sent_first = true
			_ws.send_text(JSON.stringify(_first_msg))
		while _ws.get_available_packet_count() > 0:
			_on_message(_ws.get_packet().get_string_from_utf8())
	elif st == WebSocketPeer.STATE_CLOSED:
		_finish("tiada_sambungan")
		return
	if _opening:
		_waited += dt
		if _waited > CONNECT_TIMEOUT:
			_ws.close()
			_finish("tiada_sambungan")
	elif joined and is_host:
		_clock_timer += dt
		if _clock_timer >= CLOCK_EVERY:
			_send_clock()


func _on_message(text: String) -> void:
	var m: Variant = JSON.parse_string(text)
	if not (m is Dictionary):
		return
	match str(m.get("t", "")):
		"joined":
			my_id = str(m["id"])
			room_code = m["code"]
			is_host = str(m["host"]) == my_id
			_peers.clear()
			for id: String in m["peers"]:
				_add_peer(id, m["peers"][id])
			joined = true
			_opening = false
			Game.net = self
			if m.get("clock") is Dictionary and not is_host:
				_apply_clock(m["clock"])
			result.emit(true, "")
			Bus.emit_event("net_joined", {})
		"peer_join":
			_add_peer(str(m["id"]), m["p"])
			peers_changed.emit()
			Bus.emit_event("net_peer_join", {"id": str(m["id"])})
			if is_host:
				_send_clock()  # new player: send the world clock right away
		"peer_leave":
			_peers.erase(str(m["id"]))
			peers_changed.emit()
			Bus.emit_event("net_peer_leave", {"id": str(m["id"])})
		"host":
			is_host = str(m["id"]) == my_id
			Bus.emit_event("net_host", {"id": str(m["id"])})
		"ev":
			var ev := str(m.get("e", ""))
			var d: Dictionary = m.get("d", {})
			if ev == "clock":
				_apply_clock(d)
			Bus.emit_event("net_" + ev, {"from": str(m.get("from", "")), "data": d})
		"error":
			var code := str(m.get("code", "tidak_sah"))
			if _opening:
				_ws.close()
				_finish(code)
			elif code == "pelan":
				UI.toast("Pelan-pelan ya, tunggu sekejap.", "info")


func _add_peer(id: String, p: Dictionary) -> void:
	_peers[id] = {"n": int(p["n"]), "a": int(p["a"]), "look": p.get("look", {}), "name": display_name(int(p["n"]), int(p["a"]))}


func _send_clock() -> void:
	_clock_timer = 0.0
	broadcast("clock", {"hour": Clock.hour, "day": Clock.day})


## Follow the host's clock. Only jump when we drift > ~2 minutes, so clock_minute events are not replayed needlessly.
func _apply_clock(d: Dictionary) -> void:
	if is_host or not Clock.running:
		return
	var h := float(d.get("hour", Clock.hour))
	var day := int(d.get("day", Clock.day))
	if day != Clock.day or absf(h - Clock.hour) > 0.035:
		Clock.set_hour(h, day)


## One exit for every way a connection can end.
func _finish(code: String) -> void:
	var was_joined := joined
	var was_opening := _opening
	joined = false
	_opening = false
	_peers.clear()
	if Game.net == self:
		Game.net = null
	if was_opening:
		result.emit(false, code if code != "" else "tiada_sambungan")
	if was_joined:
		Bus.emit_event("net_left", {"lost": code != ""})
	if was_joined or was_opening:
		set_process(false)
