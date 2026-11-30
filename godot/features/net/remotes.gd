class_name NetRemotes
extends Node
## Everything you SEE of other players while Game.net is set (G-007): one Avatar per peer with a name label,
## smooth position/yaw, their anim name, emotes and quick-chat speech bubbles, plus our own 10 Hz position send.
## Created by lobby.gd on join and freed on leave. Muting is local only (Senyapkan hides chat + emotes).

const SEND_EVERY := 0.1        # 10 Hz
const HEARTBEAT := 1.0         # always send at least this often so peers know we are alive
const STALE_AFTER := 10.0      # no message for this long -> despawn (peer_leave normally does it sooner)
const EMOTE_TIME := 1.4
const BUBBLE_TIME := 4.0

var muted: Dictionary = {}     # peer id -> true
var _remotes: Dictionary = {}  # id -> {avatar, label, bubble, target, yaw, anim, last_seen, emote_until, bubble_until}
var _phrases: Dictionary = {}  # phrase id -> text
var _send_acc := 0.0
var _since_send := 0.0
var _last: Dictionary = {"pos": Vector3.INF, "yaw": 0.0, "anim": ""}
var _my_bubble: Label3D
var _my_bubble_until := 0.0
var _emote_until := 0.0
var _root3d: Node3D


func _ready() -> void:
	for p: Dictionary in NetClient.load_json("res://net/phrases.json", []):
		_phrases[str(p["id"])] = str(p["text"])
	_root3d = Node3D.new()
	_root3d.name = "RemoteAvatars"
	get_tree().current_scene.add_child(_root3d)
	Bus.on("net_pos", _on_pos)
	Bus.on("net_emote", _on_emote)
	Bus.on("net_chat", _on_chat)
	Bus.on("net_peer_join", _on_peer_join)
	Bus.on("net_peer_leave", _on_peer_leave)
	for id: String in Game.net.peers():
		_spawn(id)


func _exit_tree() -> void:
	for cb: Array in [["net_pos", _on_pos], ["net_emote", _on_emote], ["net_chat", _on_chat],
			["net_peer_join", _on_peer_join], ["net_peer_leave", _on_peer_leave]]:
		Bus.off(cb[0], cb[1])
	if is_instance_valid(_root3d):
		_root3d.queue_free()
	if is_instance_valid(_my_bubble):
		_my_bubble.queue_free()


# ------------------------------------------------------------------ sending (ours)

func send_emote(e: String) -> void:
	if Game.player == null or Game.player.frozen or UI.modal_open:
		return
	_emote_until = _now() + EMOTE_TIME
	Game.player.hold_anim(e)
	Game.net.broadcast("emote", {"e": e})
	get_tree().create_timer(EMOTE_TIME).timeout.connect(func():
		if is_instance_valid(Game.player) and _now() >= _emote_until:
			Game.player.release_anim())


func send_chat(id: String) -> void:
	if not _phrases.has(id):
		return
	Game.net.broadcast("chat", {"id": id})
	_show_my_bubble(_phrases[id])


func _show_my_bubble(text: String) -> void:
	if Game.player == null:
		return
	if _my_bubble == null:
		_my_bubble = _make_label(text, 2.45, Color("#E0A03C"))
		Game.player.add_child(_my_bubble)
	_my_bubble.text = text
	_my_bubble.visible = true
	_my_bubble_until = _now() + BUBBLE_TIME


func _process(dt: float) -> void:
	var now := _now()
	if is_instance_valid(_my_bubble) and _my_bubble.visible and now > _my_bubble_until:
		_my_bubble.visible = false
	# our own position, 10 Hz, only when something changed (or once a second as a heartbeat)
	_send_acc += dt
	_since_send += dt
	if _send_acc >= SEND_EVERY and Game.player and Game.net:
		_send_acc = 0.0
		var pl: Player = Game.player
		var pos := pl.global_position
		var yaw := pl.avatar.rotation.y
		var anim: String = str(pl.avatar.get("anim"))
		if pos.distance_to(_last["pos"]) > 0.02 or absf(yaw - float(_last["yaw"])) > 0.02 or anim != _last["anim"] or _since_send >= HEARTBEAT:
			_last = {"pos": pos, "yaw": yaw, "anim": anim}
			_since_send = 0.0
			Game.net.broadcast("pos", {"x": snappedf(pos.x, 0.01), "y": snappedf(pos.y, 0.01), "z": snappedf(pos.z, 0.01), "r": snappedf(yaw, 0.01), "a": anim})
	# remote interpolation + stale cleanup
	for id: String in _remotes.keys():
		var r: Dictionary = _remotes[id]
		var av: Node3D = r["avatar"]
		if now - float(r["last_seen"]) > STALE_AFTER:
			_despawn(id)
			continue
		var tgt: Vector3 = r["target"]
		if av.position.distance_to(tgt) > 8.0:
			av.position = tgt
		else:
			av.position = av.position.lerp(tgt, 1.0 - exp(-12.0 * dt))
		av.rotation.y = lerp_angle(av.rotation.y, float(r["yaw"]), 1.0 - exp(-12.0 * dt))
		var bub: Label3D = r["bubble"]
		if bub.visible and now > float(r["bubble_until"]):
			bub.visible = false


# ------------------------------------------------------------------ peers (theirs)

func _on_peer_join(d: Dictionary) -> void:
	_spawn(str(d["id"]))
	UI.toast("%s masuk bilik." % Game.net.peers().get(str(d["id"]), {}).get("name", "Kawan"), "info")


func _on_peer_leave(d: Dictionary) -> void:
	_despawn(str(d["id"]))


func _spawn(id: String) -> void:
	if _remotes.has(id) or not Game.net.peers().has(id):
		return
	var info: Dictionary = Game.net.peers()[id]
	var av := Avatar.new_avatar(info.get("look", {}))
	av.position = Vector3(0, -100, 0)  # hidden below ground until the first pos arrives
	_root3d.add_child(av)
	var label := _make_label(str(info["name"]), 2.05, Color("#FFFFFF"))
	av.add_child(label)
	var bubble := _make_label("", 2.5, Color("#E0A03C"))
	bubble.visible = false
	av.add_child(bubble)
	_remotes[id] = {"avatar": av, "label": label, "bubble": bubble, "target": av.position, "yaw": 0.0, "anim": "idle",
		"last_seen": _now(), "emote_until": 0.0, "bubble_until": 0.0, "placed": false}


func _despawn(id: String) -> void:
	if _remotes.has(id):
		(_remotes[id]["avatar"] as Node3D).queue_free()
		_remotes.erase(id)


func _on_pos(d: Dictionary) -> void:
	var id := str(d["from"])
	if not _remotes.has(id):
		_spawn(id)  # came back after a long stall (hidden browser tab): show them again
	if not _remotes.has(id):
		return
	var r: Dictionary = _remotes[id]
	var p: Dictionary = d["data"]
	r["last_seen"] = _now()
	r["target"] = Vector3(float(p["x"]), float(p["y"]), float(p["z"]))
	r["yaw"] = float(p["r"])
	if not r["placed"]:  # first packet: appear in place, no sliding from underground
		r["placed"] = true
		(r["avatar"] as Node3D).position = r["target"]
		(r["avatar"] as Node3D).rotation.y = float(p["r"])
	var a := str(p["a"])
	if a != r["anim"] and _now() >= float(r["emote_until"]):
		r["anim"] = a
		(r["avatar"] as Avatar).play(a)


func _on_emote(d: Dictionary) -> void:
	var id := str(d["from"])
	if not _remotes.has(id) or muted.has(id):
		return
	var r: Dictionary = _remotes[id]
	r["emote_until"] = _now() + EMOTE_TIME
	r["anim"] = ""
	(r["avatar"] as Avatar).play_once(str(d["data"]["e"]))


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


# ------------------------------------------------------------------ helpers

func _make_label(text: String, height: float, color: Color) -> Label3D:
	var l := Label3D.new()
	l.text = text
	l.position = Vector3(0, height, 0)
	l.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	l.font_size = 40
	l.pixel_size = 0.0045
	l.outline_size = 14
	l.outline_modulate = Color("#0E1A33")
	l.modulate = color
	l.no_depth_test = true
	l.render_priority = 10
	return l


func _now() -> float:
	return Time.get_ticks_msec() / 1000.0
