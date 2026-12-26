class_name NetClient
extends Node
## Multiplayer client (G-007). One WebSocket (JSON text frames) to the relay in server/index.js.
## Not an autoload: features/net/lobby.gd creates one, awaits `open_room()`, and on success `Game.net` points to it.
##
## Public API (what other agents use, always behind `if Game.net:`):
##   Game.net.broadcast(event: String, data: Dictionary)   send to the OTHER players (never echoed back)
##   Game.net.peers() -> Dictionary       id -> {name, n, a, look, pos: Vector3 or null, yaw, anim, v, seen} (the other players)
##   Game.net.my_id, .is_host, .host_id, .room_code (Array of 4 picture indexes), .PICTURES
##   NetClient.settle() / free_spot() / hold_spot()  a standing place no friend is on (works offline too)
##   Bus.on("net_<event>", func(d): d = {from: peer id, data: Dictionary})
##   Bus events also: net_joined, net_left {lost}, net_peer_join {id, quiet}, net_peer_leave {id, name, quiet}, net_host {id},
##   net_lost / net_back (the connection dropped and is being retried; Game.net stays set), net_sapu_all {ids}
## A connection that drops is rejoined by itself for REJOIN_FOR seconds, taking the same place in the room.
## A "sync" every few seconds brings the full truth from the server, so whatever a hidden tab missed heals itself.
## Events/payloads are validated by the server (see server/README.md); free text is impossible.

signal result(ok: bool, code: String)  # emitted once after open_room(): joined, or failed with an error code
signal peers_changed

enum {OFF, OPENING, JOINED, LOST}

const CODE_LEN := 4  # keep in sync with server/index.js CODE_LEN
const PICTURES := ["kucing", "bulan", "padi", "bintang", "layang", "perahu", "buku", "lampu"]
const CONNECT_FOR := 60.0   # a sleeping free server needs up to a minute
const REJOIN_FOR := 60.0
const RETRY_EVERY := 2.0
const ATTEMPT_FOR := 25.0   # one connection attempt; then a fresh one (a dead network never reports back)
const REATTEMPT_FOR := 8.0  # the same when rejoining: the server is known to be awake
const SYNC_EVERY := 10.0
const SYNC_WAIT := 8.0      # no answer at all for this long: the connection is gone
const SPOT_R := 0.7         # a friend standing within this many metres has the place
# Built-in copies in case the web export did not include net/*.json (see report: add "net/*.json" to include_filter).
const _DEF_NAMES := {"nama": ["Aiman", "Aisyah", "Hafiz", "Nurul", "Danish", "Irfan", "Sofea", "Amir", "Alya", "Zikri", "Balqis", "Haikal"],
	"haiwan": ["Kancil", "Arnab", "Helang", "Harimau", "Penyu", "Murai", "Kura-kura", "Pelanduk"], "perempuan": [1, 3, 6, 8, 10]}

var my_id := ""
var host_id := ""
var is_host: bool:
	get: return host_id != "" and host_id == my_id
var room_code: Array = []
var url := ""
var joined: bool:
	get: return _state == JOINED

var _ws := WebSocketPeer.new()
var _state := OFF
var _key := ""                  # our place in the room, for taking it back after a drop
var _sent_first := false
var _first_msg: Dictionary = {}
var _t_state := 0.0             # when OPENING / LOST began
var _t_try := 0.0               # when the current attempt began
var _t_retry := 0.0             # next attempt not before this
var _t_sync := 0.0              # next sync
var _asked := 0.0               # a sync is unanswered since then (0 = none)
var _last_frame := 0.0
var _skip_until := 0.0          # back from a hidden tab: ignore the stale pile until the sync arrives
var _peers: Dictionary = {}
var _profile: Dictionary = {}
var _names: Dictionary = {}


## Read a res://net/*.json file (list/dict), or `fallback` when the export left it out.
static func load_json(path: String, fallback: Variant) -> Variant:
	if FileAccess.file_exists(path):
		var v: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
		if v != null:
			return v
	return fallback


## profile = {n: name index, a: animal index, look: Dictionary (kedai.wire_look)}. mode "create" or "join" (code = 4 pictures).
## Await `result`; connect failures give code "tiada_sambungan".
func open_room(p_url: String, mode: String, code: Array, profile: Dictionary) -> void:
	url = p_url
	_names = load_json("res://net/names.json", _DEF_NAMES)
	_profile = profile
	_first_msg = {"t": mode}
	_first_msg.merge(profile)
	if mode == "join":
		_first_msg["code"] = code
	else:  # the room starts at our own time
		_first_msg["hour"] = snappedf(Clock.hour, 0.001)
		_first_msg["day"] = Clock.day
	_state = OPENING
	_t_state = _now()
	_last_frame = _now()
	_connect()


## Seconds spent trying so far (the waiting screen explains a slow server).
func waited() -> float:
	return _now() - _t_state


func cancel() -> void:
	if _state == OPENING:
		_finish("batal")


func broadcast(event: String, data: Dictionary) -> void:
	if _state != JOINED:
		return
	if event == "look":
		_profile["look"] = data
	if _ws.get_ready_state() == WebSocketPeer.STATE_OPEN:
		_ws.send_text(JSON.stringify({"t": "ev", "e": event, "d": data}))


func peers() -> Dictionary:
	return _peers


## Tell the server we are leaving, then drop everything. Safe to call twice.
func leave() -> void:
	if _ws.get_ready_state() == WebSocketPeer.STATE_OPEN:
		_ws.send_text(JSON.stringify({"t": "leave"}))
	_finish("")


func display_name(n: int, a: int) -> String:
	var nama: Array = _names.get("nama", [])
	var haiwan: Array = _names.get("haiwan", [])
	return "%s %s" % [nama[n] if n < nama.size() else "Kawan", haiwan[a] if a < haiwan.size() else ""]


## Our own name as friends see it (with a number when someone who joined earlier has the same one).
func my_name() -> String:
	return _numbered(my_id, int(_profile["n"]), int(_profile["a"]))


# ---------------------------------------------------------------- standing places

## Joined before us? (ids are "p" + a base-36 counter)
static func _older(a: String, b: String) -> bool:
	return a.length() < b.length() or (a.length() == b.length() and a < b)


## Ids of friends standing on p. Someone walking or riding past does not count.
static func friends_at(p: Vector3) -> Array:
	if not Game.net:
		return []
	var out: Array = []
	for pid: String in Game.net.peers():
		var f: Dictionary = Game.net.peers()[pid]
		if f["pos"] != null and not f["anim"] in ["walk", "run"] and Vector2(f["pos"].x - p.x, f["pos"].z - p.z).length() < SPOT_R:
			out.append(pid)
	return out


## Index of the free place nearest to spots[want] (that one itself when free). skip = pass over this many free ones.
## The first `main` places win over the rest, however near (0 = all equal). `want` when every place is taken.
static func free_spot(spots: Array, want: int, skip: int = 0, main: int = 0) -> int:
	var order := range(spots.size())
	var from: Vector3 = spots[want]
	order.sort_custom(func(a: int, b: int):
		if main > 0 and (a < main) != (b < main):
			return a < main
		return from.distance_squared_to(spots[a]) < from.distance_squared_to(spots[b]))
	for i: int in order:
		if friends_at(spots[i]).is_empty():
			if skip == 0:
				return i
			skip -= 1
	return want


## Children who pick the same place in the same instant only see each other a moment later. Whoever joined the room first
## keeps it; each of the others gets a different free one through move.call(index). Ends after 4 s or when still() is false.
static func hold_spot(spots: Array, i: int, still: Callable, move: Callable, main: int = 0) -> void:
	var t := 0.0
	while Game.net and t < 4.0:
		await Game.get_tree().create_timer(0.3).timeout
		t += 0.3
		if not Game.net or not still.call():
			return
		var before: Array = friends_at(spots[i]).filter(func(pid: String): return _older(pid, Game.net.my_id))
		if before.is_empty():
			continue
		var j := free_spot(spots, i, before.size() - 1, main)
		if j == i:
			return
		i = j
		move.call(i)


## Put the player on a free one of these places (spots[0] when alone), and keep friends who land there together apart.
static func settle(spots: Array, yaw: float) -> void:
	var at := [free_spot(spots, 0)]
	var go := func(i: int):
		at[0] = i
		Game.player.teleport(spots[i], yaw)
	go.call(at[0])
	hold_spot(spots, at[0], func(): return Game.player.global_position.distance_to(spots[at[0]]) < 0.6, go)


## p, then places around it that are not inside a wall.
static func around(p: Vector3) -> Array:
	var out: Array = [p]
	for ring: float in [1.2, 2.4]:
		for k in 8:
			var off := Vector3(ring, 0, 0).rotated(Vector3.UP, k * PI / 4.0)
			if not Game.player.test_move(Transform3D(Basis.IDENTITY, p + Vector3(0, 0.2, 0)), off):
				out.append(p + off)
	return out


## Where players appear: the yard in front of the house, one place each.
static func start_spots() -> Array:
	var out: Array = []
	var s: Vector2 = Map.POINTS["spawn"]
	for o: Vector2 in [Vector2(0, 0), Vector2(-1.6, 0), Vector2(1.6, 0), Vector2(0, -1.6), Vector2(-1.6, -1.6), Vector2(1.6, -1.6),
			Vector2(-3.2, 0), Vector2(-3.2, -1.6), Vector2(3.2, -1.6), Vector2(0, -3.2), Vector2(-1.6, -3.2), Vector2(1.6, -3.2)]:
		var p := s + o
		out.append(Map.v3(p, (Game.world.ground_at(p.x, p.y) if Game.world else 0.0) + 0.3))
	return out


# ---------------------------------------------------------------- connection

func _connect() -> void:
	_ws = WebSocketPeer.new()  # a fresh one each time: the old socket may hang on a dead network
	_ws.inbound_buffer_size = 1 << 18
	_sent_first = false
	_t_try = _now()
	if _ws.connect_to_url(url) != OK:
		_ws = WebSocketPeer.new()  # reads as closed: _process retries


func _process(_dt: float) -> void:
	if _state == OFF:
		return
	var now := _now()
	var gap := now - _last_frame
	_last_frame = now
	if gap > 2.0 and _state != JOINED:  # hidden time does not use up the waiting time
		_t_state += gap
	_ws.poll()
	var st := _ws.get_ready_state()
	if _state == JOINED:
		if st == WebSocketPeer.STATE_OPEN and (gap > 2.0 or now >= _t_sync):
			if gap > 2.0:  # the tab was hidden
				_skip_until = now + 3.0
			_t_sync = now + SYNC_EVERY
			_asked = now
			_ws.send_text(JSON.stringify({"t": "sync"}))
		if st == WebSocketPeer.STATE_CLOSED or (_asked > 0.0 and now - _asked > SYNC_WAIT):
			_lose()
			return
	if st == WebSocketPeer.STATE_OPEN:
		if not _sent_first:
			_sent_first = true
			_ws.send_text(JSON.stringify(_first_msg))
		while _state != OFF and _ws.get_available_packet_count() > 0:
			_on_message(_ws.get_packet().get_string_from_utf8())
	if _state == OPENING or _state == LOST:
		if now - _t_state > (CONNECT_FOR if _state == OPENING else REJOIN_FOR):
			_finish("tiada_sambungan")
		elif (st == WebSocketPeer.STATE_CLOSED and now >= _t_try + RETRY_EVERY and now >= _t_retry) or now - _t_try > (ATTEMPT_FOR if _state == OPENING else REATTEMPT_FOR):
			_connect()


## The connection died: keep the room and our place, and keep trying.
func _lose() -> void:
	_state = LOST
	_t_state = _now()
	_asked = 0.0
	# again + time: if the server restarted and forgot the room, the first one back opens it again
	_first_msg = {"t": "join", "code": room_code, "key": _key, "again": true, "hour": snappedf(Clock.hour, 0.001), "day": Clock.day}
	_first_msg.merge(_profile)
	_connect()
	Bus.emit_event("net_lost", {})


func _on_message(text: String) -> void:
	var m: Variant = JSON.parse_string(text)
	if not (m is Dictionary):
		return
	_asked = 0.0  # anything from the server means we are connected
	var t := str(m.get("t", ""))
	if t != "sync" and t != "joined" and _now() < _skip_until:
		return
	match t:
		"joined":
			var back := _state == LOST
			my_id = str(m["id"])
			_key = str(m.get("key", ""))
			room_code = m["code"]
			_state = JOINED
			_t_sync = _now() + SYNC_EVERY
			Game.net = self
			State.room_enter()
			_apply(m, not back)
			Bus.emit_event("net_back" if back else "net_joined", {})
			if not back:
				result.emit(true, "")
		"sync":
			_skip_until = 0.0
			_apply(m, false)
		"peer_join":
			_add_peer(str(m["id"]), m["p"])
			_changed()
			Bus.emit_event("net_peer_join", {"id": str(m["id"]), "quiet": false})
		"peer_leave":
			_drop_peer(str(m["id"]), false)
			_changed()
		"host":
			host_id = str(m["id"])
			_changed()
			Bus.emit_event("net_host", {"id": host_id})
		"ev":
			var ev := str(m.get("e", ""))
			var from := str(m.get("from", ""))
			var d: Dictionary = m.get("d", {})
			if _peers.has(from):
				if ev == "pos":
					_place(_peers[from], d)
				elif ev == "look":
					_peers[from]["look"] = d
			Bus.emit_event("net_" + ev, {"from": from, "data": d})
		"error":
			var code := str(m.get("code", "tidak_sah"))
			if _state == OPENING:
				_finish(code)
			elif _state == LOST:
				if code == "pelan" or code == "bilik_penuh":  # bilik_penuh: the server still holds our dead socket
					_t_retry = _now() + 5.0
					_ws.close()
				else:
					_finish(code)
			elif code != "pelan":
				push_error("relay refused a message: %s" % code)  # a payload the server does not know: never hide it


## Take over the server's full list of who is here and where (joined / sync).
func _apply(m: Dictionary, first: bool) -> void:
	host_id = str(m["host"])
	for pid: String in _peers.keys():
		if not m["peers"].has(pid) or pid == my_id:
			_drop_peer(pid, true)
	for pid: String in m["peers"]:
		if _peers.has(pid):
			if _peers[pid]["look"].hash() != m["peers"][pid]["look"].hash():
				_peers[pid]["look"] = m["peers"][pid]["look"]
				Bus.emit_event("net_look", {"from": pid, "data": _peers[pid]["look"]})
		else:
			_add_peer(pid, m["peers"][pid])
			Bus.emit_event("net_peer_join", {"id": pid, "quiet": true})
	if m.get("start") is Dictionary:
		Clock.room_start(m["start"])
	elif first:
		Clock.room_start({"hour": Clock.hour, "day": Clock.day})  # an older server: no shared time, but still nobody's save
	Bus.emit_event("net_sapu_all", {"ids": m.get("sapu", [])})
	_changed()


func _add_peer(pid: String, p: Dictionary) -> void:
	_peers[pid] = {"n": int(p["n"]), "a": int(p["a"]), "look": p.get("look", {}), "name": "", "pos": null, "yaw": 0.0, "anim": "idle", "v": "", "seen": _now()}
	if p.get("d") is Dictionary:
		_place(_peers[pid], p["d"])
	_rename()


func _drop_peer(pid: String, quiet: bool) -> void:
	if _peers.has(pid):
		var nama: String = _peers[pid]["name"]
		_peers.erase(pid)
		Bus.emit_event("net_peer_leave", {"id": pid, "name": nama, "quiet": quiet})


func _place(f: Dictionary, d: Dictionary) -> void:
	f["pos"] = Vector3(float(d["x"]), float(d["y"]), float(d["z"]))
	f["yaw"] = float(d["r"])
	f["anim"] = str(d["a"])
	f["v"] = str(d.get("v", ""))
	f["seen"] = _now()


func _changed() -> void:
	_rename()
	peers_changed.emit()


func _rename() -> void:
	for pid: String in _peers:
		_peers[pid]["name"] = _numbered(pid, _peers[pid]["n"], _peers[pid]["a"])


## "Aiman Kancil", or "Aiman Kancil 2" for the second one in the room (everyone counts in joining order).
func _numbered(pid: String, n: int, a: int) -> String:
	var k := 1
	for other: String in _peers:
		if other != pid and _peers[other]["n"] == n and _peers[other]["a"] == a and _older(other, pid):
			k += 1
	if pid != my_id and my_id != "" and int(_profile["n"]) == n and int(_profile["a"]) == a and _older(my_id, pid):
		k += 1
	return display_name(n, a) + (" %d" % k if k > 1 else "")


## One exit for every way a connection can end. code "" = we left on purpose.
func _finish(code: String) -> void:
	var was := _state
	_state = OFF
	_ws.close()
	if was == OPENING:
		result.emit(false, code)
	elif was != OFF:
		_peers.clear()
		if Game.net == self:
			Game.net = null
		State.room_exit()
		Clock.room_stop()
		Bus.emit_event("net_left", {"lost": code != ""})


func _now() -> float:
	return Time.get_ticks_msec() / 1000.0
