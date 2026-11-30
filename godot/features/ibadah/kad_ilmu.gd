extends Node
## KAD ILMU: the collection book (port of web/src/features/kadilmu.js). Cards are earned deterministically (red line 2):
## you did the thing, you get the card. No packs, no random draws, no purchase path.
## Award from anywhere:  Bus.emit_event("kad_give", {"id": "hadas_kecil_01"})   (or C.kad_give(id, silent)).
## Emits Bus "kad_unlock" {id}. State "kad" = {<card id>: true}.
## Opens from the phone app (Game.telefon.register) when the phone exists, else from a bottom-right dock button.
## Content: Data.table("ibadah_kad") CARDS / TOPIC_LABEL / TOPIC_ORDER; pictures res://assets/img/<kad_*>.webp via UI.tex().

const C := preload("res://features/ibadah/common.gd")

var id := "kadilmu"
var order := 20

var _cards: Array = []
var _by_id: Dictionary = {}
var _topic_label: Dictionary = {}
var _topic_order: Array = []
var _lesson_title: Dictionary = {}


func setup() -> void:
	C.kad = self
	var d: Dictionary = Data.table("ibadah_kad")
	_cards = d.get("CARDS", [])
	_topic_label = d.get("TOPIC_LABEL", {})
	_topic_order = d.get("TOPIC_ORDER", [])
	for c: Dictionary in _cards:
		_by_id[str(c["id"])] = c
	for l: Dictionary in Data.table("ibadah_kelas").get("LESSONS", []):
		_lesson_title[str(l["id"])] = str(l["title"])
	Bus.on("kad_give", func(p: Dictionary): unlock(str(p.get("id", ""))))
	var o := {"id": "kadilmu", "label": "Kad Ilmu", "icon": C.icon("app_kadilmu"), "order": 20, "on_click": open, "open": open}
	if not C.register_app(o):
		UI.dock("bottom_right", o)


func has(card_id: String) -> bool:
	return C.kad_has(card_id)


func count() -> int:
	var n := 0
	for c: Dictionary in _cards:
		if has(str(c["id"])):
			n += 1
	return n


func card(card_id: String) -> Dictionary:
	return _by_id.get(card_id, {})


## Award a card (idempotent). silent: the caller shows it itself. Returns true when it is new.
func unlock(card_id: String, silent: bool = false) -> bool:
	var c: Dictionary = _by_id.get(card_id, {})
	if c.is_empty() or has(card_id):
		return false
	State.update("kad", func(k): k[card_id] = true)
	if not silent:
		UI.toast("Kad Ilmu baharu: %s" % str(c["title"]), "gold", 3.2)
		AudioBus.sfx("kad")
	Bus.emit_event("kad_unlock", {"id": card_id})
	return true


## Where a locked card comes from (no spoilers beyond the lesson name).
func _from(c: Dictionary) -> String:
	var e := str(c.get("earnedBy", ""))
	if _lesson_title.has(e):
		return "Pelajaran: %s" % _lesson_title[e]
	if e == "d1_wuduk":
		return "Selesaikan wuduk di Tempat Wuduk"
	if e == "feri_musafir":
		return "Dengar cerita musafir"
	return "Acara tertentu dalam kampung"


func open() -> void:
	if UI.modal_open:
		return
	var body := C.flow_body(400.0)
	var f := C.Flow.new()
	C.show_panel({"title": "Kad Ilmu", "body": body, "buttons": [], "wide": true}, f)
	_grid(body)
	while not f.aborted:
		await f.wait()


func _grid(body: VBoxContainer) -> void:
	C.clear(body)
	body.add_child(C.label("Kad dikumpul kerana belajar  ·  %d / %d" % [count(), _cards.size()], "LabelBold"))
	for t: String in _topic_order:
		var list: Array = _cards.filter(func(c): return c["topic"] == t)
		if list.is_empty():
			continue
		var n := list.filter(func(c): return has(str(c["id"]))).size()
		body.add_child(C.label("%s   %d / %d" % [str(_topic_label.get(t, t)), n, list.size()], "LabelTeal"))
		var g := GridContainer.new()
		g.columns = 4 if UI.viewport_size().x >= 700.0 else 3
		g.add_theme_constant_override("h_separation", 8)
		g.add_theme_constant_override("v_separation", 8)
		body.add_child(g)
		for c: Dictionary in list:
			var on := has(str(c["id"]))
			var b := Button.new()
			b.theme_type_variation = "ChoiceSah" if on else "ChoiceBtn"
			b.focus_mode = Control.FOCUS_NONE
			b.custom_minimum_size = Vector2(112, 118)
			b.clip_text = true
			b.text = str(c["title"]) if on else "? ? ?"
			b.add_theme_font_size_override("font_size", 13)
			b.icon = C.tex(C.img_key(str(c.get("img", "")))) if on else null
			b.expand_icon = true
			b.vertical_icon_alignment = VERTICAL_ALIGNMENT_TOP
			b.add_theme_constant_override("icon_max_width", 84)
			b.pressed.connect(func():
				AudioBus.sfx("klik")
				_detail(body, c))
			g.add_child(b)


func _detail(body: VBoxContainer, c: Dictionary) -> void:
	C.clear(body)
	var on := has(str(c["id"]))
	if on:
		body.add_child(C.label(str(c["title"]), "LabelBold"))
		var tex := C.tex(C.img_key(str(c.get("img", ""))))
		if tex:
			var tr := TextureRect.new()
			tr.texture = tex
			tr.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
			tr.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
			tr.custom_minimum_size = Vector2(0, 200)
			body.add_child(tr)
		body.add_child(C.label(str(c["body"])))
		var src := "Buku UPKK Itu Mudah  ·  m/s %s" % str(c["page"]) if c.get("page") else "Bukan dari buku"
		body.add_child(C.label(src, "LabelSmall"))
	else:
		body.add_child(C.label("Kad belum dibuka", "LabelBold"))
		body.add_child(C.label("Kad ini belum dibuka."))
		body.add_child(C.label(_from(c), "LabelSmall"))
	body.add_child(UI.button("Kembali", "ghost", func(): _grid(body)))
