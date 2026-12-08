extends "res://tests/review_base.gd"
## Story chapters: for every objective, who wins the prompt at its spot, are spawned NPCs inside geometry.
func run() -> void:
	var c = feat("cerita")
	var I = Game.interact
	for bi in c._bab.size():
		var b: Dictionary = c._bab[bi]
		var s: Dictionary = c._st()
		s["bab"] = b["id"]; s["step"] = 0; s["done"] = {}; c._save()
		for oi in b["objectives"].size():
			c._busy = false
			while UI.modal_open: UI.panel_close(null); await wait(0.2)
			Game.player.unfreeze(); Game.interact.busy = false
			c._next_objective()
			await wait(0.4)
			var o: Dictionary = c._cur
			if o.is_empty(): print("STORY bab%d obj%d EMPTY" % [b["id"], oi]); continue
			var at: Vector2 = c._pos(o.get("at", "spawn"))
			var line := "STORY bab%d %-8s type=%-5s at=%s" % [b["id"], o["id"], o["type"], at]
			# the prompt/zone spot
			var spot := at
			if o["type"] == "talk": spot = at + Vector2(1.5, 0)
			Game.player.teleport(Vector3(spot.x, Game.world.ground_at(spot.x, spot.y) + 0.3, spot.y), 0.0)
			await wait(0.6)
			print("DBG frozen=", Game.player.frozen, " modal=", UI.modal_open, " busy=", I.busy)
			var cur: Dictionary = I._current
			line += " | prompt_here=%s" % cur.get("id", "NONE")
			if o["type"] in ["talk", "kuiz", "tidur"]:
				var expect: String = {"talk": "cerita_talk_%s" % o["id"], "kuiz": "cerita_kuiz", "tidur": "cerita_tidur"}[o["type"]]
				line += " EXPECT=%s %s" % [expect, "OK" if cur.get("id", "") == expect else "<<< BLOCKED"]
				# also at the plain 'at'
				Game.player.teleport(Vector3(at.x, Game.world.ground_at(at.x, at.y) + 0.3, at.y), 0.0)
				await wait(0.5)
				line += " | at_spot_prompt=%s" % I._current.get("id", "NONE")
			if o["type"] == "talk" and c._spawned.has(o["npc"]):
				var n: Node3D = c._spawned[o["npc"]]
				line += " | npc=%s solid=[%s]" % [n.position, solid_at(n.position)]
			print(line)
			await shot("story_b%d_%s" % [b["id"], o["id"]])
			c._st()["done"]["%d_%s" % [b["id"], o["id"]]] = true
