extends Node
## Tetapan: suara (voice) on/off, muzik & bunyi on/off, panduan on/off, change character once, repeat the start guide,
## credits, and "Padam simpanan" (reset save) behind a confirm panel. All buttons, no text input (red line 4).
## Writes State settings {suara, muzik, panduan}. AudioBus already honours `suara`; the music/sfx owner should read
## `muzik` (Bus event "tetapan_muzik" {value} is also fired for each toggle).
## Port of web/src/features/tetapan.js.

const RP := preload("res://features/roleplay/rp_util.gd")

var id := "tetapan"
var order := 30


func setup() -> void:
	RP.reg["tetapan"] = self
	Game.telefon.register({"id": "tetapan", "label": "Setting", "icon": "tetapan", "open": open})


func _put(key: String, v: bool) -> void:
	State.update("settings", func(s: Dictionary): s[key] = v)
	Bus.emit_event("tetapan_" + key, {"value": v})


## Credits panel (Tetapan and the start menu's "Kredit").
func kredit() -> void:
	await RP.panel({"title": "Kredit", "buttons": [{"label": "Tutup", "value": true, "kind": "ghost"}],
		"body": "[b]Fiqh Adventure: Dunia UPKK[/b]\n\nPermainan pendidikan untuk murid KAFA, berdasarkan buku [b]UPKK Itu Mudah: Skor 9A - Ibadah[/b].\n\nSemua teks Arab ialah imej daripada buku. Kandungan hukum diambil terus daripada buku, tidak dikarang oleh AI.\n\nDibangunkan oleh D_Blox untuk FlyHigh.\nVersi browser: Godot. Suara watak: ElevenLabs.\n\nMuzik (CC0, OpenGameArt): Brandon75689, cynicmusic, Cal McEachern, Kistol, Fupi, Cleyton Kauffman, Écrivain."})


func open() -> void:
	var body := VBoxContainer.new()
	body.add_theme_constant_override("separation", 8)
	var R := {}  # lambdas capture locals by value, so a lambda that re-calls itself must go through a reference
	R.render = func():
		for c in body.get_children():
			body.remove_child(c)
			c.queue_free()
		var st: Dictionary = State.get_v("settings")
		for t: Array in [["suara", "Suara watak"], ["muzik", "Muzik & bunyi"], ["panduan", "Panduan (penanda & objektif)"]]:
			var on: bool = st.get(t[0], true)
			var b := UI.button("Hidup" if on else "Mati", "sah" if on else "ghost", func():
				_put(t[0], not on)
				R.render.call())
			b.custom_minimum_size = Vector2(90, 48)
			body.add_child(RP.row(null, str(t[1]), "", b))
		var fs := _fs_kind()
		if fs == "ok":
			var fon := _fs_on()
			var fb := UI.button("Hidup" if fon else "Mati", "sah" if fon else "ghost", func():
				JavaScriptBridge.eval("fqFull.toggle()", true)
				await get_tree().create_timer(0.4).timeout
				R.render.call())
			fb.custom_minimum_size = Vector2(90, 48)
			body.add_child(RP.row(null, "Skrin penuh", "Sorok bar browser", fb))
		elif fs == "iphone":
			body.add_child(RP.row(null, "Skrin penuh", "iPhone: guna Tambah ke Skrin Utama", UI.button("Cara", "ghost", UI.panel_close.bind("skrin_penuh"))))
		var changed := int((State.get_v("watak") as Dictionary).get("changed", 0)) >= 1
		body.add_child(RP.row(null, "Tukar watak", "Sudah ditukar sekali" if changed else "Boleh ditukar sekali sahaja", UI.button("Tukar", "ghost", UI.panel_close.bind("watak"))))
		body.add_child(RP.row(null, "Ulang panduan permulaan", "Mak tunjuk langkah pertama semula", UI.button("Ulang", "ghost", UI.panel_close.bind("panduan"))))
		body.add_child(RP.row(null, "Tentang permainan", "Kredit", UI.button("Lihat", "ghost", UI.panel_close.bind("kredit"))))
		body.add_child(RP.row(null, "Mula semula", "Padam semua dan main dari awal", UI.button("Padam...", "ghost", UI.panel_close.bind("reset"))))
	R.render.call()
	var r: Variant = await RP.panel({"title": "Setting", "body": body, "wide": true, "buttons": [{"label": "Tutup", "value": null, "kind": "ghost"}]})
	match r:
		"skrin_penuh":
			await RP.panel({"title": "Skrin penuh di iPhone", "body": "Safari di iPhone tidak membenarkan skrin penuh untuk laman web. Caranya:\n1. Tekan butang Kongsi (kotak dengan anak panah ke atas).\n2. Pilih \"Tambah ke Skrin Utama\".\n3. Buka Fiqh Adventure dari ikon baharu di skrin utama.",
				"buttons": [{"label": "Faham", "value": true}]})
		"watak":
			await RP.reg["kedai"].tukar_jantina()
		"panduan":
			State.set_v("firstDone", {})
			RP.reg["guide"].restart()
		"kredit":
			await kredit()
			await open()
		"reset":
			var i := await UI.choice("Mula semula?", "Semua (Syiling, pakaian, rumah, kelas) akan dipadam dan permainan bermula semula.",
				["Tidak, batalkan", "Ya, padam semua"], {"closable": true})
			if i == 1:
				_reset()
			else:
				await open()


## State.reset() reloads the scene but the Clock autoload keeps its old hour, so put it back too (proposal: State.reset should do this).
func _reset() -> void:
	if Game.net:
		Game.net.leave()  # or the fresh game would keep running on the room's time
	Clock.running = false
	Clock.set_hour(5.75, 1)
	Game.started = false
	State.reset()


# ---------------------------------------------------------------- skrin penuh (Daniel): web_shell.html defines window.fqFull

## "ok" (can toggle), "iphone" (no API: explain Tambah ke Skrin Utama), "app" (already opened from the home screen), "none"
func _fs_kind() -> String:
	if not OS.has_feature("web"):
		return "none"
	var k: Variant = JavaScriptBridge.eval("window.fqFull ? fqFull.kind() : 'none'", true)
	return str(k) if k != null else "none"


func _fs_on() -> bool:
	return OS.has_feature("web") and bool(JavaScriptBridge.eval("window.fqFull ? fqFull.on() : false", true))
