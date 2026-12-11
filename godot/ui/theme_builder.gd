extends RefCounted
## Builds the brand Theme (port of web/src/ui/style.css). Source of truth for ui/theme.tres:
## regenerate with  Godot_console.exe --headless --path godot --script res://ui/make_theme.gd
## Type scale (brand book): 22 / 16 / 16 bold / 13 only.
## Wrong answers are NEVER red: use the batal grey-blue (ChoiceBatal / ToastBatal).

const TEAL := Color("186A72")
const TEAL_D := Color("0f4c52")
const NAVY := Color("0E1A33")
const LAMP := Color("E0A03C")
const LAMP_D := Color("a8752a")
const SAH := Color("2C8F5F")
const SAH_D := Color("1d6141")
const BATAL := Color("7A879B")
const CREAM := Color("F4EFE4")
const TEXT := Color("16202F")
const WHITE := Color.WHITE


static func box(bg: Color, radius: int = 14, lip: Color = Color(0, 0, 0, 0), lip_w: int = 0, border: Color = Color(0, 0, 0, 0), border_w: int = 0, pad := Vector4(16, 10, 16, 10), shadow: int = 0) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	if shadow > 0:  # soft drop shadow: lifts cards and buttons off the 3D scene
		s.shadow_color = Color(NAVY, 0.28)
		s.shadow_size = shadow
		s.shadow_offset = Vector2(0, ceili(shadow * 0.4))
	s.bg_color = bg
	s.set_corner_radius_all(radius)
	if border_w > 0:
		s.set_border_width_all(border_w)
		s.border_color = border
	if lip_w > 0:  # chunky bottom edge, the "drop-shadow lip" of the web kit
		s.border_width_bottom = maxi(lip_w, border_w)
		s.border_color = lip
	s.content_margin_left = pad.x
	s.content_margin_top = pad.y
	s.content_margin_right = pad.z
	s.content_margin_bottom = pad.w + lip_w
	s.anti_aliasing = true
	return s


static func _button(t: Theme, type_name: String, bg: Color, lip: Color, fg: Color) -> void:
	if type_name != "Button":
		t.set_type_variation(type_name, "Button")
	t.set_stylebox("normal", type_name, box(bg, 18, lip, 5, Color.TRANSPARENT, 0, Vector4(24, 12, 24, 12), 5))
	t.set_stylebox("hover", type_name, box(bg.lightened(0.12), 18, lip, 5, Color.TRANSPARENT, 0, Vector4(24, 12, 24, 12), 8))
	t.set_stylebox("pressed", type_name, box(bg.darkened(0.04), 18, lip, 1, Color.TRANSPARENT, 0, Vector4(24, 16, 24, 12), 2))
	t.set_stylebox("disabled", type_name, box(BATAL.lightened(0.3), 18, BATAL, 5, Color.TRANSPARENT, 0, Vector4(24, 12, 24, 12)))
	t.set_stylebox("focus", type_name, StyleBoxEmpty.new())
	for c in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color"]:
		t.set_color(c, type_name, fg)
	t.set_color("font_disabled_color", type_name, Color(1, 1, 1, 0.7))
	t.set_constant("h_separation", type_name, 8)


static func _panel(t: Theme, type_name: String, sb: StyleBox) -> void:
	t.set_type_variation(type_name, "PanelContainer")
	t.set_stylebox("panel", type_name, sb)


static func _label(t: Theme, type_name: String, size: int, color: Color) -> void:
	t.set_type_variation(type_name, "Label")
	t.set_font_size("font_size", type_name, size)
	t.set_color("font_color", type_name, color)


static func build() -> Theme:
	var t := Theme.new()
	t.default_font_size = 16

	# Buttons
	_button(t, "Button", TEAL, TEAL_D, WHITE)
	_button(t, "BtnGold", LAMP, LAMP_D, NAVY)
	_button(t, "BtnSah", SAH, SAH_D, WHITE)
	_button(t, "BtnGhost", WHITE, Color("cfc8b8"), TEXT)
	_button(t, "BtnClose", Color(1, 1, 1, 0.18), Color(1, 1, 1, 0.0), WHITE)
	_button(t, "Prompt", WHITE, Color(0, 0, 0, 0.25), TEXT)
	t.set_stylebox("normal", "Prompt", box(WHITE, 28, Color(0, 0, 0, 0.25), 5, Color.TRANSPARENT, 0, Vector4(18, 8, 22, 8)))
	t.set_stylebox("hover", "Prompt", box(Color("fffdf6"), 28, Color(0, 0, 0, 0.25), 5, Color.TRANSPARENT, 0, Vector4(18, 8, 22, 8)))
	t.set_stylebox("pressed", "Prompt", box(WHITE, 28, Color(0, 0, 0, 0.25), 2, Color.TRANSPARENT, 0, Vector4(18, 11, 22, 8)))
	# Quiz / choice rows (state variations are applied by UI.style_choice)
	for pair in [["ChoiceBtn", Color("e2dccd"), WHITE], ["ChoiceSah", SAH, Color("e3f3ea")], ["ChoiceBatal", BATAL, Color("eceff3")]]:
		var n: String = pair[0]
		t.set_type_variation(n, "Button")
		t.set_stylebox("normal", n, box(pair[2], 16, Color.TRANSPARENT, 0, pair[1], 3, Vector4(18, 14, 18, 14), 3))
		t.set_stylebox("hover", n, box(pair[2], 16, Color.TRANSPARENT, 0, TEAL if n == "ChoiceBtn" else pair[1], 3, Vector4(18, 14, 18, 14), 6))
		t.set_stylebox("pressed", n, box(pair[2], 16, Color.TRANSPARENT, 0, pair[1], 3, Vector4(18, 14, 18, 14), 1))
		t.set_stylebox("disabled", n, box(pair[2], 16, Color.TRANSPARENT, 0, pair[1], 3, Vector4(18, 14, 18, 14), 3))
		t.set_stylebox("focus", n, StyleBoxEmpty.new())
		for c in ["font_color", "font_hover_color", "font_pressed_color", "font_disabled_color", "font_focus_color"]:
			t.set_color(c, n, TEXT)
	t.set_type_variation("Dock", "Button")
	for s in ["normal", "hover", "pressed", "focus", "disabled"]:
		t.set_stylebox(s, "Dock", StyleBoxEmpty.new())
	t.set_font_size("font_size", "Dock", 13)
	for c in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color"]:
		t.set_color(c, "Dock", WHITE)
	t.set_color("font_outline_color", "Dock", Color(0, 0, 0, 0.8))
	t.set_constant("outline_size", "Dock", 4)
	t.set_constant("icon_max_width", "Dock", 56)
	t.set_constant("h_separation", "Dock", 0)

	# Panels
	_panel(t, "ModalPanel", box(CREAM, 26, Color("d9cfbb"), 9, Color.TRANSPARENT, 0, Vector4(0, 0, 0, 0), 28))  # sand lip + soft shadow
	var head := box(TEAL, 22, Color.TRANSPARENT, 0, Color.TRANSPARENT, 0, Vector4(22, 14, 12, 14))
	head.corner_radius_bottom_left = 0
	head.corner_radius_bottom_right = 0
	head.border_width_bottom = 5  # gold lamp stripe under every panel title
	head.border_color = LAMP
	_panel(t, "PanelHead", head)
	for c in [["Chip", Color(NAVY, 0.86), Color(1, 1, 1, 0.22)], ["ChipGold", LAMP, Color("ffd88a")], ["ChipTeal", TEAL, Color(1, 1, 1, 0.3)]]:
		var cb := box(c[1], 22, Color.TRANSPARENT, 0, c[2], 2, Vector4(16, 6, 16, 6), 4)
		_panel(t, c[0], cb)
	_panel(t, "NamePill", box(TEAL, 14, Color.TRANSPARENT, 0, Color.TRANSPARENT, 0, Vector4(14, 3, 14, 4)))
	_panel(t, "Objective", box(CREAM, 24, Color(0, 0, 0, 0.18), 4, LAMP, 3, Vector4(16, 7, 16, 7), 5))
	_panel(t, "Toast", box(NAVY, 12, Color(0, 0, 0, 0.25), 4, Color.TRANSPARENT, 0, Vector4(18, 9, 18, 9), 6))
	_panel(t, "ToastSah", box(SAH, 12, Color(0, 0, 0, 0.25), 4, Color.TRANSPARENT, 0, Vector4(18, 9, 18, 9), 6))
	_panel(t, "ToastGold", box(LAMP, 12, Color(0, 0, 0, 0.25), 4, Color.TRANSPARENT, 0, Vector4(18, 9, 18, 9), 6))
	_panel(t, "ToastBatal", box(BATAL, 12, Color(0, 0, 0, 0.25), 4, Color.TRANSPARENT, 0, Vector4(18, 9, 18, 9), 6))
	_panel(t, "DialogBox", box(CREAM, 22, Color(0, 0, 0, 0.25), 6, TEAL, 3, Vector4(20, 16, 20, 14), 18))
	_panel(t, "ArabBox", box(WHITE, 14, Color.TRANSPARENT, 0, Color.TRANSPARENT, 0, Vector4(10, 10, 10, 10)))
	_panel(t, "ArabMissing", box(Color(WHITE, 0.0), 10, Color.TRANSPARENT, 0, BATAL, 2, Vector4(14, 14, 14, 14)))
	_panel(t, "Dim", box(Color(NAVY, 0.45), 0, Color.TRANSPARENT, 0, Color.TRANSPARENT, 0, Vector4(0, 0, 0, 0)))
	_panel(t, "TitlePanel", box(Color(NAVY, 0.88), 0, Color.TRANSPARENT, 0, Color.TRANSPARENT, 0, Vector4(0, 0, 0, 0)))  # hud.gd adds the teal gradient on top
	_panel(t, "Dot", box(LAMP, 8, Color.TRANSPARENT, 0, Color.TRANSPARENT, 0, Vector4(0, 0, 0, 0)))

	# Text
	t.set_color("font_color", "Label", TEXT)
	_label(t, "LabelOnDark", 16, WHITE)
	_label(t, "LabelBold", 16, TEXT)
	_label(t, "LabelNavy", 16, NAVY)
	_label(t, "LabelTeal", 16, TEAL)
	_label(t, "LabelTitle", 22, WHITE)
	_label(t, "LabelGold", 22, LAMP)
	_label(t, "LabelSmall", 13, TEXT)
	_label(t, "LabelSmallLight", 13, Color(1, 1, 1, 0.85))
	_label(t, "LabelLogo", 22, WHITE)
	t.set_color("font_outline_color", "LabelLogo", NAVY)
	t.set_constant("outline_size", "LabelLogo", 14)
	t.set_color("font_shadow_color", "LabelLogo", Color(0, 0, 0, 0.35))
	t.set_constant("shadow_offset_y", "LabelLogo", 6)
	t.set_color("default_color", "RichTextLabel", TEXT)
	t.set_font_size("normal_font_size", "RichTextLabel", 16)
	t.set_font_size("bold_font_size", "RichTextLabel", 16)
	return t


## Runtime-only: fonts are applied here so theme.tres stays a pure generated file.
## Nunito (body, ExtraBold for bold text) and Fredoka (titles + buttons), both OFL, in assets/fonts/.
static func _weight(path: String, w: int) -> FontVariation:
	var f := FontVariation.new()
	f.base_font = load(path)
	f.variation_opentype = {TextServerManager.get_primary_interface().name_to_tag("wght"): w}
	return f


static func add_bold(t: Theme) -> void:
	# The web build has no system fonts to fall back on, so a glyph missing from Fredoka (≈, √) drew as a box there.
	var fred: FontFile = load("res://assets/fonts/Fredoka.ttf")
	var nun: FontFile = load("res://assets/fonts/Nunito.ttf")
	if fred and nun and fred.fallbacks.is_empty():
		fred.fallbacks = [nun]
	var body := _weight("res://assets/fonts/Nunito.ttf", 600)
	var bold := _weight("res://assets/fonts/Nunito.ttf", 800)
	var display := _weight("res://assets/fonts/Fredoka.ttf", 600)
	t.default_font = body
	ThemeDB.fallback_font = display  # the map and rumah signs draw with the fallback font
	ThemeDB.get_default_theme().default_font = display  # Label3D (signs, name tags) reads the engine default theme
	for n in ["LabelOnDark", "LabelBold", "LabelNavy", "LabelTeal"]:
		t.set_font("font", n, bold)
	for n in ["Button", "BtnGold", "BtnSah", "BtnGhost", "BtnClose", "Prompt", "ChoiceBtn", "ChoiceSah", "ChoiceBatal", "Dock", "LabelTitle", "LabelGold", "LabelLogo"]:
		t.set_font("font", n, display)
	t.set_font("bold_font", "RichTextLabel", bold)
