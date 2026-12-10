extends Node
## THE map layout, straight port of web/src/world/anchors.js. Metres; +x east, +z south, y up. Child avatar ~1.4 m.
## Points are Vector2(x, z). Use Map.v3(p) to get a world Vector3.

const SIZE := 320.0
const HALF := 160.0

## c = centre, size = footprint (w, d), door = just outside the door (where the prompt sits)
const PLACES := {
	"rumahSaya": {"c": Vector2(-38, 40), "size": Vector2(12, 10), "door": Vector2(-38, 34), "label": "Rumah Saya"},
	"masjid": {"c": Vector2(0, -78), "size": Vector2(36, 30), "door": Vector2(0, -61), "label": "Masjid Kampung Ilmu"},
	"wuduk": {"c": Vector2(26, -54), "size": Vector2(12, 8), "door": Vector2(26, -49), "label": "Tempat Wuduk"},
	"surau": {"c": Vector2(-62, -24), "size": Vector2(14, 12), "door": Vector2(-62, -17), "label": "Surau"},
	"sekolah": {"c": Vector2(64, 8), "size": Vector2(22, 14), "door": Vector2(64, 16), "label": "Sekolah KAFA"},
	"perpustakaan": {"c": Vector2(64, -38), "size": Vector2(18, 14), "door": Vector2(64, -30), "label": "Perpustakaan"},
	"kedai": {"c": Vector2(-84, 12), "size": Vector2(14, 10), "door": Vector2(-84, 18), "label": "Kedai Baju"},
	"kedaiRuncit": {"c": Vector2(-24, 4), "size": Vector2(10, 8), "door": Vector2(-24, 9), "label": "Kedai Runcit"},
	"padang": {"c": Vector2(22, 52), "size": Vector2(36, 26), "door": Vector2(22, 38), "label": "Padang Riadah"},
	"tasik": {"c": Vector2(-112, 62), "size": Vector2(40, 30), "door": Vector2(-88, 62), "label": "Tasik"},
	"balai": {"c": Vector2(18, 8), "size": Vector2(10, 10), "door": Vector2(18, 14), "label": "Balai Raya"},
}

## The kampung row of houses players can claim (9 per server): [{id, c, door}]
var RUMAH: Array = []

const POINTS := {
	"spawn": Vector2(-38, 30),
	"wudukPaip": [Vector2(20, -52), Vector2(23, -52), Vector2(26, -52), Vector2(29, -52), Vector2(32, -52)],  # taps (stand here, face -z)
	"masjidSaf": Vector2(0, -76),
	"masjidMimbar": Vector2(0, -90),
	"surauSaf": Vector2(-62, -26),
	"kelasPapan": Vector2(64, 4),
	"pustakaKaunter": Vector2(64, -36),
	"kedaiKaunter": Vector2(-84, 10),
	"sapuStesen": Vector2(10, -40),
	"rumahKatil": Vector2(-41, 43),
	"balaiPapan": Vector2(18, 10),
}

## [x1, z1, x2, z2, width]
const ROADS := [
	[-150, 24, 150, 24, 7],
	[0, 24, 0, -58, 6],
	[-150, 100, 150, 100, 6],
	[-52, 24, -52, 100, 5],
	[50, 24, 50, -38, 5],
	[-62, 24, -62, -16, 5],
	[46, 24, 46, 100, 5],
]


func _ready() -> void:
	for i in 9:
		RUMAH.append({"id": "rumah_%d" % (i + 1), "c": Vector2(-100 + i * 24, 112), "door": Vector2(-100 + i * 24, 106)})


## Vector2 (x, z) -> Vector3 (x, y, z)
func v3(p: Vector2, y: float = 0.0) -> Vector3:
	return Vector3(p.x, y, p.y)
