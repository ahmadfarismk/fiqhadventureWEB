extends "res://tests/review_base.gd"
## Kelas: picker, a short lesson, the longest lesson (Rehat).
var _seen := {"v": false}
func done_fn() -> Callable:
	_seen["v"] = false
	return func():
		if feat("kelas")._ov != null: _seen["v"] = true
		return _seen["v"] and feat("kelas")._ov == null
func run() -> void:
	var k = feat("kelas")
	var rows: Array = []
	for l: Dictionary in k._lessons:
		var pl: Dictionary = k._plan(l)
		rows.append([str(l["id"]), pl["items"].size(), pl["parts"].size()])
	rows.sort_custom(func(a, b): return a[1] > b[1])
	for r in rows: print("LESSON ", r)
	Game.player.teleport(Map.v3(Map.POINTS["kelasPapan"] + Vector2(0, 5), 0.5), PI)
	await wait(0.6)
	print("STEP open")
	k.open_board()
	await wait(1.5)
	print("STEP opened modal=", UI.modal_open)
	UI._dialog_press(); await wait(0.5); UI._dialog_press()
	print("STEP pressed")
	print("STEP enter")
	await wait(1.5)
	print("STEP pre-shot modal=", UI.modal_open)
	await shot("kelas_picker"); audit("kelas_picker")
	var shortest: String = "d1_ceramah_aurat"
	var longest: String = "silibus_hadas"
	print("SHORT ", shortest, " LONG ", longest)
	UI.panel_close(shortest)
	await wait(1.0)
	print("SEATPOS ", Game.player.global_position, " solid=", solid_at(Game.player.global_position), " seated=", Game.player.get("seated"))
	await shot("kelas_seated")
	await autoplay("kelas_short", 100.0, 30, done_fn())
	await wait(1.0)
	await shot("kelas_after_short"); audit("kelas_after_short")
	print("KELAS state after short: ", State.get_v("kelas").get(shortest, {}))
	if UI.modal_open:
		UI.panel_close(longest)
		await wait(1.0)
		await autoplay("kelas_long", 300.0, 40, done_fn())
