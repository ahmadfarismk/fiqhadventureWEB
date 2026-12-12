extends Node
## Kedai Baju + Abang Faiz: buy clothes, vehicles and furniture with Syiling (earned only from work, red line 3; no real
## money anywhere, red line 8). Wearing something changes the player's avatar through avatar.apply_look.
##   State: owned {id: true}, worn {slot: id}, watak {jantina, asked, changed}.
##   Slots: kepala, atas, bawah, set (a set replaces atas + bawah). Girls wear tudung as the head item; boys kopiah/songkok.
## Also: the Pakaian phone app (only what you own), and the one-time gender pick ("Siapa kamu?") with ONE later change.
## Items come from roleplay_kedai.json (prices and names verbatim from the Roblox shop config).
## Port of web/src/features/kedai.js.

const RP := preload("res://features/roleplay/rp_util.gd")

var id := "kedai"
var order := 20

var items: Array
var by_id: Dictionary = {}
var asas: Dictionary
var _base_look: Dictionary = {}


func setup() -> void:
	RP.reg["kedai"] = self
	var d: Dictionary = Data.table("roleplay_kedai")
	items = d["ITEMS"]
	asas = d["ASAS"]
	for it: Dictionary in items:
		by_id[it["id"]] = it
	var kc: Vector2 = Map.POINTS["kedaiKaunter"]
	RP.npc({"id": "faiz", "name": "Abang Faiz", "at": kc + Vector2(3.1, -1.2), "face": 0.6, "preset": "abang_faiz"})
	Game.interact.add({"id": "kedai-baju", "at": kc, "radius": 4.0, "label": "Kedai Baju · Abang Faiz", "on_use": _talk})
	Game.telefon.register({"id": "pakaian", "label": "Pakaian", "icon": "app_pakaian", "open": open_pakaian})
	Bus.on("game_start", apply)


func jantina() -> String:
	return str((State.get_v("watak") as Dictionary).get("jantina", "lelaki"))


func owned(item_id: String) -> bool:
	return (State.get_v("owned") as Dictionary).get(item_id, false)


func worn_now(item_id: String) -> bool:
	return (State.get_v("worn") as Dictionary).values().has(item_id)


func _talk() -> void:
	if not State.get_v("firstDone").get("faiz", false):
		State.update("firstDone", func(f: Dictionary): f["faiz"] = true)
		await RP.say(["faiz.hello"])
	await open_shop("baju")


# ------------------------------------------------------------------ what the avatar wears

## Re-dress the player: base look (State watak.look if the avatar customiser saved one, else the Avatar.PRESETS
## "pemain_L"/"pemain_P" look-sheet default) + the worn items on top. Deterministic from State, so it never accumulates.
func apply() -> void:
	var p := Game.player
	if p == null or p.avatar == null:
		return
	p.avatar.apply_look(look_for(jantina(), State.get_v("worn"), State.get_v("watak").get("look")))
	if Game.net:
		Game.net.broadcast("look", wire_look())


## What friends need to dress our avatar the same way: the boy/girl choice + worn item ids (see net/net.gd).
func wire_look() -> Dictionary:
	var out := {"gender": "P" if jantina() == "perempuan" else "L", "age": "kanak"}
	var worn: Dictionary = State.get_v("worn")
	for slot: String in ["kepala", "atas", "bawah", "set"]:
		if by_id.has(worn.get(slot, "")):
			out[slot] = worn[slot]
	return out


func look_for(j: String, worn: Dictionary, base: Variant = null) -> Dictionary:
	var look: Dictionary = (base if base is Dictionary else Avatar.PRESETS["pemain_P" if j == "perempuan" else "pemain_L"]).duplicate()
	look["gender"] = "P" if j == "perempuan" else "L"
	for slot: String in ["kepala", "atas", "bawah", "set"]:                   # a set is applied last, over atas/bawah
		var it: Dictionary = by_id.get(worn.get(slot, ""), {})
		if not it.has("warna"):
			continue
		var c: Dictionary = it["warna"]
		if c.has("baju"):
			look["baju"] = RP.col(c["baju"])
			if str(it["id"]).begins_with("jubah"):
				look["style"] = "jubah" if j == "lelaki" else look.get("style", "kurung")
		if c.has("seluar"):
			look["seluar"] = RP.col(c["seluar"])
			look["kain"] = RP.col(c["seluar"])
		if c.has("songkok"):
			var id_s := str(it["id"])
			look["headwear"] = "tudung" if j == "perempuan" else ("kopiah" if id_s.begins_with("kopiah") else "songkok")
			look["headwear_color"] = RP.col(c["songkok"])
	return look


func wear(item_id: String) -> void:
	var it: Dictionary = by_id.get(item_id, {})
	if not it.has("slot"):
		return
	State.update("worn", func(w: Dictionary):
		if it["slot"] == "set":
			w.erase("atas")
			w.erase("bawah")
		elif it["slot"] != "kepala":
			w.erase("set")
		if w.get(it["slot"], "") == item_id:
			w.erase(it["slot"])
		else:
			w[it["slot"]] = item_id)
	apply()
	AudioBus.sfx("kad")


# ------------------------------------------------------------------ jantina (asked once, may change once)

func ask_jantina() -> void:
	if not (State.get_v("watak") as Dictionary).get("asked", false):
		await _pilih(true)


func tukar_jantina() -> void:
	if int((State.get_v("watak") as Dictionary).get("changed", 0)) >= 1:
		UI.toast("Watak hanya boleh ditukar sekali.", "batal")
		return
	await _pilih(false)


func _pilih(first: bool) -> void:
	var i := await UI.choice("Siapa kamu?", "Pilih watak kamu. Ini menentukan pakaian asas.",
		["Budak lelaki", "Budak perempuan"], {"closable": not first})
	if i < 0:
		return
	var j := "lelaki" if i == 0 else "perempuan"
	var w: Dictionary = (State.get_v("watak") as Dictionary).duplicate()
	if not first and w.get("jantina", "") == j:
		return
	var nw := {"jantina": j, "asked": true, "changed": int(w.get("changed", 0)) + (0 if first else 1)}
	State.set_v("watak", nw)                          # drops any saved custom look: the shop outfit takes over
	State.update("worn", func(x: Dictionary):
		for s: String in x.keys():
			var it: Dictionary = by_id.get(x[s], {})
			if it.has("jantina") and it["jantina"] != j:
				x.erase(s))
	apply()


# ------------------------------------------------------------------ shop panel

const TABS := [["baju", "Baju"], ["kenderaan", "Kenderaan"], ["perabot", "Perabot"]]


func open_shop(tab := "baju") -> void:
	var body := VBoxContainer.new()
	body.add_theme_constant_override("separation", 8)
	var bal := RP.lbl("", "LabelBold")
	var tabs := HBoxContainer.new()
	tabs.add_theme_constant_override("separation", 8)
	var list := VBoxContainer.new()
	list.add_theme_constant_override("separation", 8)
	body.add_child(bal)
	body.add_child(tabs)
	body.add_child(list)
	var R := {}  # lambdas capture locals by value, so a lambda that re-calls itself must go through a reference
	R.tab = tab
	R.render = func():
		bal.text = "Syiling kamu: %d  (Syiling datang dari bekerja)" % int(State.get_v("wang"))
		for c in tabs.get_children():
			c.queue_free()
		for t: Array in TABS:
			var b := UI.button(str(t[1]), "gold" if t[0] == R.tab else "ghost", func():
				R.tab = t[0]
				R.render.call())
			tabs.add_child(b)
		for c in list.get_children():
			c.queue_free()
		for it: Dictionary in items:
			if it["kedai"] != R.tab or (it.has("jantina") and it["jantina"] != jantina()):
				continue
			var has := owned(it["id"])
			var sub := ("%s · " % d_slot(it["slot"]) if it.has("slot") else "") + "%d Syiling" % int(it["harga"])
			var act: Control
			if has and it.has("slot"):
				var on := worn_now(it["id"])
				act = UI.button("Tanggal" if on else "Pakai", "ghost" if on else "sah", func():
					wear(it["id"])
					R.render.call())
			elif has:
				act = RP.tag("Dimiliki", true)
			else:
				var can: bool = int(State.get_v("wang")) >= int(it["harga"])
				act = UI.button("Beli" if can else "Kurang %d" % (int(it["harga"]) - int(State.get_v("wang"))), "gold" if can else "ghost",
					func(): _buy(it, R.render))
			list.add_child(RP.row(_icon_for(it), str(it["nama"]), sub, act))
	R.render.call()
	await RP.panel({"title": "Kedai Baju", "body": body, "wide": true, "buttons": [{"label": "Tutup", "value": true, "kind": "ghost"}]})


func d_slot(slot: String) -> String:
	return str(Data.table("roleplay_kedai")["SLOT_LABEL"].get(slot, slot))


func _icon_for(it: Dictionary) -> Control:
	if it["kedai"] == "kenderaan":
		return RP.icon_tile("app_kenderaan")
	if it.has("warna"):
		var w: Dictionary = it["warna"]
		return RP.swatch(RP.col(w.get("baju", w.get("songkok", 0x888888))), Vector2(40, 40))
	var pb: Dictionary = Data.table("roleplay_rumah")["PERABOT"]
	return RP.swatch(RP.col(pb[it["id"]]["colour"]) if pb.has(it["id"]) else Color("B49A74"), Vector2(40, 40))


func _buy(it: Dictionary, render: Callable) -> void:
	if owned(it["id"]):
		return
	if int(State.get_v("wang")) < int(it["harga"]):
		AudioBus.sfx("salah")
		UI.toast("Syiling belum cukup. Pergi bekerja dahulu.", "batal")
		return
	State.add_wang(-int(it["harga"]), "beli:" + str(it["id"]))
	State.update("owned", func(o: Dictionary): o[it["id"]] = true)
	State.update("firstDone", func(f: Dictionary): f["kedai"] = true)
	AudioBus.sfx("syiling")
	UI.toast("Dibeli: %s" % it["nama"], "sah")
	Bus.emit_event("kedai_beli", {"id": it["id"], "harga": it["harga"]})
	if it.has("slot"):
		wear(it["id"])                                # put it on straight away; Pakaian can take it off
	render.call()


# ------------------------------------------------------------------ Pakaian app: only what you own

func open_pakaian() -> void:
	var body := VBoxContainer.new()
	body.add_theme_constant_override("separation", 8)
	var R := {}  # lambdas capture locals by value, so a lambda that re-calls itself must go through a reference
	R.render = func():
		for c in body.get_children():
			c.queue_free()
		body.add_child(RP.lbl("Watak: %s. Pakaian asas yang kemas dipakai secara automatik." % jantina(), "LabelBold"))
		var any := false
		for it: Dictionary in items:
			if not it.has("slot") or not owned(it["id"]) or (it.has("jantina") and it["jantina"] != jantina()):
				continue
			any = true
			var on := worn_now(it["id"])
			var b := UI.button("Tanggal" if on else "Pakai", "ghost" if on else "sah", func():
				wear(it["id"])
				R.render.call())
			body.add_child(RP.row(_icon_for(it), str(it["nama"]), d_slot(it["slot"]), b))
		if not any:
			body.add_child(RP.lbl("Belum ada pakaian baharu. Bekerja dapat Syiling, lalu beli di Kedai Baju.", "LabelSmall"))
	R.render.call()
	await RP.panel({"title": "Pakaian", "body": body, "wide": true, "buttons": [{"label": "Tutup", "value": true, "kind": "ghost"}]})
