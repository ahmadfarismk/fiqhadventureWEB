extends Node
## Harian: three daily tasks (one shared "Topik Hari Ini" + 2 personal), fixed rewards, new set every REAL date in
## Malaysia (UTC+8), like the Roblox game. Progress is counted from Bus events: kerja_selesai {job, pay}, kelas_selesai
## {lessonId}, kuiz_selesai. NEVER from prayer (red line 3). Reward = REWARD Syiling per task, BONUS_ALL when all are done.
## Left out on purpose (as in the web build): the wuduk personal task and the Acara pool.
## Port of web/src/features/daily.js, data in roleplay_daily.json.

const RP := preload("res://features/roleplay/rp_util.gd")

var id := "daily"
var order := 20

var D: Dictionary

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
