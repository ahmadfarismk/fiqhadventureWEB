extends Node
## Kerja: Papan Kerja + Pak Long Karim, and three real minigames (Sapu, Pustaka, Baju). This node owns the parts every
## job shares: the board, the shift HUD, and finish() which pays.
##   * Pay is ONLY RP.pay_for(): floor(base * done/total * levelMult + 0.5). Fixed formula, no random bonus (red line 2).
##   * Money comes only from work (red line 3). A shift shorter than minSeconds pays 0 and is not counted (anti-cheat).
##   * Level = shifts done (roleplay_jobs levels[]). Event for others: Bus "kerja_selesai" {job, pay, done, total, shifts}.
## Minigames live in kerja_sapu.gd / kerja_pustaka.gd / kerja_baju.gd (RefCounted helpers driven from here).
## Port of web/src/features/kerja.js.

const RP := preload("res://features/roleplay/rp_util.gd")
const Sapu := preload("res://features/roleplay/kerja_sapu.gd")
const Pustaka := preload("res://features/roleplay/kerja_pustaka.gd")
const Baju := preload("res://features/roleplay/kerja_baju.gd")

var id := "kerja"
var order := 20

var data: Dictionary                  # roleplay_jobs.json
var active: Dictionary = {}           # {job, t0 (ms)} while a shift runs
var sapu: Sapu
var pustaka: Pustaka
var baju: Baju
var _game: Object = null              # the running minigame helper
var _hud: PanelContainer
var _hud_bar: ProgressBar
var _hud_sub: Label
var _hud_clk: Label
var _hud_row: HBoxContainer


func setup() -> void:
	RP.reg["kerja"] = self
	data = Data.table("roleplay_jobs")
	sapu = Sapu.new(self)
	pustaka = Pustaka.new(self)
	baju = Baju.new(self)
	var P: Dictionary = Map.POINTS
	var bp: Vector2 = P["balaiPapan"]
	RP.npc({"id": "karim", "name": "Pak Long Karim", "at": bp + Vector2(2.4, 1.2), "face": -2.2, "preset": "pak_long"})
	Game.interact.add({"id": "kerja-papan", "at": bp + Vector2(0, -0.9), "radius": 4.5, "label": "Papan Kerja · Pak Long Karim", "on_use": _talk_board})
	Game.telefon.register({"id": "kerja", "label": "Kerja", "icon": "app_kerja", "open": open_board.bind(true)})
	sapu.setup()
	pustaka.setup()
	baju.setup()


## Where each job starts (also what the board marks on the map).
func site(job: String) -> Dictionary:
	var P: Dictionary = Map.POINTS
	match job:
		"sapu":
			return {"at": P["sapuStesen"], "label": "Stesen Sapu (halaman masjid)"}
		"pustaka":
			return {"at": (P["pustakaKaunter"] as Vector2) + Vector2(-5.5, 1.0), "label": "Troli buku, Perpustakaan"}
	return {"at": (P["kedaiKaunter"] as Vector2) + Vector2(-4.0, 2.0), "label": "Kaunter kerja, Kedai Baju"}


func jobs() -> Dictionary:
	return data["JOBS"]


func row(job: String) -> Dictionary:
	var k: Dictionary = State.get_v("kerja")
	return k.get(job, {"shifts": 0, "earned": 0})


func shifts(job: String) -> int:
	return int(row(job).get("shifts", 0))


# ------------------------------------------------------------------ the board

func _talk_board() -> void:
	var f: Dictionary = State.get_v("firstDone")
	if not f.get("karim", false):
		State.update("firstDone", func(d: Dictionary): d["karim"] = true)
		await RP.say(["karim.hello"])
	await RP.say(["karim.ask"])
	await open_board(false)


func open_board(from_phone: bool) -> void:
	var body := VBoxContainer.new()
	body.add_theme_constant_override("separation", 8)
	body.add_child(RP.lbl("Pilih kerja. Gaji = kadar tetap × bahagian siap × pengganda tahap. Tiada bonus rawak.", "LabelBold"))
	for jid: String in jobs():
		var J: Dictionary = jobs()[jid]
		var sh := shifts(jid)
		var lv := RP.job_level(J, sh)
		var nxt: Dictionary = lv["next"]
		var prog := 1.0
		var sub := "Tahap %d: %s · %d syif · gaji syif seterusnya %d Syiling" % [lv["level"], lv["title"], sh, RP.pay_for(J, sh, 1, 1)]
		if not nxt.is_empty():
			prog = float(sh - int(lv["shifts"])) / float(int(nxt["shifts"]) - int(lv["shifts"]))
			sub += "\n%d syif lagi untuk “%s”" % [int(nxt["shifts"]) - sh, nxt["title"]]
		else:
			sub += "\nTahap tertinggi!"
		var go := UI.button("Pergi ke sana", "primary", UI.panel_close.bind(jid))
		var r := RP.row(null, str(J["label"]), sub, go)
		(r.get_child(0).get_child(0) as VBoxContainer).add_child(RP.bar(prog))
		body.add_child(r)
	var pick: Variant = await RP.panel({"title": "Papan Kerja", "body": body, "wide": true, "buttons": [{"label": "Tutup", "value": null, "kind": "ghost"}]})
	if pick != null:
		var s := site(str(pick))
		Game.telefon.set_objective(s["at"], s["label"])
		UI.toast("Tempat kerja ditanda di peta", "info")
		if not from_phone:
			await RP.say(["karim." + str(pick)])


# ------------------------------------------------------------------ shift lifecycle (used by the minigames)

func busy() -> bool:
	if not active.is_empty():
		UI.toast("Habiskan kerja semasa dahulu.", "batal")
		return true
	return false


func intro(job: String) -> void:
	var key := "intro_" + job
	if not State.get_v("firstDone").get(key, false):
		State.update("firstDone", func(f: Dictionary): f[key] = true)
		await RP.say(["karim." + job])


func begin(job: String, helper: Object, title: String, hint: String) -> void:
	active = {"job": job, "t0": Time.get_ticks_msec()}
	_game = helper
	_make_hud(title, hint)
	AudioBus.hold("kerja", "kerja")
	Bus.emit_event("kerja_mula", {"job": job})


func secs() -> float:
	return (Time.get_ticks_msec() - int(active.get("t0", Time.get_ticks_msec()))) / 1000.0


## Pay for a finished shift (or refuse it when too short), show the result panel. `done` / `total` are the units.
func finish(job: String, done: int, total: int) -> void:
	var J: Dictionary = jobs()[job]
	var el := secs()
	var before: int = RP.job_level(J, shifts(job))["level"]
	var sh_before := shifts(job)
	_end_shift()
	var pay := RP.pay_for(J, sh_before, done, total)
	var too_fast := el < float(J["minSeconds"])
	if too_fast:
		pay = 0
	else:
		State.update("kerja", func(k: Dictionary):
			var x: Dictionary = k.get(job, {"shifts": 0, "earned": 0})
			x["shifts"] = int(x["shifts"]) + 1
			x["earned"] = int(x["earned"]) + pay
			k[job] = x)
		State.update("firstDone", func(f: Dictionary):
			f["kerja_" + job] = true
			f["kerja"] = true)
		if pay > 0:
			State.add_wang(pay, "kerja")
			AudioBus.sfx("syiling")
			UI.toast("+%d Syiling" % pay, "gold")
		if done > 0:  # an empty shift is not a finished job (story, daily tasks)
			Bus.emit_event("kerja_selesai", {"job": job, "pay": pay, "done": done, "total": total, "shifts": shifts(job)})
	var after := RP.job_level(J, shifts(job))
	var up: bool = int(after["level"]) > before and not too_fast
	var bb := "[b]%s: %d/%d siap[/b]\n\n" % [J["label"], done, total]
	if too_fast:
		bb += "Syif ini terlalu singkat, jadi tidak dikira. Cuba lagi dengan tenang."
	else:
		bb += "Gaji: [b]%d Syiling[/b]\nSyif %d · Tahap %d: [b]%s[/b]" % [pay, shifts(job), after["level"], after["title"]]
		if up:
			bb += "\n\nNaik tahap! Gaji kamu kini ×%s." % str(after["mult"])
	bb += "\n\nJumlah Syiling: %d" % int(State.get_v("wang"))
	if up:
		await RP.say(["karim.naik"])
	await RP.panel({"title": "Kerja Selesai", "body": bb, "buttons": [{"label": "Bagus!", "value": true, "kind": "sah"}]})


## Stop the shift without pay (Berhenti button, or a minigame giving up). State stays clean.
func cancel() -> void:
	if active.is_empty():
		return
	var job: String = active["job"]
	_end_shift()
	UI.toast("Kerja dihentikan. Tiada gaji.", "batal")
	Bus.emit_event("kerja_henti", {"job": job})


func _end_shift() -> void:
	if _game and _game.has_method("stop"):
		_game.stop()
	_game = null
	active = {}
	AudioBus.release("kerja")
	if _hud:
		_hud.queue_free()
		_hud = null


func _process(dt: float) -> void:
	if active.is_empty():
		return
	if _hud_clk:
		var t := int(secs())
		_hud_clk.text = "%d:%02d" % [t / 60, t % 60]
	if _game and _game.has_method("process"):
		_game.process(dt)


# ------------------------------------------------------------------ shift HUD

func _make_hud(title: String, hint: String) -> void:
	var vp := UI.viewport_size()
	_hud = PanelContainer.new()
	_hud.theme_type_variation = "Chip"
	_hud.custom_minimum_size.x = minf(380.0, vp.x - 24.0)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 6)
	_hud.add_child(v)
	var top := HBoxContainer.new()
	var t := RP.lbl(title, "LabelOnDark", false)
	t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	top.add_child(t)
	_hud_clk = RP.lbl("0:00", "LabelOnDark", false)
	top.add_child(_hud_clk)
	v.add_child(top)
	_hud_bar = RP.bar(0.0)
	v.add_child(_hud_bar)
	_hud_sub = RP.lbl(hint, "LabelSmallLight")
	v.add_child(_hud_sub)
	_hud_row = HBoxContainer.new()
	_hud_row.add_theme_constant_override("separation", 8)
	v.add_child(_hud_row)
	var stop := UI.button("Berhenti", "ghost", cancel)
	stop.custom_minimum_size = Vector2(110, 52)
	_hud_row.add_child(stop)
	UI.slot("bottom_center").add_child(_hud)


func hud_set(frac: float, text: String = "") -> void:
	if _hud_bar:
		_hud_bar.value = clampf(frac, 0.0, 1.0)
	if text != "" and _hud_sub:
		_hud_sub.text = text


func hud_add(c: Control) -> void:
	if _hud_row:
		_hud_row.add_child(c)
