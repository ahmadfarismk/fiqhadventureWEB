# G-003 avatar report (2026-12-01)
Procedural chibi characters, desktop gl_compatibility visual checks done (lineups, face close-ups, all 12 wuduk anims front+side). Selftest OK.
Files: godot/avatar/{avatar.gd (class Avatar), avatar_anim.gd (poses + 2-bone arm IK), avatar_presets.gd, lineup.tscn/.gd}.
API: Avatar.new_avatar(preset id | look dict); Avatar.PRESETS; Avatar.ANIMS (25); apply_look; play(anim, blend); await play_once(a) (~1.2 s rep); set_emote(neutral|happy|think|surprised|sleepy|proud); lengan_gulung / kaki_gulung / set_wuduk_ready(bool); set_headwear(type, color); auto_props; point(hand_r|hand_l|head|foot_r|foot_l|mouth|prop).
Presets (20): pemain_L, pemain_P, mak, abah, adik_iman, aisyah, hafiz, ustaz_hakim, ustazah_aminah, pak_bilal, imam, kak_sofia, abang_faiz, pak_long, pak_hamid, encik_faiz, extra_1..4.
Red-line review asked: wuduk_tangan_kanan/kiri (forearm held in front at waist — from straight front could resemble hands on chest), wuduk_kaki_* (38° torso lean, one foot lifted). No prayer poses exist; wuduk_doa palms low, away from ears; telinga one ear at a time.
Limits: foot wash reaches mid-shin; rigid skirt cone; sit has no bench; 39–48 meshes/avatar.
Lineup: `Godot_console --path godot res://avatar/lineup.tscn` (Space next anim, E emote, G gulung, H headwear, P props).
Daniel: Blender glTF characters with the same 15-joint + 6 attach-point contract; toon/outline shading; finger hands; bench + sit fit; tudung drape; NPC LOD.
