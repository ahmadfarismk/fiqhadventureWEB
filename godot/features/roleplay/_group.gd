# Feature group "roleplay" (G-006): phone + apps, minimap, jobs, shop, house, daily tasks, first-time guide, vehicles, settings.
# Shared helpers live in rp_util.gd. telefon.gd (order 5) must stay first: it sets Game.telefon for the others.
const FEATURES: Array = [
	"res://features/roleplay/telefon.gd",
	"res://features/roleplay/peta.gd",
	"res://features/roleplay/kerja.gd",
	"res://features/roleplay/kedai.gd",
	"res://features/roleplay/rumah.gd",
	"res://features/roleplay/daily.gd",
	"res://features/roleplay/guide.gd",
	"res://features/roleplay/kompas.gd",
	"res://features/roleplay/kenderaan.gd",
	"res://features/roleplay/tetapan.gd",
]
