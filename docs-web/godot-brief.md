# GODOT BRIEF — Fiqh Adventure: Dunia UPKK (Godot edition, browser + multiplayer)

Decided 2026-12-01 (Faris): move the browser edition from Three.js (`web/`, now the **reference build**) to **Godot 4.7.2**, in `godot/`.
Repo: https://github.com/ahmadfarismk/fiqhadventureWEB (Faris + Daniel). Goals this round: richer story, better character models,
a **visible wuduk simulation**, properly adapted solat / kerja / kelas, and **multiplayer**.

Godot: `C:\Program Files\Godot\Godot_console.exe` (4.7.2, web export templates installed, use the **nothreads** web template so it runs on itch.io without COOP/COEP headers).
- Renderer: **gl_compatibility** (required for web). No Forward+-only features (no SDFGI, no volumetric fog, no compute).
- Check scripts: `Godot_console.exe --headless --path godot --import` then `Godot_console.exe --headless --path godot --quit-after 300` (prints parse/runtime errors). Fix every error you cause.
- Web build: `Godot_console.exe --headless --path godot --export-release "Web" ../build/web/index.html`. Serve `build/web` (launch config "godot-web", port 8060) and test in the Browser pane.
- Language: **GDScript, static typing where cheap.** No C#, no GDExtension (web).

## Sources (READ, port faithfully)
- The Three.js reference build `web/src/**` — every feature already works there; port its flow, then make it richer.
- Content data already converted to JSON: `godot/data/*.json` (verbatim from the Roblox Luau configs). Load via the `Data` autoload: `Data.get("ibadah_wuduk").STEPS`.
- Roblox source (rojo syncback): `C:\Users\faris\AppData\Local\Temp\claude\f9ddd02de5d3f74c\b3e9a979-0872-4972-b27e-cc2b97323f0b\scratchpad\place\` (`rs/Shared/Config/*.luau`, `sss/Services/*.luau`).
- Design: `The-Ibadah-Build-v0.3.md`; UI rules `src/Kampung_Sah_UI_Brand_Book_v1.0.md`. Story spec (this round): `agent-context/game-designer/godot-story-spec.md`.
- Assets: `godot/assets/img/*.webp` (225 pictures, same base names as `web/public/img/*.png`), `godot/assets/arab/<key>.png` (54 verified book Arabic images), `godot/assets/voice/*.mp3` + `index.json` (id → file).

## RED LINES (non-negotiable)
1. No avatar/NPC ever shown performing **solat** (no qiyam-with-hands-folded, ruku', sujud, tahiyat pose or animation). Solat is shown through UI: panels, niat image, rakaat/step cards, camera on the saf/mihrab, the character just stands or sits. **Wuduk IS allowed and must be animated** (washing is not prayer).
2. No random-chance rewards (no gacha, crates, spins, rarity, random payouts). Fixed formulas only.
3. Rewards attach to learning, never to real worship. Prayer gives `mata`/streak only, never Syiling. Money only from work.
4. **No text input anywhere**: never use `LineEdit`, `TextEdit`, `CodeEdit`, or `DisplayServer.virtual_keyboard_show`. Multiplayer chat = preset quick-chat phrases only; names = preset name pick lists.
5. All Arabic is a verified book image (`UI.arab(key)`). Never a Label with Arabic text, never typed, never AI-generated.
6. Wrong answers are neutral: batal grey-blue `#7A879B`, soft sfx `salah`. No red, no buzzer, nothing lost.
7. **No AI-generated religious content.** Rulings, steps, niat, dalil, quiz Q&A come VERBATIM from `godot/data/*.json`. You may write story/dialogue AROUND it. Missing → "(kandungan menyusul)" and flag it in your report.
8. No purchase path / real-money icons.
Also: UI language Bahasa Melayu, kids 11–12, tablet-friendly (touch). Type scale 22 / 16 / 16 bold / 13 only.
Brand colours: primary teal `#186A72`, navy `#0E1A33`, lamp gold `#E0A03C`, sah green `#2C8F5F`, batal `#7A879B`, bahaya `#B4442E` (never for wrong answers), cream `#F4EFE4`, text `#16202F`.

## Layout + ownership (one writer per path)
| Path | Owner |
|---|---|
| `godot/project.godot`, `export_presets.cfg`, `main.tscn/.gd`, `autoload/*`, `core/*`, `ui/*`, `data/*` | core (orchestrator-owned after G-001; propose changes) |
| `godot/avatar/*` | avatar agent |
| `godot/world/*` | world agent |
| `godot/features/ibadah/*` | ibadah agent |
| `godot/features/roleplay/*` | roleplay agent |
| `godot/features/cerita/*` | story agent |
| `godot/net/*`, `server/*` | net agent |
| `godot/assets/*` | add new files in your own sub-folder (`assets/<agent>/`); never edit shared ones |

## Engine contract (built by G-001; every feature codes against this)
**Autoloads**
- `Bus` — signal hub: `Bus.emit_event(name: String, data := {})`, `Bus.on(name, callable)`, `await Bus.wait(name)`. Event names as in the web build: `game_start`, `clock_minute`, `clock_day`, `waktu_azan`, `waktu_tamat`, `state_<key>`, `ui_modal`, `zone_enter/exit`, `wuduk_sah`, `wuduk_batal`, `solat_selesai`, `kelas_selesai`, `kad_unlock`, `kerja_selesai`, `cerita_*`.
- `State` — save in `user://save.json`. `get_v(key)`, `set_v(key, v)`, `update(key, fn)`, `add_wang(n, sebab)`, `add_mata(n, sebab)`. Same fields as `web/src/core/state.js`. Features may add namespaced keys.
- `Clock` — same model as `web/src/core/clock.js` (WAKTU windows, 1.5 s per game minute, night ×3): `hour`, `day`, `hari`, `label()`, `pause(reason)/resume(reason)`, `open_window()`, `next_waktu()`, `set_hour(h)` (debug).
- `Data` — `Data.get(name)` returns the parsed JSON dict from `res://data/<name>.json`.
- `AudioBus` — `sfx(name)` ('klik','betul','salah','syiling','buka','kad','air','azan_chime'), `await voice(id, text)` (plays the mp3 from `assets/voice/index.json`, else waits reading time), `music(name)`.
- `UI` — CanvasLayer kit (all widgets styled by `ui/theme.tres`): `toast(text, kind)`, `objective(text)`, `await panel({title, body (String BBCode or Control), image, buttons:[{label,value,kind}], closable, wide})`, `await choice(title, prompt, options, {image})` → index, `await dialog([{who, text, voice, face}])`, `arab(key)` → Control, `await fade(on)`, `dock(slot, {icon, label, on_click})`, `slot(name)` (top_left, top_center, top_right, left, right, bottom_left, bottom_center, bottom_right), `modal_open`.
- `Map` — anchors, a straight port of `web/src/world/anchors.js` (PLACES, RUMAH, POINTS, ROADS, MAP). Metres, +x east, +z south, y up. Child avatar ≈ 1.4 m.
- `Game` — runtime refs: `Game.player`, `Game.world`, `Game.camera`, `Game.interact`, `Game.net` (null offline), `Game.telefon`.
**Interaction**: `Game.interact.add({id, at: Vector2(x,z), radius, label, enabled: Callable, on_use: Callable})` (E key / tap button), `Game.interact.zone({...})`.
**Player** (`core/player.gd`, CharacterBody3D + SpringArm camera, WASD/arrows, Shift run, mouse/touch drag look, on-screen joystick on touch): `teleport(pos, yaw)`, `face_towards(pos)`, `freeze()/unfreeze()`, `set_seated(b)`, `avatar` (the Avatar node, see below), `camera_focus(target: Node3D or Vector3, dist, pitch)` / `camera_release()` for cinematic shots.
**Avatar API** (`godot/avatar/avatar.gd`, built by the avatar agent; core ships a placeholder with the same API):
`Avatar.new_avatar(look: Dictionary) -> Node3D`; `avatar.apply_look(look)`; `avatar.play(anim: String, blend := 0.2)`; `avatar.play_once(anim) -> await`; `avatar.set_emote(...)`.
`look` = `{gender: "L"|"P", skin, baju, seluar|kain, kopiah|tudung (color or null), hair, age: "kanak"|"remaja"|"dewasa"|"warga"}`.
Animation names (fixed): `idle`, `walk`, `run`, `sit`, `talk`, `wave`, `point`, `clap`, `think`, `sweep`, `carry`, `read`, `write`, plus wuduk set `wuduk_niat`, `wuduk_tangan_pergelangan`, `wuduk_kumur`, `wuduk_hidung`, `wuduk_muka`, `wuduk_tangan_kanan`, `wuduk_tangan_kiri`, `wuduk_kepala`, `wuduk_telinga`, `wuduk_kaki_kanan`, `wuduk_kaki_kiri`, `wuduk_doa` (hands raised slightly, NOT a prayer pose). Nothing else prayer-like may exist.
**Features**: `main.gd` loads `res://features/<group>/_group.gd` for groups `ibadah`, `roleplay`, `cerita` (each owned by its agent). `_group.gd` returns `const FEATURES := [preload("res://features/ibadah/wuduk.gd"), ...]`; each feature script `extends Node`, `var id := "wuduk"`, `var order := 50`, `func setup() -> void`, optional `_process`.
**Multiplayer** (`Game.net`): offline by default; features call `Game.net.broadcast(event, data)` / listen `Bus.on("net_" + event, ...)` only through the net agent's API, always null-safe (`if Game.net: ...`).

## Voice
New NPC lines → `godot/data/voice_<agent>.json` `[{id, who, text}]`, pass `voice: id` to `UI.dialog`. Orchestrator generates the mp3s (ElevenLabs Malay). Keep lines ≤ 2 short sentences, natural Malaysian Malay for kids. Never voice Arabic.
Cast: Ustaz Hakim, Ustazah Aminah, Pak Bilal Osman, Imam Haji Rahman, Mak, Kak Sofia (perpustakaan), Abang Faiz (kedai), Pak Long Karim, Pak Hamid, Encik Faiz, friends Aisyah + Hafiz.

## Done means
Headless check has zero errors from your files, the web export runs in the Browser pane with no console errors, red lines hold, and you write `agent-context/<your-folder>/report.md`: what works, what is placeholder, flagged content, proposals for core files, and **tasks Daniel could pick up** in your area.
