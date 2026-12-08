extends "res://tests/review_tour7.gd"
## G-021: re-runs review_tour7 (kedai buy, vehicle ride + Shift + auto-dismount, sapu/pustaka/baju shifts, balik 22:00, Dhuha)
## but saves frames to build/fulltest/.
const FOUT := "C:/Users/faris/Documents/Projects/D_Blox/flyhigh/Ibadah UPKK/build/fulltest/"


func shot(n: String) -> void:
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(FOUT + "t7_" + n + "_" + tag + ".png")


func _dhuha() -> void:
	Clock._azan_at.clear()   # earlier parts jump the clock and leave a fardhu window open, which blocks Dhuha
	Clock._fired.clear()
	await super._dhuha()
