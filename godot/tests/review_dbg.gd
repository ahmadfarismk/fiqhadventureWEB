extends "res://tests/review_base.gd"
const C := preload("res://features/ibadah/common.gd")
func run() -> void:
	var ss = feat("solat_sunat")
	Clock.set_hour(9.0, 3)
	C.wuduk_set(true, "selesai")
	await wait(1.0)
	print("DBG hour=", Clock.hour, " solat=", C.solat, " praying=", C.solat._praying, " target=", C.solat.target(), " time_ok=", ss._time_ok("dhuha"), " done=", ss._done(), " niat=", not ss._niat_for("dhuha").is_empty())
	print("DBG avail=", ss.available("dhuha"))
