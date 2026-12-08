extends Node
## SOLAT SUNAT (G-012): port of Roblox SolatService.SUNAT + SolatSunatMula + AcaraService.SunatAvailable.
## Rules: needs valid wuduk (NOT consumed), mata only (never Syiling, red line 3), once per jenis per game day, no record when missed.
## Presentation = the fardhu flow in solat.gd (saf, niat image, veil with rakaat dots): nobody is ever shown praying (red line 1).
## Content: niat rumi/makna/arab keys come ONLY from data/ibadah_solat.json NIAT (book m/s 15-24); Dhuha niat from ibadah_kelas
## silibus_sunat_1 (arab "dhuha").  Nothing is written here that the book data does not hold (red line 7).
##
## GAPS (flagged for the orchestrator):
##  - The Godot game has no Hijri / acara calendar yet. Tarawih, Witir, Aidilfitri, Aidiladha and Gerhana are gated by
##    State keys that nothing sets yet: "acara_aktif" ("ramadan" | "aidilfitri" | "aidiladha"), "acara_hari" (1 = first day),
##    "gerhana" (bool). Until the acara system sets them, only Dhuha appears.
##  - POINTS (5) and TARAWIH_RAKAAT (8) are the Roblox config values (AcaraConfig), not in godot/data.
##  - The one-line book notes (SUNAT_NOTA) and Witir's final one-rakaat niat (niat.rakaatAkhir) are not shown yet.
##  - Dhuha window is derived from the Clock: Subuh window end (sunrise) + 28 min (book m/s 16 "lebih kurang 28 minit") to Zohor.

const C := preload("res://features/ibadah/common.gd")

var id := "solat_sunat"
var order := 61

const POINTS := 5
const TARAWIH_RAKAAT := 8
const MALAM_FROM := 20.8     # after Isyak
const MALAM_TO := 5.5
const PAGI_FROM := 6.5
const PAGI_TO := 12.0
## jenis -> {label key in ibadah_solat LABEL (or label), rakaat, kad}
const JENIS: Dictionary = {
	"dhuha": {"label": "Solat Sunat Dhuha", "rakaat": 2},
	"tarawih": {"rakaat": TARAWIH_RAKAAT, "kad": "acara_islam_03"},
	"witir": {"rakaat": 2},
	"aidilfitri": {"rakaat": 2, "kad": "acara_islam_04"},
	"aidiladha": {"rakaat": 2, "kad": "acara_islam_05"},
	"gerhana": {"rakaat": 2, "kad": "acara_islam_02"},
}

var _niat: Dictionary = {}
var _labels: Dictionary = {}
var _dhuha_niat: Dictionary = {}


func setup() -> void:
	var d: Dictionary = Data.table("ibadah_solat")
	_niat = d.get("NIAT", {})
	_labels = d.get("LABEL", {})
	for l: Dictionary in Data.table("ibadah_kelas").get("LESSONS", []):
		if l["id"] == "silibus_sunat_1" and not l.get("niatDhuha", []).is_empty():
			_dhuha_niat = l["niatDhuha"][0]
	for jenis: String in JENIS:
		for pair: Array in [["masjid", Map.POINTS["masjidSaf"]], ["surau", Map.POINTS["surauSaf"]]]:
			Game.interact.add({"id": "sunat_%s_%s" % [jenis, pair[0]], "at": pair[1], "radius": 3.2,
				"label": _nama(jenis), "enabled": func(): return available(jenis), "on_use": _mula.bind(jenis, pair[0])})


func _nama(jenis: String) -> String:
	return str(JENIS[jenis].get("label", _labels.get(jenis, jenis)))


func _done() -> Dictionary:
	var s: Variant = State.get_v("sunat")
	return s if s is Dictionary else {}


func _niat_for(jenis: String) -> Dictionary:
	if jenis == "dhuha":
		if _dhuha_niat.is_empty():
			return {}
		return {"arab": str(_dhuha_niat["arab"]), "rumi": "", "makna": str(_dhuha_niat["label"])}
	return _niat.get(jenis, {})


## True hours test; from > to wraps midnight.
static func _in_hours(h: float, from: float, to: float) -> bool:
	return (h >= from and h < to) if from <= to else (h >= from or h < to)


func _time_ok(jenis: String) -> bool:
	var h := Clock.hour
	var acara: Variant = State.get_v("acara_aktif")
	match jenis:
		"dhuha":
			var w0: Dictionary = Clock.WAKTU[0]
			return _in_hours(h, float(w0["clock"]) + float(w0["window"]) / 60.0 + 28.0 / 60.0, float(Clock.WAKTU[1]["clock"]))
		"tarawih", "witir":
			return acara == "ramadan" and _in_hours(h, MALAM_FROM, MALAM_TO)
		"aidilfitri", "aidiladha":
			return acara == jenis and int(State.get_v("acara_hari") if State.get_v("acara_hari") != null else 0) == 1 and _in_hours(h, PAGI_FROM, PAGI_TO)
		"gerhana":
			return State.get_v("gerhana") == true  # unset (null) = no eclipse; bool(null) errors and kills every prompt that frame
	return false


## Prompt is on when: the event/time allows, not yet done today, witir after tarawih, wuduk valid, and no fardhu is owed now.
func available(jenis: String) -> bool:
	if C.solat == null or C.solat._praying or not C.solat.target().is_empty() or not _time_ok(jenis):
		return false
	var d := _done()
	if int(d.get(jenis, -1)) == Clock.day:
		return false
	if jenis == "witir":
		# the night wraps midnight: tarawih counts if it was done tonight (today, or yesterday before dawn)
		var t := int(d.get("tarawih", -1))
		if not (t == Clock.day or (Clock.hour < MALAM_TO and t == Clock.day - 1)):
			return false
	return not _niat_for(jenis).is_empty()


func _mula(jenis: String, where: String) -> void:
	if not available(jenis):
		return
	if not C.wuduk_has():  # same neutral refusal as fardhu: nothing lost, the prompt comes back
		var c := C.batal_copy(str(State.get_v("wudukSebab") if State.get_v("wudukSebab") != null else "default"))
		UI.toast("%s. %s" % [c["title"], c["body"]], "batal", 5.0)
		return
	var nama := _nama(jenis)
	var ok: bool = await C.solat.run_sunat(where, nama, _niat_for(jenis), int(JENIS[jenis]["rakaat"]))
	if not ok:
		return  # backed out: nothing recorded
	var m: Dictionary = _done().duplicate()
	m[jenis] = Clock.day
	State.set_v("sunat", m)
	State.add_mata(POINTS, "sunat")
	if JENIS[jenis].has("kad"):
		C.kad_give(str(JENIS[jenis]["kad"]))
	Bus.emit_event("solat_sunat_selesai", {"jenis": jenis})
	UI.toast("Alhamdulillah. %s selesai. +%d mata." % [nama, POINTS], "sah", 4.0)
