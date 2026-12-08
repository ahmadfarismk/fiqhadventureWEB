# Feature group "roleplay" (G-006): phone + apps, minimap, jobs, shop, house, daily tasks, first-time guide, vehicles, settings.
# Shared helpers live in rp_util.gd. telefon.gd (order 5) must stay first: it sets Game.telefon for the others.
const FEATURES: Array = [
	preload("res://features/roleplay/telefon.gd"),
	preload("res://features/roleplay/peta.gd"),
	preload("res://features/roleplay/kerja.gd"),
	preload("res://features/roleplay/kedai.gd"),
	preload("res://features/roleplay/rumah.gd"),
	preload("res://features/roleplay/daily.gd"),
	preload("res://features/roleplay/guide.gd"),
	preload("res://features/roleplay/kompas.gd"),
	preload("res://features/roleplay/kenderaan.gd"),
	preload("res://features/roleplay/tetapan.gd"),
]
