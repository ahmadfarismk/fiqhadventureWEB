extends Node
## KAMUS IBADAH: the book's "Koleksi Pengertian (Ibadah)", m/s 37-40, verbatim (port of web/src/features/kamus.js).
## Browse by chip (no typing, red line 4). "Uji Kamus" runs the lesson silibus_kamus (Kak Sofia asks the questions).
## Content: Data.table("ibadah_kamus") BAB / ISTILAH. Opens from the phone app when it exists, and from Kak Sofia at the library.

const C := preload("res://features/ibadah/common.gd")

var id := "kamus"
var order := 57

var _bab: Array = []
var _istilah: Array = []


func setup() -> void:
	C.kamus = self
	var d: Dictionary = Data.table("ibadah_kamus")
	_bab = d.get("BAB", [])
	_istilah = d.get("ISTILAH", [])
	C.register_app({"id": "kamus", "label": "Kamus", "icon": C.icon("app_kamus"), "order": 22, "open": open})


func open() -> void:
	if UI.modal_open:
		return
	var body := C.flow_body(380.0)
	var chips := HFlowContainer.new()
	chips.add_theme_constant_override("h_separation", 8)
	chips.add_theme_constant_override("v_separation", 8)
	body.add_child(chips)
	var list := VBoxContainer.new()
	list.add_theme_constant_override("separation", 8)
	body.add_child(list)
	var st := {"bab": "semua"}
	var draw := func() -> void:
		C.clear(chips)
		C.clear(list)
		var all: Array = [["semua", "Semua"]]
		for b: Dictionary in _bab:
			all.append([b["id"], b["nama"]])
		for pair: Array in all:
			var c := Button.new()
			c.text = str(pair[1])
			c.focus_mode = Control.FOCUS_NONE
			c.theme_type_variation = "BtnGold" if st["bab"] == pair[0] else "BtnGhost"
			c.custom_minimum_size = Vector2(0, 44)
			c.pressed.connect(func():
				AudioBus.sfx("klik")
				st["bab"] = pair[0]
				(st["draw"] as Callable).call())
			chips.add_child(c)
		for t: Dictionary in _istilah:
			if st["bab"] != "semua" and t["bab"] != st["bab"]:
				continue
			var row := C.panel_box(Color("e2dccd"), 12)
			var v := VBoxContainer.new()
			v.add_theme_constant_override("separation", 2)
			row.add_child(v)
			v.add_child(C.label(str(t["istilah"]), "LabelTeal"))
			v.add_child(C.label(str(t["maksud"]), "LabelBold"))
			v.add_child(C.label("m/s %s" % str(t["page"]), "LabelSmall"))
			list.add_child(row)
	st["draw"] = draw  # the chips call back into the same draw routine
	draw.call()
	var r: Variant = await UI.panel({"title": "Kamus Ibadah", "body": body, "wide": true,
		"buttons": [{"label": "Uji Kamus", "value": "uji", "kind": "gold"}, {"label": "Tutup", "value": null, "kind": "ghost"}]})
	if r == "uji" and C.kelas != null:
		await C.kelas.call("run_lesson", "silibus_kamus", "Kak Sofia", false)
		await open()
