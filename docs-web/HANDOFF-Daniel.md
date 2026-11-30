# Handoff for Daniel: Fiqh Adventure: Dunia UPKK (Godot edition)

Hi Daniel. This is the browser and multiplayer rebuild of the Roblox game, now in **Godot 4.7.2**.

## Get running in 5 minutes

1. Install Godot **4.7.2** (standard, not .NET) and its export templates. Use Editor → Manage Export Templates → Download.
2. Clone the repo, then in Godot click Import and select `godot/project.godot`. The first import takes about a minute.
3. Press F5 to play. Keys:
   - WASD or arrows to walk, Shift to run, E to interact.
   - Drag to turn the camera, wheel to zoom.
   - F3 shows FPS and F4 opens the UI demo.
4. Multiplayer, run locally:
   ```
   cd server
   npm install
   node index.js
   ```
   The server starts on port 9080. Open two game windows, choose **Main Bersama**, then **Buat Bilik** in one window and **Sertai** in the other.
5. Web build:
   ```
   Godot_console --headless --path godot --export-release "Web" ../build/web/index.html
   ```
   Then serve `build/web`, for example with `python -m http.server 8060 --directory build/web`.
6. Smoke test:
   ```
   Godot_console --headless --path godot -- --selftest
   ```

## Read these (short)

- `docs-web/godot-brief.md`: **the red lines** (they are non-negotiable, because this is a religious-education game for kids aged 11–12), folder ownership and the engine contract.
- `docs-web/reports/godot-core.md`: the core API as it is actually built (autoloads `Bus`, `State`, `Clock`, `Data`, `AudioBus`, `UI`, `Map`, `Game`).
- `docs-web/godot-story-spec.md`: the design (story, wuduk sim, solat, kelas, kerja, multiplayer).
- `docs-web/TASKS.md`: **your task list** (the D-xx rows) and Faris's.

## The red lines, in one breath

- No character is ever shown praying. Wuduk animation is fine.
- No random rewards.
- Prayer never pays money.
- **No text input anywhere.** No LineEdit or TextEdit, so names and chat are presets only.
- Arabic appears only as the verified book images (`UI.arab(key)`).
- Wrong answers are grey-blue, never red.
- No AI-written religious content. Rulings come only from `godot/data/*.json`.
- No purchases.

## How the code is laid out

| Folder | What |
|---|---|
| `godot/autoload/` | Global services (see the core report). |
| `godot/core/` | Player, camera, touch controls, interaction prompts, HUD. |
| `godot/ui/` | Theme and brand colours. |
| `godot/avatar/` | Procedural characters plus animations. `Avatar.new_avatar("ustaz_hakim")`. |
| `godot/world/` | The kampung, built in code around the anchors in `autoload/map.gd`. |
| `godot/features/<group>/` | Gameplay features. Each group has `_group.gd` listing its feature scripts. |
| `godot/net/`, `server/` | Multiplayer client and the Node WebSocket relay. |
| `godot/data/` | Book content as JSON (verbatim, do not edit wording) and `voice_*.json` line lists. |
| `godot/assets/` | Images (webp), Arabic book images (png) and voice mp3s. |
| `web/` | The older Three.js version, kept as reference. |

## Working together

- Take a D-xx task by writing your name next to it in `docs-web/TASKS.md` and pushing. Work on a branch `daniel/<task>`, then open a PR.
- Stay inside the folder your task names. For shared core files (`autoload`, `core`, `main.gd`, `project.godot`), message Faris first.
- New NPC lines go into `godot/data/voice_<area>.json` as `{id, who, text}`. Faris generates the ElevenLabs Malay voices.
- Never edit wording in `godot/data/ibadah_*.json`. It is verbatim from the book.
