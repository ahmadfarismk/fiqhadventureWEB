extends "res://tests/fulltest_base.gd"
## G-021 multiplayer: run two windows against a local relay (node server/index.js).
##   host:   -- --probe=res://tests/fulltest_mp.gd --role=host --sz=host
##   joiner: -- --probe=res://tests/fulltest_mp.gd --role=join --sz=join
## The host writes the room code to build/fulltest/mp_code.txt; the joiner tries a wrong code twice, then the right one.
var role := "host"
var _chats: Array = []


func run() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--role="): role = a.substr(7)
	await drain(8.0, ["Nanti", "Tutup"])
	Bus.on("net_chat", func(d = {}): _chats.append(str(d["data"]["id"])))
	var lobby = feat("net")
	if role == "host":
		if FileAccess.file_exists(FOUT + "mp_code.txt"):
			DirAccess.remove_absolute(FOUT + "mp_code.txt")
		lobby._connect("create", [])
		await until(func(): return Game.net != null, 15.0)
		log_("host joined=%s code=%s" % [Game.net != null, Game.net.room_code if Game.net else []])
		await wait(1.0)
		await shot("mp_code"); audit("mp_code")
		var f := FileAccess.open(FOUT + "mp_code.txt", FileAccess.WRITE)
		f.store_string(JSON.stringify(Game.net.room_code)); f.close()
		await drain(3.0, ["Faham"])
		var ok := await until(func(): return Game.net and Game.net.peers().size() > 0, 90.0)
		log_("host sees peer=%s peers=%s" % [ok, Game.net.peers() if Game.net else {}])
		await wait(4.0)
		lobby._remotes.send_chat("jom_masjid")
		await wait(1.0)
		await shot("mp_host_view")
		await until(func(): return not _chats.is_empty(), 20.0)
		log_("host received chats=%s remotes=%s" % [_chats, lobby._remotes._remotes.keys()])
		lobby._toggle_chat()
		await wait(0.8)
		await shot("mp_chat_panel"); audit("mp_chat_panel")
		lobby._close_popup()
		await wait(6.0)
		lobby._open_menu()
		await wait(1.0)
		await shot("mp_players"); audit("mp_players")
		UI.panel_close("keluar")
		await wait(1.5)
		log_("host left net=%s" % [Game.net])
	else:
		var t := 0.0
		while not FileAccess.file_exists(FOUT + "mp_code.txt") and t < 90.0:
			await wait(0.5); t += 0.5
		await wait(0.5)
		var code: Array = JSON.parse_string(FileAccess.get_file_as_string(FOUT + "mp_code.txt"))
		var bad: Array = code.duplicate(); bad[0] = (int(bad[0]) + 1) % 8
		for i in 2:
			var c := NetClient.new(); add_child(c)
			c.open_room("ws://localhost:9080", "join", bad, {"n": 1, "a": 2, "look": {"gender": "P", "age": "kanak"}})
			var r: Array = await c.result
			log_("wrong code try %d -> ok=%s code=%s" % [i, r[0], r[1]])
			c.queue_free()
		var c2 := NetClient.new(); add_child(c2)
		c2.open_room("ws://localhost:9080", "join", code, {"n": 1, "a": 2, "look": {"gender": "P", "age": "kanak"}})
		var r2: Array = await c2.result
		log_("right code immediately after 2 wrong -> ok=%s code=%s" % [r2[0], r2[1]])
		c2.queue_free()
		await wait(7.0)
		# real UI path: code picker -> join
		lobby._connect("join", code)
		var ok := await until(func(): return Game.net != null, 15.0)
		log_("join after wait ok=%s peers=%s host=%s" % [ok, Game.net.peers() if Game.net else {}, Game.net.is_host if Game.net else null])
		Game.player.teleport(Map.v3(Map.POINTS["spawn"] + Vector2(2, 2), 0.5), PI)
		await wait(3.0)
		await shot("mp_join_view")
		lobby._remotes.send_chat("hai")
		await until(func(): return not _chats.is_empty(), 20.0)
		await wait(0.5)
		await shot("mp_join_bubble")
		log_("joiner received chats=%s" % [_chats])
		await until(func(): return Game.net and Game.net.is_host, 40.0)
		log_("after host left: joiner is_host=%s" % [Game.net.is_host if Game.net else null])
		lobby._code_picker()
		await wait(1.0)
		await shot("mp_code_picker"); audit("mp_code_picker")
		UI.panel_close("batal")
