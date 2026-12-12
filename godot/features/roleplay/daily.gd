extends Node
## Harian: three daily tasks (one shared "Topik Hari Ini" + 2 personal), fixed rewards, new set every REAL date in
## Malaysia (UTC+8), like the Roblox game. Progress is counted from Bus events: kerja_selesai {job, pay}, kelas_selesai
## {lessonId}, kuiz_selesai. NEVER from prayer (red line 3). Reward = REWARD Syiling per task, BONUS_ALL when all are done.
## Left out on purpose (as in the web build): the wuduk personal task and the Acara pool.
## Port of web/src/features/daily.js, data in roleplay_daily.json.
## LOGIN REWARD (G-011): a fixed 7-day cycle, shown as a calendar panel the first time the game is free each real day
## (and from the phone, app "Ganjaran"). Amounts are fixed and visible in advance (red line 2: no random reward);
## it pays Syiling for showing up, never for prayer (red line 3). Missing days never punishes: the cycle simply continues
## from where it was. Save: State "login" = {last: "YYYY-MM-DD" (device date), next: 0..6, total: n}. State.write_now() is
## called after a claim so the web build flushes IndexedDB immediately. LOGIN_AMOUNTS are PLACEHOLDER values (unconfirmed).

const RP := preload("res://features/roleplay/rp_util.gd")

var id := "daily"
var order := 20

var D: Dictionary
const LOGIN_AMOUNTS := [5, 5, 10, 10, 15, 15, 30]
var _login_busy := false
var _chip: PanelContainer   # "Harian 1/3 · <next task>" under the objective chip; tap = Misi Hari Ini

const WHERE := {"kelas": "di Sekolah KAFA", "ceramah": "di Sekolah KAFA (kelas)", "jeti": "di Sekolah KAFA (kelas)",
	"kerja": "ambil kerja di Papan Kerja", "kuiz": "di Perpustakaan", "kelas_any": "di Sekolah KAFA"}


func setup() -> void:
	RP.reg["daily"] = self
	D = Data.table("roleplay_daily")
	Bus.on("kerja_selesai", func(e: Dictionary):
		if int(e.get("pay", 0)) > 0:
			progress("kerja", str(e.get("job", ""))))
	Bus.on("kelas_selesai", func(e: Dictionary):
		progress("kelas", str(e.get("lessonId", e.get("lesson", e.get("id", "")))))
		progress("kelas_any"))
	Bus.on("kuiz_selesai", func(): progress("kuiz"))
	Game.telefon.register({"id": "harian", "label": "Harian", "icon": "harian", "open": open})
	Game.telefon.register({"id": "ganjaran", "label": "Ganjaran", "icon": "harian", "open": open_login})
	Bus.on("game_start", _login_auto)
	_chip = UI.chip("", "teal")
	_chip.visible = false
	_chip.mouse_filter = Control.MOUSE_FILTER_STOP
	_chip.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	_chip.gui_input.connect(func(e: InputEvent):
		if (e is InputEventMouseButton and e.pressed and e.button_index == MOUSE_BUTTON_LEFT) or (e is InputEventScreenTouch and e.pressed):
			var g: Node = RP.reg.get("guide")
			if g != null:
				g.open_today()
			else:
				open())
	UI.add_to("top_center", _chip)
	Bus.on("game_start", _refresh_chip)
	Bus.on("state_daily", _refresh_chip)


## Daily objective line (Danial, Dec 10): always on screen, story or free roam, so kids see today's tasks without the phone.
## shortcut: refreshes on progress and game start only, so a session left open past midnight shows yesterday's tasks until the next progress.
func _refresh_chip(_e = null) -> void:
	if not Game.started:
		return
	var d := ensure()
	var list := for_day(str(d["date"]))
	var paid := 0
	var next := {}
	for o: Dictionary in list:
		if d["paid"].get(o["id"], false):
			paid += 1
		elif next.is_empty():
			next = o
	if next.is_empty():
		_chip.visible = false
		return
	var nm := str(next["label"]).trim_prefix("Topik Hari Ini: ")   # the chip is narrow on phones (phone check Dec 10)
	if nm.length() > 30:
		nm = nm.left(29).strip_edges() + "…"
	var txt := "Harian %d/%d · %s" % [paid, list.size(), nm]
	if int(next["need"]) > 1:
		txt += " (%d/%d)" % [int(d["done"].get(next["id"], 0)), int(next["need"])]
	UI.chip_set(_chip, txt)
	_chip.visible = true


## MYT date key "YYYY-MM-DD".
static func date_key(unix: float = -1.0) -> String:
	var t := Time.get_unix_time_from_system() if unix < 0.0 else unix
	var d := Time.get_datetime_dict_from_unix_time(int(t) + 8 * 3600)
	return "%04d-%02d-%02d" % [d["year"], d["month"], d["day"]]


static func _hash(s: String) -> int:
	var h := 5381
	for i in s.length():
		h = (h * 33 + s.unicode_at(i)) % 2147483647
	return h


func topik_for(key: String) -> Dictionary:
	var p := key.split("-")
	var noon := Time.get_unix_time_from_datetime_dict({"year": int(p[0]), "month": int(p[1]), "day": int(p[2]), "hour": 12, "minute": 0, "second": 0})
	var topik: Array = D["TOPIK"]
	return topik[int(floor(noon / 86400.0)) % topik.size()]


## Shared topic first, then PERSONAL_COUNT seeded picks (a pure function of the date).
func for_day(key: String) -> Array:
	var t := topik_for(key)
	var list: Array = [{"id": "topik", "label": "Topik Hari Ini: " + str(t["label"]), "event": "kelas", "lesson": t["lesson"],
		"need": 1, "shared": true, "venue": t["venue"]}]
	var pool: Array = (D["POOL"] as Array).duplicate()
	var s := _hash("pemain:" + key)
	for i in range(pool.size() - 1, 0, -1):
		s = (s * 1103515245 + 12345) % 2147483648
		var j := s % (i + 1)
		var tmp: Variant = pool[i]
		pool[i] = pool[j]
		pool[j] = tmp
	var used: Dictionary = {}
	for o: Dictionary in pool:
		if list.size() > int(D["PERSONAL_COUNT"]):
			break
		if not used.has(o["event"]):
			used[o["event"]] = true
			list.append(o)
	return list


func ensure() -> Dictionary:
	var key := date_key()
	var d: Dictionary = State.get_v("daily")
	if d.get("date", "") != key:
		State.set_v("daily", {"date": key, "done": {}, "paid": {}, "bonus": false})
	return State.get_v("daily")


func progress(event: String, info: String = "") -> void:
	var d := ensure()
	var list := for_day(str(d["date"]))
	var just := {}
	for o: Dictionary in list:
		if o["event"] != event or d["paid"].get(o["id"], false):
			continue
		if o.has("job") and o["job"] != info:
			continue
		if o.has("lesson") and o["lesson"] != info:
			continue
		d["done"][o["id"]] = int(d["done"].get(o["id"], 0)) + 1
		if int(d["done"][o["id"]]) >= int(o["need"]):
			d["paid"][o["id"]] = true
			just = o
			State.add_wang(int(D["REWARD"]), "harian")
			AudioBus.sfx("syiling")
			UI.toast("Harian siap: %s · +%d Syiling" % [o["label"], int(D["REWARD"])], "gold")
	if not just.is_empty():
		var all := true
		for o: Dictionary in list:
			if not d["paid"].get(o["id"], false):
				all = false
		if all and not d["bonus"]:
			d["bonus"] = true
			State.add_wang(int(D["BONUS_ALL"]), "harian-bonus")
			UI.toast("Semua harian siap! Bonus +%d Syiling" % int(D["BONUS_ALL"]), "gold")
	State.set_v("daily", d)
	if not just.is_empty():
		Bus.emit_event("daily_selesai", {"id": just["id"]})


func open() -> void:
	var d := ensure()
	var body := VBoxContainer.new()
	body.add_theme_constant_override("separation", 8)
	body.add_child(RP.lbl("Tugasan hari ini (%s). Setiap tugasan %d Syiling, semua siap bonus %d Syiling." % [d["date"], int(D["REWARD"]), int(D["BONUS_ALL"])], "LabelBold"))
	for o: Dictionary in for_day(str(d["date"])):
		var n := mini(int(d["done"].get(o["id"], 0)), int(o["need"]))
		var ok: bool = d["paid"].get(o["id"], false)
		var where := str(WHERE.get("kerja" if o.has("job") else o["event"], ""))
		var sub := "%d/%d · %s%s" % [n, int(o["need"]), where, " · sama untuk semua murid" if o.get("shared", false) else ""]
		var chip := RP.tag("Siap" if ok else "%d Syiling" % int(D["REWARD"]), ok)
		var r := RP.row(null, str(o["label"]), sub, chip)
		(r.get_child(0).get_child(0) as VBoxContainer).add_child(RP.bar(float(n) / float(o["need"])))
		body.add_child(r)
	if d["bonus"]:
		body.add_child(RP.lbl("Bonus semua tugasan: %d Syiling sudah diterima." % int(D["BONUS_ALL"]), "LabelBold"))
	body.add_child(RP.lbl("Tugasan baharu setiap hari (mengikut tarikh sebenar, waktu Malaysia).", "LabelSmall"))
	await RP.panel({"title": "Tugasan Harian", "body": body, "wide": true, "buttons": [{"label": "Tutup", "value": true, "kind": "ghost"}]})


# ------------------------------------------------------------------ daily login reward

static func today() -> String:
	return Time.get_date_string_from_system()


func login_state() -> Dictionary:
	var l: Variant = State.get_v("login")
	if not (l is Dictionary):
		l = {}
	return {"last": str(l.get("last", "")), "next": clampi(int(l.get("next", 0)), 0, LOGIN_AMOUNTS.size() - 1), "total": int(l.get("total", 0))}


func login_claimable() -> bool:
	return login_state()["last"] != today()


## Pays today's amount and moves the cycle on by one. No-op when already claimed today. Returns the amount paid.
func login_claim() -> int:
	if not login_claimable():
		return 0
	var l := login_state()
	var amt: int = LOGIN_AMOUNTS[l["next"]]
	State.set_v("login", {"last": today(), "next": (int(l["next"]) + 1) % LOGIN_AMOUNTS.size(), "total": int(l["total"]) + 1})
	State.add_wang(amt, "login")
	State.write_now()
	AudioBus.sfx("syiling")
	UI.toast("Ganjaran log masuk: +%d Syiling" % amt, "gold")
	Bus.emit_event("login_reward", {"n": amt})
	return amt


## Waits for a calm moment (intro done, nothing open), then offers the reward once per real day.
func _login_auto() -> void:
	if not login_claimable():
		return
	var story: bool = get_parent() != null and get_parent().has_node("cerita")
	var calm := 0
	while calm < 3:
		await get_tree().create_timer(1.0).timeout
		var cs: Variant = State.get_v("cerita")  # with the story on: wait until Bab 1's lesson is done, so day 1 starts calm
		var intro: bool = (cs is Dictionary and (int(cs.get("bab", 0)) > 1 or cs.get("done", {}).has("1_kelas"))) if story else State.get_v("firstDone").get("intro", false)
		calm = calm + 1 if (intro and not UI.modal_open and not Game.interact.busy and not Game.player.frozen and not Clock.paused) else 0
		if not login_claimable():
			return
	await open_login()


func open_login() -> void:
	if _login_busy:
		return
	_login_busy = true
	var l := login_state()
	var can := login_claimable()
	var body := VBoxContainer.new()
	body.add_theme_constant_override("separation", 8)
	body.add_child(RP.lbl("Log masuk setiap hari untuk ganjaran Syiling. Terlepas sehari? Tidak apa, sambung esok macam biasa." if can
		else "Ganjaran hari ini sudah diambil. Datang lagi esok!", "LabelBold"))
	var grid := GridContainer.new()
	grid.columns = 4
	grid.add_theme_constant_override("h_separation", 6)
	grid.add_theme_constant_override("v_separation", 6)
	body.add_child(grid)
	for i in LOGIN_AMOUNTS.size():
		var done: bool = i < int(l["next"]) or (not can and int(l["next"]) == 0 and int(l["total"]) > 0)   # cycle wrapped = all 7 ticked
		var cur: bool = can and i == int(l["next"])
		var cell := PanelContainer.new()
		cell.theme_type_variation = "ArabBox"
		cell.custom_minimum_size = Vector2(88, 58)
		var v := VBoxContainer.new()
		v.alignment = BoxContainer.ALIGNMENT_CENTER
		v.add_child(RP.lbl("Hari %d" % (i + 1), "LabelSmall", false))
		v.add_child(UI.chip("Diterima" if done else "+%d" % LOGIN_AMOUNTS[i], "teal" if done else ("gold" if cur else "")))
		cell.add_child(v)
		grid.add_child(cell)
	body.add_child(RP.lbl("Sudah diambil: %d hari. Ganjaran ini tidak berkait dengan solat." % int(l["total"]), "LabelSmall"))
	var btns: Array = [{"label": "Nanti", "value": false, "kind": "ghost"}, {"label": "Ambil +%d Syiling" % LOGIN_AMOUNTS[l["next"]], "value": true, "kind": "gold"}] if can 		else [{"label": "Tutup", "value": false, "kind": "ghost"}]
	var r: Variant = await RP.panel({"title": "Ganjaran Harian", "body": body, "wide": true, "buttons": btns})
	if r == true:
		login_claim()
	_login_busy = false
