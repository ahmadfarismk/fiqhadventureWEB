extends RefCounted
## Procedural poses for Avatar (avatar.gd). Pure functions, no scene access.
##
## pose(anim, t) returns a Dictionary the avatar blends toward every frame:
##   joint name -> Vector3 euler DEGREES (x pitch, y yaw, z roll), joints = Avatar.JOINTS.
##     Limbs hang along -Y. Facing +Z, so a NEGATIVE x swings a limb FORWARD (arm raise, thigh lift),
##     a positive x on a shin bends the knee, a negative x on a forearm bends the elbow. Character right = -X.
##   "ik_r" / "ik_l": Vector3 wrist target in AVATAR space (kid scale, metres, origin between the feet).
##     When present the arm is solved by two-bone IK (so hands really reach mouth / nose / head / forearm).
##     "pole_r" / "pole_l": direction the elbow should point.
##   "y", "z": body offset (sit, crouch). "br": breathing. "eyes": 0 open .. 1 shut. "mouth": 0 closed .. 1 open.
##   "prop_pos" / "prop_rot": transform for the held-prop node (broom, book, box), when present.
## RED LINE 1: nothing in here is a prayer pose. Hands never fold on the chest, nothing bows or prostrates, and
## wuduk_doa keeps the palms low in front of the chest, away from the ears (not takbir).

const TAU_REP := TAU / 1.2            # wuduk loops are one 1.2 s repetition
const SX := 0.215                      # shoulder half-width
const SHY := 0.93                      # shoulder height (avatar space, standing)
const HIPX := 0.085
const HIPY := 0.62
const UPPER := 0.2                    # upper arm / forearm segment lengths (see avatar.gd)
const FORE := 0.18
const THIGH := 0.22
const SHIN := 0.34
const HEAD := Vector3(0, 1.18, 0)      # head centre (radius 0.2), face points +Z

const JOINTS := ["torso", "head", "arm_r", "fore_r", "hand_r", "arm_l", "fore_l", "hand_l",
	"leg_r", "shin_r", "foot_r", "leg_l", "shin_l", "foot_l"]


static func rest() -> Dictionary:
	var p := {}
	for j in JOINTS:
		p[j] = Vector3.ZERO
	p["arm_r"] = Vector3(3, 0, -6)
	p["arm_l"] = Vector3(3, 0, 6)
	p["fore_r"] = Vector3(-8, 0, 0)
	p["fore_l"] = Vector3(-8, 0, 0)
	p["y"] = 0.0
	p["z"] = 0.0
	p["br"] = 0.0
	p["eyes"] = 0.0
	p["mouth"] = 0.0
	return p


## Two-bone IK. sh = shoulder, tgt = wrist target, pole = elbow direction hint (all in the arm parent's space).
## Returns {up: Vector3 rad (pitch x, roll z), fore: Vector3 rad, elbow: Vector3}. Matches Node3D YXZ euler with y = 0.
static func solve(sh: Vector3, tgt: Vector3, pole: Vector3) -> Dictionary:
	var dv := tgt - sh
	var d := clampf(dv.length(), absf(UPPER - FORE) + 0.01, UPPER + FORE - 0.004)
	var dir := dv.normalized()
	var ca := clampf((UPPER * UPPER + d * d - FORE * FORE) / (2.0 * UPPER * d), -1.0, 1.0)
	var perp := pole - dir * pole.dot(dir)
	perp = perp.normalized() if perp.length() > 1e-4 else Vector3.DOWN
	var elbow := sh + dir * (UPPER * ca) + perp * (UPPER * sin(acos(ca)))
	var u := (elbow - sh).normalized()
	var f := (sh + dir * d - elbow).normalized()
	var phi := asin(clampf(u.x, -1.0, 1.0))
	var th := atan2(-u.z, -u.y)
	var bu := Basis(Vector3.RIGHT, th) * Basis(Vector3.BACK, phi)
	var fl := bu.inverse() * f
	return {"up": Vector3(th, 0.0, phi), "fore": Vector3(atan2(-fl.z, -fl.y), 0.0, asin(clampf(fl.x, -1.0, 1.0))), "elbow": elbow}


static func _sm(x: float) -> float:
	x = clampf(x, 0.0, 1.0)
	return x * x * (3.0 - 2.0 * x)


static func _ik(p: Dictionary, side: String, tgt: Vector3, pole: Vector3 = Vector3.ZERO) -> void:
	p["ik_" + side] = tgt
	if pole == Vector3.ZERO:
		pole = Vector3(-0.6 if side == "r" else 0.6, -1.0, -0.5)
	p["pole_" + side] = pole


## Mirror x for the left-handed version of a "right" pose: v(x) -> x * k.
static func _m(v: Vector3, k: float) -> Vector3:
	return Vector3(v.x * k, v.y, v.z)


static func pose(anim: String, t: float) -> Dictionary:
	var p := rest()
	var ph := t * TAU_REP
	match anim:
		"idle":
			p["br"] = sin(t * 1.9)
			(p["arm_r"] as Vector3).x += sin(t * 1.1) * 2.0
			(p["arm_l"] as Vector3).x -= sin(t * 1.1) * 2.0
			p["head"] = Vector3(sin(t * 0.8) * 1.5, sin(t * 0.55) * 4.0, sin(t * 0.7) * 1.5)
			p["torso"] = Vector3(0, sin(t * 0.55) * 1.5, 0)
		"walk", "run":
			var run := anim == "run"
			var w := t * (13.0 if run else 9.5)
			var s := sin(w)
			var amp := 48.0 if run else 30.0
			p["leg_r"] = Vector3(-s * amp, 0, 0)
			p["leg_l"] = Vector3(s * amp, 0, 0)
			p["shin_r"] = Vector3(maxf(0.0, cos(w)) * (85.0 if run else 38.0), 0, 0)
			p["shin_l"] = Vector3(maxf(0.0, -cos(w)) * (85.0 if run else 38.0), 0, 0)
			p["foot_r"] = Vector3(-maxf(0.0, -s) * 12.0, 0, 0)
			p["foot_l"] = Vector3(-maxf(0.0, s) * 12.0, 0, 0)
			var aa := 38.0 if run else 26.0
			p["arm_r"] = Vector3(s * aa, 0, -5)
			p["arm_l"] = Vector3(-s * aa, 0, 5)
			p["fore_r"] = Vector3(-(70.0 if run else 14.0) - maxf(0.0, -s) * 12.0, 0, 0)
			p["fore_l"] = Vector3(-(70.0 if run else 14.0) - maxf(0.0, s) * 12.0, 0, 0)
			p["torso"] = Vector3(-(9.0 if run else 2.5), -s * (8.0 if run else 5.0), 0)
			p["head"] = Vector3(0, s * (6.0 if run else 3.0), 0)
			p["y"] = absf(cos(w)) * (0.055 if run else 0.03) - 0.02
			p["br"] = 0.3
		"sit":
			p["y"] = -0.215
			p["z"] = -0.04
			p["leg_r"] = Vector3(-90, 0, -3)
			p["leg_l"] = Vector3(-90, 0, 3)
			p["shin_r"] = Vector3(88, 0, 0)
			p["shin_l"] = Vector3(88, 0, 0)
			p["foot_r"] = Vector3(2, 0, 0)
			p["foot_l"] = Vector3(2, 0, 0)
			_ik(p, "r", Vector3(-0.15, 0.52, 0.17), Vector3(-1, -0.4, -0.3))
			_ik(p, "l", Vector3(0.15, 0.52, 0.17), Vector3(1, -0.4, -0.3))
			p["br"] = sin(t * 1.9)
			p["head"] = Vector3(2 + sin(t * 0.7), sin(t * 0.5) * 3.0, 0)
		"talk":
			_ik(p, "r", Vector3(-0.2 + sin(t * 3.1) * 0.04, 0.92 + sin(t * 4.3) * 0.05, 0.36 + sin(t * 2.3) * 0.03), Vector3(-1, -0.6, -0.2))
			(p["arm_l"] as Vector3).x += sin(t * 2.0) * 3.0
			p["head"] = Vector3(2.0 + sin(t * 3.6) * 4.0, sin(t * 1.3) * 5.0, sin(t * 1.9) * 2.0)
			p["torso"] = Vector3(0, sin(t * 1.3) * 3.0, 0)
			p["mouth"] = absf(sin(t * 9.0)) * (0.55 + 0.35 * sin(t * 2.3 + 1.0))
			p["br"] = sin(t * 2.2)
		"wave":
			_ik(p, "r", Vector3(-0.33 + sin(t * 9.0) * 0.07, 1.33, 0.08), Vector3(-1, -0.2, -0.6))
			p["head"] = Vector3(0, 6, -5)
			p["torso"] = Vector3(0, 0, 2)
			p["br"] = sin(t * 2.0)
		"point":
			_ik(p, "r", Vector3(-0.16, 1.0, 0.55), Vector3(-0.6, -1.0, 0))
			p["torso"] = Vector3(-2, -8, 0)
			p["head"] = Vector3(0, -6, 0)
			p["br"] = sin(t * 2.0)
		"clap":
			var g := 0.5 + 0.5 * sin(t * TAU / 0.42)
			_ik(p, "r", Vector3(-(0.025 + 0.085 * g), 0.98, 0.32), Vector3(-1, -0.7, -0.1))
			_ik(p, "l", Vector3(0.025 + 0.085 * g, 0.98, 0.32), Vector3(1, -0.7, -0.1))
			p["head"] = Vector3(-2, 0, sin(t * TAU / 0.84) * 2.0)
			p["y"] = -absf(sin(t * TAU / 0.42)) * 0.01
		"think":
			_ik(p, "r", Vector3(-0.045, 1.0, 0.19), Vector3(-0.8, -1, -0.3))
			p["head"] = Vector3(4, -8, 8)
			p["torso"] = Vector3(0, 0, 0)
			(p["arm_l"] as Vector3).z = 10
			p["eyes"] = 0.0
			p["br"] = sin(t * 1.9)
		"sweep":
			var sw := sin(t * 4.6)
			var gx := sw * 0.07
			var gz := 0.34 + sw * 0.05
			_ik(p, "r", Vector3(-0.1 + gx, 0.92, gz), Vector3(-1, -0.6, -0.3))
			_ik(p, "l", Vector3(0.11 + gx, 0.78, gz - 0.05), Vector3(1, -0.6, -0.3))
			p["torso"] = Vector3(11 + sw * 2.0, sw * 7.0, 0)
			p["head"] = Vector3(10, -sw * 4.0, 0)
			p["leg_r"] = Vector3(-sw * 6.0, 0, 0)
			p["leg_l"] = Vector3(sw * 6.0, 0, 0)
			p["prop_pos"] = Vector3(gx, 0.86, gz + 0.02)
			p["prop_rot"] = Vector3(-34 + sw * 4.0, sw * 8.0, 0)
			p["prop"] = "broom"
		"carry":
			_ik(p, "r", Vector3(-0.14, 0.74, 0.36), Vector3(-1, -0.6, -0.2))
			_ik(p, "l", Vector3(0.14, 0.74, 0.36), Vector3(1, -0.6, -0.2))
			p["torso"] = Vector3(-4, 0, 0)
			p["prop_pos"] = Vector3(0, 0.84, 0.46)
			p["prop_rot"] = Vector3.ZERO
			p["prop"] = "box"
			p["br"] = sin(t * 2.0)
		"read":
			_ik(p, "r", Vector3(-0.14, 0.78, 0.3), Vector3(-1, -0.7, -0.2))
			_ik(p, "l", Vector3(0.14, 0.78, 0.3), Vector3(1, -0.7, -0.2))
			p["head"] = Vector3(16 + sin(t * 0.8) * 1.5, 0, 0)
			p["prop_pos"] = Vector3(0, 0.84, 0.36)
			p["prop_rot"] = Vector3(-32, 0, 0)
			p["prop"] = "book"
			p["br"] = sin(t * 1.9)
		"write":
			_ik(p, "r", Vector3(-0.07 + sin(t * 3.0) * 0.02, 0.84, 0.36 + sin(t * 4.1) * 0.015), Vector3(-1, -0.7, 0))
			_ik(p, "l", Vector3(0.14, 0.82, 0.32), Vector3(1, -0.7, -0.1))
			p["torso"] = Vector3(8, 0, 0)
			p["head"] = Vector3(20, -4 + sin(t * 1.1) * 2.0, 0)
			p["prop_pos"] = Vector3(0.08, 0.84, 0.36)
			p["prop_rot"] = Vector3(-8, 0, 0)
			p["prop"] = "paper"
		_:
			if anim.begins_with("wuduk_"):
				_wuduk(p, anim, ph, t)
	return p


# ---------------------------------------------------------------- wuduk (one 1.2 s repetition each)

static func _wuduk(p: Dictionary, anim: String, ph: float, t: float) -> void:
	p["br"] = sin(t * 1.9)
	var s := sin(ph)
	match anim:
		"wuduk_niat":
			# Standing, hands relaxed low in front (NOT clasped, NOT on the chest), a small calm nod.
			_ik(p, "r", Vector3(-0.2, 0.64, 0.21), Vector3(-1, -0.8, -0.3))
			_ik(p, "l", Vector3(0.2, 0.64, 0.21), Vector3(1, -0.8, -0.3))
			p["head"] = Vector3(6.0 + 6.0 * (0.5 - 0.5 * cos(ph)), 0, 0)
			p["eyes"] = 0.15
		"wuduk_tangan_pergelangan":
			# Both hands wash to the wrists: forearms forward, palms rubbing past each other.
			var r := sin(ph * 2.0) * 0.045
			_ik(p, "r", Vector3(-0.05, 0.76, 0.33 + r), Vector3(-1, -0.7, -0.2))
			_ik(p, "l", Vector3(0.05, 0.76, 0.33 - r), Vector3(1, -0.7, -0.2))
			p["torso"] = Vector3(5, 0, 0)
			p["head"] = Vector3(10, 0, 0)
			p["hand_r"] = Vector3(0, 0, 0)
		"wuduk_kumur":
			# Right hand cups water to the mouth, head tips back and rinses, then lowers.
			var l := _sm(sin(ph) * 1.6 + 0.2)
			_ik(p, "r", Vector3(-0.05, lerpf(0.78, 1.0, l), lerpf(0.26, 0.21, l)), Vector3(-1, -0.7, -0.4))
			p["head"] = Vector3(lerpf(8.0, -12.0, l), sin(ph * 5.0) * 3.0 * l, sin(ph * 6.0) * 3.0 * l)
			p["mouth"] = 0.25 * l
			p["eyes"] = 0.1 * l
		"wuduk_hidung":
			# Right hand sniffs water into the nose, left hand then blows it out.
			var rr := _sm(sin(ph) * 1.8)
			var ll := _sm(-sin(ph) * 1.8)
			_ik(p, "r", Vector3(-0.04, lerpf(0.78, 1.06, rr), lerpf(0.26, 0.2, rr)), Vector3(-1, -0.7, -0.4))
			_ik(p, "l", Vector3(0.04, lerpf(0.78, 1.06, ll), lerpf(0.26, 0.2, ll)), Vector3(1, -0.7, -0.4))
			p["head"] = Vector3(-4.0 * rr + 7.0 * ll, 0, 0)
			p["eyes"] = 0.2 * maxf(rr, ll)
		"wuduk_muka":
			# Both cupped hands wash the face, sweeping up and down the cheeks.
			var u := sin(ph * 2.0) * 0.05
			_ik(p, "r", Vector3(-0.1, 1.03 + u, 0.2), Vector3(-1, -0.2, -0.3))
			_ik(p, "l", Vector3(0.1, 1.03 + u, 0.2), Vector3(1, -0.2, -0.3))
			p["head"] = Vector3(-3, sin(ph * 2.0) * 3.0, 0)
			p["eyes"] = 0.85
		"wuduk_tangan_kanan":
			_forearm_wash(p, ph, 1.0)
		"wuduk_tangan_kiri":
			_forearm_wash(p, ph, -1.0)
		"wuduk_kepala":
			# Right hand wipes from the forehead back over the head.
			var m := 0.5 - 0.5 * cos(ph)        # 0 forehead .. 1 crown
			_ik(p, "r", Vector3(-0.05, lerpf(1.3, 1.37, m), lerpf(0.13, -0.04, m)), Vector3(-1, -0.4, -0.1))
			p["head"] = Vector3(-2, 0, 0)
		"wuduk_telinga":
			# Fingers wipe the ears ONE SIDE AT A TIME (right ear, then left): never both hands at the ears at once,
			# so it cannot be mistaken for takbir.
			var er := _sm(sin(ph) * 2.0)
			var el := _sm(-sin(ph) * 2.0)
			var q := sin(ph * 6.0) * 0.012
			_ik(p, "r", Vector3(-0.1, 0.8, 0.28).lerp(Vector3(-0.225, 1.08 + q, -0.03), er), Vector3(-0.5, -1, -0.5))
			_ik(p, "l", Vector3(0.1, 0.8, 0.28).lerp(Vector3(0.225, 1.08 + q, -0.03), el), Vector3(0.5, -1, -0.5))
			p["head"] = Vector3(0, 6.0 * (er - el), 5.0 * (er - el))
		"wuduk_kaki_kanan":
			_foot_wash(p, ph, 1.0)
		"wuduk_kaki_kiri":
			_foot_wash(p, ph, -1.0)
		"wuduk_doa":
			# Du'a: palms open and slightly raised in front of the chest, held a hand-width apart and upright.
			# Deliberately NOT takbir (hands never go beside the ears) and NOT hands folded.
			var b := sin(ph) * 0.006
			_ik(p, "r", Vector3(-0.15, 0.82 + b, 0.29), Vector3(-1, -0.8, -0.2))
			_ik(p, "l", Vector3(0.15, 0.82 + b, 0.29), Vector3(1, -0.8, -0.2))
			p["hand_r"] = Vector3(-35, 0, 0)
			p["hand_l"] = Vector3(-35, 0, 0)
			p["head"] = Vector3(-7, 0, 0)
			p["eyes"] = 0.2


## Wash the forearm (hand to elbow) of the MAIN arm with the other hand. k = 1 right main, -1 left main.
static func _forearm_wash(p: Dictionary, ph: float, k: float) -> void:
	var main := "r" if k > 0 else "l"
	var off := "l" if k > 0 else "r"
	var wr := _m(Vector3(-0.13, 0.78, 0.46), k)                  # main wrist, arm held out in front, palm down
	var pole := _m(Vector3(-1, -0.7, -0.1), k)
	_ik(p, main, wr, pole)
	var sh := Vector3(SX * (-1.0 if k > 0 else 1.0), SHY, 0.0)
	var el := (solve(sh, wr, pole) as Dictionary)["elbow"] as Vector3
	var g := 0.5 - 0.5 * cos(ph)                               # 0 wrist .. 1 elbow, then back
	var on := wr.lerp(el, g)
	_ik(p, off, on + _m(Vector3(0.07, 0.075, 0.0), k), _m(Vector3(1, -0.5, -0.2), k))
	p["torso"] = Vector3(4, _m(Vector3(0, 6, 0), k).y * -k, 0)
	p["head"] = Vector3(12, 0, 0)


## Wash the MAIN foot (lifted forward) with the other hand; the main hand steadies the knee. k = 1 right foot.
static func _foot_wash(p: Dictionary, ph: float, k: float) -> void:
	var main := "r" if k > 0 else "l"
	var off := "l" if k > 0 else "r"
	var hipx := HIPX * (-1.0 if k > 0 else 1.0)
	var drop := -0.17                                          # crouch on the standing leg so the hands can reach
	var th := -85.0
	var sn := 30.0
	var hip := Vector3(hipx, HIPY + drop, 0.0)
	var knee := hip + THIGH * Vector3(0, -cos(deg_to_rad(th)), -sin(deg_to_rad(th)))
	var dshin := Vector3(0, -cos(deg_to_rad(th + sn)), -sin(deg_to_rad(th + sn)))
	var ankle := knee + SHIN * dshin
	p["y"] = drop
	p["leg_" + main] = Vector3(th, 0, 0)
	p["shin_" + main] = Vector3(sn, 0, 0)
	p["foot_" + main] = Vector3(-20, 0, 0)
	p["leg_" + off] = Vector3(-55, 0, 0)
	p["shin_" + off] = Vector3(95, 0, 0)
	p["foot_" + off] = Vector3(-40, 0, 0)
	p["torso"] = Vector3(38, 0, 0)
	p["head"] = Vector3(-14, 0, 0)
	var g := 0.5 - 0.5 * cos(ph)                               # hand rubs mid-shin <-> ankle and back
	var on := knee.lerp(ankle, lerpf(0.3, 0.8, g))
	_ik(p, off, on + Vector3(_m(Vector3(0.02, 0.0, 0.0), k).x, 0.045, -0.035), _m(Vector3(0.8, -0.2, 0.2), k))
	_ik(p, main, knee + Vector3(0.0, 0.07, -0.02), _m(Vector3(-1, -0.2, -0.1), k))
