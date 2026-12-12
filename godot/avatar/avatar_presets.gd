extends RefCounted
## Look sheet (spec section 7) as data. Used by avatar.gd as Avatar.PRESETS.
##
## Look keys (all optional, see avatar.gd for how each is used):
##   gender "L"|"P", age "kanak"|"remaja"|"dewasa"|"warga", size (extra scale multiplier), build (torso width mult)
##   skin, style "melayu"|"kurung"|"kemeja"|"tshirt"|"jubah"|"vest", baju, vest, seluar, kain, samping, apron
##   headwear "songkok"|"kopiah"|"serban"|"tudung"|"none" + headwear_color (alias: tudung / kopiah)
##   hair "short"|"messy"|"none" + hair_color, beard "none"|"stubble"|"trim"|"full", beard_color, moustache (color)
##   glasses bool, blush bool, face_round float, shoe (color), bag (color), lanyard (color)
## All clothes are long-sleeved / long-hemmed (aurat). Female teens/adults always have tudung.
## Colours come from the brand palette in the spec; skin tones vary across the cast.

const BLACK := "#1B1B1F"
const GREY := "#A8A8AC"
## KAFA uniform (FlyHigh character art, Dec 2026): white baju + green samping / kain, white shoes.
const KAFA_PUTIH := "#F1EEF6"
const KAFA_HIJAU := "#1F7A44"

const DATA := {
	"pemain_L": {"gender": "L", "age": "kanak", "skin": "#D9A07A", "style": "melayu", "baju": KAFA_PUTIH, "seluar": KAFA_PUTIH,
		"samping": KAFA_HIJAU, "headwear": "none", "hair": "short", "hair_color": BLACK, "shoe": KAFA_PUTIH, "bag": BLACK},
	"pemain_P": {"gender": "P", "age": "kanak", "skin": "#D9A07A", "style": "kurung", "baju": KAFA_PUTIH, "kain": KAFA_HIJAU,
		"headwear": "tudung", "headwear_color": KAFA_PUTIH, "hair": "none", "shoe": KAFA_PUTIH},
	"mak": {"gender": "P", "age": "dewasa", "skin": "#CF9772", "style": "kurung", "baju": "#C47B5E", "kain": "#C47B5E",
		"headwear": "tudung", "headwear_color": "#F4EFE4", "hair": "none"},
	"abah": {"gender": "L", "age": "dewasa", "skin": "#C58F68", "style": "melayu", "baju": "#24324A", "seluar": "#24324A",
		"samping": "#E0A03C", "headwear": "songkok", "headwear_color": "#16202F", "hair": "short", "hair_color": BLACK,
		"beard": "stubble"},
	"adik_iman": {"gender": "L", "age": "kanak", "size": 0.8, "skin": "#DDAA85", "style": "tshirt", "baju": "#6FA89A",
		"seluar": "#6B7280", "headwear": "none", "hair": "short", "hair_color": "#2A2420"},
	"aisyah": {"gender": "P", "age": "kanak", "skin": "#E0B08A", "style": "kurung", "baju": "#3FA7B0", "kain": "#3FA7B0",
		"headwear": "tudung", "headwear_color": "#F4EFE4", "hair": "none", "bag": "#E0A03C"},
	"hafiz": {"gender": "L", "age": "kanak", "skin": "#C98F65", "style": "kemeja", "baju": "#E0A03C", "seluar": "#3F4A5C",
		"headwear": "none", "hair": "messy", "hair_color": BLACK, "face_round": 1.06},
	"ustaz_hakim": {"gender": "L", "age": "dewasa", "skin": "#D4A27E", "style": "melayu", "baju": "#F4EFE4", "seluar": "#24324A",
		"headwear": "songkok", "headwear_color": "#16202F", "hair": "short", "hair_color": BLACK, "beard": "trim"},
	"ustazah_aminah": {"gender": "P", "age": "dewasa", "skin": "#E0B08A", "style": "kurung", "baju": "#186A72", "kain": "#186A72",
		"headwear": "tudung", "headwear_color": "#F4EFE4", "hair": "none", "glasses": true},
	"pak_bilal": {"gender": "L", "age": "warga", "skin": "#B87A55", "style": "melayu", "baju": "#186A72", "seluar": "#24324A",
		"headwear": "kopiah", "headwear_color": "#16202F", "hair": "short", "hair_color": GREY, "moustache": GREY},
	"imam": {"gender": "L", "age": "warga", "skin": "#D4A27E", "style": "jubah", "baju": "#F2ECE0",
		"headwear": "serban", "headwear_color": "#FFFFFF", "hair": "short", "hair_color": "#EDEDED", "beard": "full",
		"beard_color": "#F0F0F0", "moustache": "#F0F0F0"},
	"kak_sofia": {"gender": "P", "age": "remaja", "skin": "#EBC3A0", "style": "kurung", "baju": "#8E6FB0", "kain": "#1F2D4D",
		"headwear": "tudung", "headwear_color": "#0E1A33", "hair": "none", "glasses": true},
	"abang_faiz": {"gender": "L", "age": "remaja", "skin": "#C98F65", "style": "kemeja", "baju": "#6FA89A", "seluar": "#B8A47A",
		"headwear": "none", "hair": "short", "hair_color": BLACK, "lanyard": "#F4EFE4"},
	"pak_long": {"gender": "L", "age": "dewasa", "skin": "#B87A55", "style": "melayu", "baju": "#6B8E5A", "seluar": "#3F4A5C",
		"headwear": "kopiah", "headwear_color": "#F2F2F2", "hair": "short", "hair_color": BLACK, "build": 1.22,
		"beard": "stubble"},
	"pak_hamid": {"gender": "L", "age": "warga", "skin": "#A56B48", "style": "vest", "baju": "#8A8D93", "vest": "#D98C3A",
		"seluar": "#3F4A5C", "headwear": "songkok", "headwear_color": "#16202F", "hair": "short", "hair_color": GREY,
		"moustache": GREY},
	"encik_faiz": {"gender": "L", "age": "dewasa", "skin": "#D4A27E", "style": "kemeja", "baju": "#5B8DB8", "seluar": "#24324A",
		"headwear": "songkok", "headwear_color": "#0E1A33", "hair": "short", "hair_color": BLACK, "glasses": true,
		"lanyard": "#E0A03C"},
	"extra_1": {"gender": "L", "age": "dewasa", "skin": "#C58F68", "style": "kemeja", "baju": "#6B8E5A", "seluar": "#4A5060",
		"headwear": "kopiah", "headwear_color": "#F2F2F2", "hair": "short", "hair_color": BLACK},
	"extra_2": {"gender": "P", "age": "dewasa", "skin": "#DDAA85", "style": "kurung", "baju": "#8A8D93", "kain": "#8A8D93",
		"headwear": "tudung", "headwear_color": "#B9BCC2", "hair": "none"},
	"extra_3": {"gender": "L", "age": "remaja", "skin": "#B87A55", "style": "tshirt", "baju": "#C79A4B", "seluar": "#3F4A5C",
		"headwear": "songkok", "headwear_color": "#16202F", "hair": "messy", "hair_color": BLACK},
	"extra_4": {"gender": "P", "age": "remaja", "skin": "#E0B08A", "style": "kurung", "baju": "#2C3B5E", "kain": "#2C3B5E",
		"headwear": "tudung", "headwear_color": "#2C3B5E", "hair": "none", "blush": true},
}
