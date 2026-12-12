class_name NetRemotes
extends Node
## Everything you SEE of other players while Game.net is set (G-007): one Avatar per peer with a name label,
## smooth position/yaw, their anim name, vehicle and quick-chat speech bubbles, plus our own 10 Hz position send.
## Created by lobby.gd on join and freed on leave. Muting is local only (Senyapkan hides chat + emotes).
## Friends are shown DELAY seconds late and moved evenly between the two positions around that moment.

const RP := preload("res://features/roleplay/rp_util.gd")
const SEND_EVERY := 0.1        # 10 Hz
const HEARTBEAT := 1.0         # always send at least this often so peers know we are alive
const REST_AFTER := 6.0        # no message for this long (locked phone, hidden tab) -> name shows "(rehat)"
const EMOTE_TIME := 1.4
const EMOTES := ["wave", "clap"]
const BUBBLE_TIME := 4.0
const CHAT_EVERY := 2.1        # a little over the server's limit, so what you see yourself is what friends get
const DELAY := 0.15            # a friend on an uneven connection is shown later, up to DELAY_MAX
const DELAY_MAX := 0.8
const JUMP := 8.0              # further apart than this between two messages = they were moved, not walking

var muted: Dictionary = {}     # peer id -> true
var _remotes: Dictionary = {}  # id -> {root, avatar, label, bubble, bubble_until, path: [{t, pos, yaw, anim, v}], at, anim, v, model, wheels}
var _phrases: Dictionary = {}  # phrase id -> text
var _send_acc := 0.0
var _since_send := 0.0
var _news := {"masuk": [], "keluar": []}  # names waiting for one shared notice
var _last: Dictionary = {"pos": Vector3.INF, "yaw": 0.0, "anim": "", "v": ""}
var _my_bubble: Label3D
var _my_bubble_until := 0.0
var _chat_at := -100.0
var _root3d: Node3D


func _ready() -> void:
	for p: Dictionary in NetClient.load_json("res://net/phrases.json", []):
		_phrases[str(p["id"])] = str(p["text"])
	_root3d = Node3D.new()
	_root3d.name = "RemoteAvatars"
	get_tree().current_scene.add_child(_root3d)
	for cb: Array in _events():
		Bus.on(cb[0], cb[1])
	Game.net.peers_changed.connect(_names)
	for id: String in Game.net.peers():
		_spawn(id)


func _events() -> Array:
	return [["net_pos", _on_pos], ["net_chat", _on_chat], ["net_look", _on_look], ["net_peer_join", _on_peer_join], ["net_peer_leave", _on_peer_leave]]


func _exit_tree() -> void:
	for cb: Array in _events():
		Bus.off(cb[0], cb[1])
	if is_instance_valid(_root3d):
		_root3d.queue_free()
	if is_instance_valid(_my_bubble):
		_my_bubble.queue_free()


# ------------------------------------------------------------------ sending (ours)

## Friends see it through our position messages, which carry the animation.
func send_emote(e: String) -> void:
	if Game.player == null or Game.player.frozen or UI.modal_open:
		return
	Game.player.emote(e, EMOTE_TIME)


## Seconds until the next phrase may be sent.
func chat_wait() -> float:
	return maxf(0.0, _chat_at + CHAT_EVERY - _now())


func send_chat(id: String) -> void:
	if not _phrases.has(id) or chat_wait() > 0.0 or not Game.net or not Game.net.joined:
		return
	_chat_at = _now()
	Game.net.broadcast("chat", {"id": id})
	if Game.player == null:
		return
	if _my_bubble == null:
		_my_bubble = _make_label("", 2.0, Color("#E0A03C"))
		Game.player.add_child(_my_bubble)
	_my_bubble.text = _phrases[id]
	_my_bubble.visible = true
	_my_bubble_until = _now() + BUBBLE_TIME


func _send_pos(dt: float) -> void:
	_send_acc = minf(_send_acc + dt, SEND_EVERY * 2.0)  # carry the rest over, or every message goes out a frame late
	_since_send += dt
	if _send_acc < SEND_EVERY or Game.player == null or Game.net == null:
		return
	_send_acc -= SEND_EVERY
	var pl: Player = Game.player
	var kd: Node = RP.reg.get("kenderaan")
	var now := {"pos": pl.global_position, "yaw": wrapf(pl.avatar.rotation.y, -PI, PI), "anim": str(pl.avatar.get("anim")), "v": str(kd.riding) if kd else ""}
	if now["pos"].distance_to(_last["pos"]) <= 0.02 and absf(angle_difference(now["yaw"], _last["yaw"])) <= 0.02 \
			and now["anim"] == _last["anim"] and now["v"] == _last["v"] and _since_send < HEARTBEAT:
		return
	_last = now
	_since_send = 0.0
	var d := {"x": snappedf(now["pos"].x, 0.01), "y": snappedf(now["pos"].y, 0.01), "z": snappedf(now["pos"].z, 0.01),
		"r": snappedf(now["yaw"], 0.01), "a": now["anim"], "t": Time.get_ticks_msec()}
	if now["v"] != "":
		d["v"] = now["v"]
	Game.net.broadcast("pos", d)


func _process(dt: float) -> void:
	var now := _now()
	if is_instance_valid(_my_bubble) and _my_bubble.visible and now > _my_bubble_until:
		_my_bubble.visible = false
	_send_pos(dt)
	for id: String in _remotes:
		var r: Dictionary = _remotes[id]
		var bub: Label3D = r["bubble"]
		if bub.visible and now > float(r["bubble_until"]):
			bub.visible = false
		var rest: bool = now - float(Game.net.peers()[id]["seen"]) > REST_AFTER if Game.net and Game.net.joined and Game.net.peers().has(id) else false
		if rest != r["rest"]:
			r["rest"] = rest
			_names()
		_move(r, dt)


## Play a friend's recorded path a little behind the newest message. The speed of play is nudged (never jumped) to keep that
## distance, so an uneven connection shows as a slightly quicker or slower walk instead of a jerk.
func _move(r: Dictionary, dt: float) -> void:
	var path: Array = r["path"]
	if path.is_empty():
		return
	var newest: float = path[-1]["t"]
	var target := _target(r)
	var behind := target - float(r["at"])
	r["at"] = minf(newest, target if absf(behind) > 1.5 else float(r["at"]) + dt * clampf(1.0 + 2.0 * behind, 0.8, 1.3))
	while path.size() > 2 and path[1]["t"] <= r["at"]:
		path.pop_front()
	var a: Dictionary = path[0]
	var b: Dictionary = path[-1] if path.size() < 2 else path[1]
	var f := clampf(inverse_lerp(a["t"], b["t"], r["at"]), 0.0, 1.0) if b["t"] > a["t"] else 1.0
	if a["pos"].distance_to(b["pos"]) > JUMP:
		f = 1.0
	var root: Node3D = r["root"]
	var was := root.position
	root.visible = true
	root.position = a["pos"].lerp(b["pos"], f)
	var av: Avatar = r["avatar"]
	av.rotation.y = lerp_angle(a["yaw"], b["yaw"], f)
	if b["anim"] != r["anim"]:
		r["anim"] = b["anim"]
		var wuduk: bool = str(b["anim"]).begins_with("wuduk")
		if wuduk != av.lengan_gulung:  # sleeves and hem rolled up, as on their own screen
			av.lengan_gulung = wuduk
			av.kaki_gulung = wuduk
		av.play(b["anim"])
	if b["v"] != r["v"]:
		_set_vehicle(r, b["v"])
	if r["model"] != null:
		r["model"].rotation.y = av.rotation.y
	for w: Node3D in r["wheels"]:
		w.rotation.x += minf(1.0, was.distance_to(root.position)) * 3.0


## The moment of their own clock to show now: base is the fastest a message of theirs ever came through, and delay covers
## the slowest of late.
func _target(r: Dictionary) -> float:
	return Time.get_ticks_msec() / 1000.0 - float(r["base"]) - float(r["delay"])


## The same model their own screen shows (features/roleplay/kenderaan.gd).
func _set_vehicle(r: Dictionary, vid: String) -> void:
	r["v"] = vid
	r["wheels"] = []
	if is_instance_valid(r["model"]):
		r["model"].queue_free()
	r["model"] = null
	var kd: Node = RP.reg["kenderaan"]
	r["avatar"].position.y = kd.seat_y(vid)
	if vid != "":
		r["model"] = kd.build(vid, r["wheels"])
		r["avatar"].add_sibling(r["model"])


# ------------------------------------------------------------------ peers (theirs)

func _on_peer_join(d: Dictionary) -> void:
	_spawn(str(d["id"]))
	if not d.get("quiet", false):
		_tell(str(Game.net.peers()[str(d["id"])]["name"]), "masuk")


func _on_peer_leave(d: Dictionary) -> void:
	var id := str(d["id"])
	if _remotes.has(id):
		(_remotes[id]["root"] as Node3D).queue_free()
		_remotes.erase(id)
	if not d.get("quiet", false):
		_tell(str(d["name"]), "keluar")


## One notice for friends who come or go together, or ten of them would cover the screen.
func _tell(who: String, what: String) -> void:
	_news[what].append(who)
	if _news[what].size() > 1:
		return
	await get_tree().create_timer(0.8).timeout
	var all: Array = _news[what]
	_news[what] = []
	UI.toast(("%s %s bilik." % [all[0], what]) if all.size() == 1 else "%s dan %d kawan lagi %s bilik." % [all[0], all.size() - 1, what], "info")


func _spawn(id: String) -> void:
	if _remotes.has(id) or not Game.net.peers().has(id):
		return
	var info: Dictionary = Game.net.peers()[id]
	var root := Node3D.new()
	root.visible = false  # until their first position arrives
	_root3d.add_child(root)
	var av: Avatar = Avatar.new_avatar(_dress(info["look"]))
	av.auto_props = true  # broom, book and box while they work
	root.add_child(av)
	var label := _make_label(str(info["name"]), 1.75, Color("#FFFFFF"))
	root.add_child(label)
	var bubble := _make_label("", 1.75, Color("#E0A03C"))
	bubble.offset.y = 56.0  # in screen size, so it stays clear of the name at any distance
	bubble.visible = false
	root.add_child(bubble)
	_remotes[id] = {"root": root, "avatar": av, "label": label, "bubble": bubble, "bubble_until": 0.0, "path": [], "at": 0.0, "base": 0.0, "delay": DELAY,
		"anim": "idle", "v": "", "model": null, "wheels": [], "rest": false}
	if info["pos"] != null:
		_remotes[id]["path"].append({"t": -1.0, "pos": info["pos"], "yaw": info["yaw"], "anim": info["anim"], "v": info["v"]})


func _dress(look: Dictionary) -> Dictionary:
	return RP.reg["kedai"].look_for("perempuan" if str(look.get("gender", "L")) == "P" else "lelaki", look)


func _on_look(d: Dictionary) -> void:
	if _remotes.has(str(d["from"])):
		(_remotes[str(d["from"])]["avatar"] as Avatar).apply_look(_dress(d["data"]))


func _on_pos(d: Dictionary) -> void:
	var id := str(d["from"])
	if not _remotes.has(id):
		return
	var r: Dictionary = _remotes[id]
	var p: Dictionary = d["data"]
	var path: Array = r["path"]
	var s := {"t": float(p.get("t", Time.get_ticks_msec())) / 1000.0, "pos": Vector3(float(p["x"]), float(p["y"]), float(p["z"])),
		"yaw": float(p["r"]), "anim": str(p["a"]), "v": str(p.get("v", ""))}
	if muted.has(id) and s["anim"] in EMOTES:
		s["anim"] = "idle"
	var took: float = Time.get_ticks_msec() / 1000.0 - s["t"]
	r["base"] = minf(took, float(r["base"]) + 0.0005)
	r["delay"] = clampf(maxf(took - float(r["base"]) + SEND_EVERY, float(r["delay"]) - 0.002), DELAY, DELAY_MAX)
	if path.is_empty() or path[-1]["t"] < 0.0 or s["t"] < path[-1]["t"] or s["t"] - path[-1]["t"] > HEARTBEAT * 2.0:  # first one, or their timer restarted or slept
		path.clear()
		r["base"] = took
		r["delay"] = DELAY
		r["at"] = s["t"]
	elif s["t"] - path[-1]["t"] > SEND_EVERY * 2.5 and _stood(path):  # they stood still meanwhile: start the step now, do not stretch it over the pause
		var still: Dictionary = path[-1].duplicate()
		still["t"] = s["t"] - SEND_EVERY
		path.append(still)
		r["at"] = _target(r)
	path.append(s)


## Was the friend standing at the end of this path? (a gap while walking only means that messages got lost)
func _stood(path: Array) -> bool:
	var e: Dictionary = path[-1]
	return (e["v"] == "" and not e["anim"] in ["walk", "run"]) or (path.size() > 1 and e["pos"].distance_to(path[-2]["pos"]) < 0.03)


func _on_chat(d: Dictionary) -> void:
	var id := str(d["from"])
	if not _remotes.has(id) or muted.has(id):
		return
	var text: String = _phrases.get(str(d["data"]["id"]), "")
	if text.is_empty():
		return
	var r: Dictionary = _remotes[id]
	(r["bubble"] as Label3D).text = text
	(r["bubble"] as Label3D).visible = true
	r["bubble_until"] = _now() + BUBBLE_TIME


func _names() -> void:
	for id: String in _remotes:
		if Game.net and Game.net.peers().has(id):
			_remotes[id]["label"].text = Game.net.peers()[id]["name"] + (" (rehat)" if _remotes[id]["rest"] else "")


# ------------------------------------------------------------------ helpers

## fixed_size: as easy to read across the field as from next to them.
func _make_label(text: String, height: float, color: Color) -> Label3D:
	var l := Label3D.new()
	l.text = text
	l.position = Vector3(0, height, 0)
	l.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	l.fixed_size = true
	l.font_size = 40
	l.pixel_size = 0.0009
	l.outline_size = 14
	l.outline_modulate = Color("#0E1A33")
	l.modulate = color
	l.no_depth_test = true
	l.render_priority = 10
	l.visibility_range_end = 70.0
	return l


func _now() -> float:
	return Time.get_ticks_msec() / 1000.0
