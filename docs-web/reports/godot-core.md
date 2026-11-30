# G-001 report: Godot engine core (saved by orchestrator, 2026-12-01)

Status: done. `--import` and a headless run are clean, and `-- --selftest` passes. The Web export (nothreads) runs: title screen, Main, HUD, F3 FPS, F4 UI demo.
To export again: `Godot_console.exe --headless --path godot --export-release "Web" ../build/web/index.html` (launch config `godot-web`, port 8060).

## API as implemented (differences from godot-brief.md)
- **Bus**: `emit_event(name, data := {})`, `on(name, callable)`, `off`, `await wait(name) -> Dictionary`. A callable takes 0 or 1 argument (the data dict).
  Core events: `game_start`, `clock_minute {hour}`, `clock_day {day}`, `waktu_azan {waktu}`, `waktu_tamat {waktu}`, `state_<key> {key,value}`, `state_change`, `wang_delta {n,sebab}`, `mata_delta`, `ui_modal {open}`, `zone_enter/exit {id}`.
- **State**: `get_v`, `set_v`, `update(key, fn)`, `add_wang(n, sebab)`, `add_mata(n, sebab)`, `solat_done(day, waktu_id)`, `save_soon()`, `write_now()`, `reset()`, `data`.
  In `update`, fn mutates a dict or array in place, or returns a new value for plain types.
  **Per-day maps use `str(day)` keys** (JSON). The save lives in `user://save.json`, which is IndexedDB on the web.
- **Clock**: `hour`, `day`, `hari`, `paused`, `is_night`, `running`, `speed`, `label()`, `pause/resume(reason)`, `set_hour(h, day := -1)`, `open_window() -> {waktu, remaining}|{}`, `next_waktu()`, `WAKTU`, `HARI`. `running` stays false until Main is pressed.
- **Data**: use `Data.table(name)`. `Data.get(name)` also works through `_get`, but `table` is the unambiguous form.
- **AudioBus**: `sfx(klik|betul|salah|syiling|buka|kad|air|azan_chime)`, `await voice(id, text := "")`, `stop_voice()`, `has_voice(id)`. `music(name)` is a stub.
- **UI**:
  - `toast(text, kind, seconds)` and `objective(text)`.
  - `await panel({title, body, image, buttons, closable, wide})` returns null on X or Esc. `UI.panel_close(value)` closes it.
  - `await choice(...) -> int` returns -1 if closed. `style_choice(btn, ""|"sah"|"batal")`.
  - `await dialog([{who, text, voice, face, auto}])`.
  - `arab(key, max_h := 160)` and `await fade(on, s)`.
  - `dock(slot, {icon, label, on_click})`.
  - `button(label, kind, on_press)`, `chip(text, kind)`, `chip_set`.
  - `tex(key)` loads `res://assets/img/<key>.webp`.
  - `slot(name)`, `add_to(name, node)`, `modal_open`, `root`, `viewport_size()`.
- **Map**: `PLACES`, `POINTS`, `ROADS`, `RUMAH`, `SIZE`, `HALF`, `v3(Vector2, y)`. **Points are Vector2(x, z).**
- **Game**: `player`, `world`, `camera`, `interact`, `net`, `telefon`, `started`, `is_touch`, `debug_hour(h, day)`. Input actions are registered in `Game._setup_input()`.
- **Player** (CharacterBody3D):
  - Placement: `teleport(pos: Vector3, yaw := NAN)`, `face_towards(pos)`.
  - Control: `freeze/unfreeze` (counter), `frozen`, `set_seated(b)`.
  - Animation: `hold_anim(name)` and `release_anim()`.
  - Camera: `camera_focus(target, dist := 5, pitch := 0.3, yaw := NAN)`, `camera_release()`, `avatar`, `camera`.
  - Avatars face +Z.
- **Interact**: `add({id, at: Vector2, radius := 2.2, label, key, enabled, on_use})`, `zone({id, at, radius | box: Rect2, on_enter, on_exit})`, `remove(id)`, `await run(fn)`, `busy`.
- **World** (placeholder): `build(root)`, `ground_at(x, z)`, `npc(cfg {id,name,at: Vector2,look,anim}) -> Avatar`, `marker(Vector3)`, `clear_marker()`, optional `set_time(hour)`. Collision layer 1; the player is on layer 2 and masks layer 1.
- **Features**: `main.gd` loads `res://features/{ibadah,roleplay,cerita,net}/_group.gd`, sorts them by `order`, adds each as a child named by `id`, then calls `setup()`.
- **Smoke test**: `Godot_console.exe --headless --path godot -- --selftest`.

## Traps
1. Call `Data.table()`. A static `Data.get()` binds to `Object.get`.
2. Animated-flag WebP files fail to import in Godot. The orchestrator re-encoded 26 of them as static on 2026-12-01.
3. There is no `cover.webp` yet.
4. The Browser pane runs at about 1 fps when hidden, so tweens look slow there.
5. The default font has no emoji, so use plain words.

## Daniel tasks (core/UI)
1. Fonts: Nunito Regular and ExtraBold in `ui/fonts/`, wired in `theme_builder.gd`; regenerate with `--script res://ui/make_theme.gd`.
2. A static title cover image.
3. Music and ambience in `AudioBus.music()`, plus a real azan sound.
4. A real-device touch pass (joystick, pinch, landscape).
5. A layout pass at phone and tablet sizes.
6. A pause menu on Esc.
7. Camera polish: fade occluders and smooth focus transitions.
