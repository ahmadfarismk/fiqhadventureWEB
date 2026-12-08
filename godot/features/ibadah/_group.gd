# Feature group "ibadah" (G-005): Kad Ilmu, wuduk simulation, kelas, kuiz, kamus, solat.
# Each feature: extends Node, `var id`, `var order`, `func setup()`. Shared helpers: common.gd (preload as C).
const FEATURES: Array = [
	preload("res://features/ibadah/kad_ilmu.gd"),
	preload("res://features/ibadah/latihan.gd"),
	preload("res://features/ibadah/wuduk.gd"),
	preload("res://features/ibadah/kelas.gd"),
	preload("res://features/ibadah/kuiz.gd"),
	preload("res://features/ibadah/kamus.gd"),
	preload("res://features/ibadah/solat.gd"),
	preload("res://features/ibadah/solat_sunat.gd"),
]
