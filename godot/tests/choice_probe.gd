extends "res://tests/review_base.gd"
func run() -> void:
	var got := [-9]
	var f := func(): got[0] = await UI.choice("Siapa kamu?", "Pilih watak kamu.", ["Budak lelaki", "Budak perempuan"])
	f.call()
	await wait(0.6)
	key(KEY_DOWN); await wait(0.2)
	await shot("choice_focus")
	key(KEY_ENTER); await wait(0.5)
	print("CHOICE picked ", got[0])
