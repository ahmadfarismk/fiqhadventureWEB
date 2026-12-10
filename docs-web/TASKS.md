# Task split: Faris and Daniel

Updated 2026-12-01. Owner key: **F** = Faris (with Claude agents), **D** = Daniel.
Rule: one owner per folder at a time (see the table in `godot-brief.md`). To work in someone else's folder, ask first in the group chat, then take it.

## Done this round (F, Claude agents)

| Id | What | Folder |
|---|---|---|
| G-001 | Godot engine core: autoloads, UI kit, HUD, player, camera, touch, interaction, web export | `godot/autoload`, `core`, `ui`, `main.*` |
| G-002 | Design spec: story, wuduk sim, solat, kelas, kerja, multiplayer, look sheet | `docs-web/godot-story-spec.md` |
| G-003 | Characters and animations (incl. the full wuduk animation set) | `godot/avatar` |
| G-004 | World: kampung, masjid, tempat wuduk, sekolah, day/night | `godot/world` |
| G-005 | Ibadah: wuduk simulation, solat, kelas, kad ilmu, kuiz, kamus | `godot/features/ibadah` |
| G-006 | Roleplay: telefon, peta, kerja minigames, kedai, rumah, harian, kenderaan, tetapan | `godot/features/roleplay` |
| G-007 | Multiplayer: Node relay server, lobby, remote players, quick-chat, emotes | `server/`, `godot/net`, `godot/features/net` |
| G-008 | Story: prologue, Bab 1–2 scripted, Bab 3–7 as data | `godot/features/cerita` |
| G-010 | Hosting and cost research (rooms of 10) | `docs-web/hosting-research.md` |
| G-011 | Daily login reward, screen compass, balik rumah 22:00, Misi Hari Ini list | `godot/features/roleplay` |
| G-012 | Sunat prayers (Dhuha live; event ones wait for acara) + azan audio hook | `godot/features/ibadah` |
| G-013 | Living kampung: villagers, kids, chickens, cat, NPC look/wave, `set_life_level` | `godot/world` |
| G-015 | Kuiz: stars, best-score banner, ustaz reactions (voiced), page hint | `features/ibadah/kuiz.gd` |
| G-016 | Kelas: chapters + Rehat + resume, picker ticks/minutes, reactions, page hint | `features/ibadah/kelas.gd` |
| G-017 | Latihan (wuduk order, aurat sort) + Kad Ilmu collection screen | `features/ibadah/latihan.gd`, `kad_ilmu.gd` |
| G-014 | Lesson content audit (100% match with Roblox) + fun ideas | `docs-web/reports/content-audit.md`, `godot/tests/` |

Each agent's notes on what works and what is still placeholder are in `docs-web/reports/`.

## Daniel: self-contained tasks, roughly highest value first

| Id | Task | Folder (Daniel locks it) | Done when |
|---|---|---|---|
| D-01 (Daniel, in progress) | **Host the multiplayer server.** Deploy `server/` to Render, Fly.io or Railway with wss:// (TLS). Put the URL in `godot/net/servers.json` as "production". | `server/`, `godot/net/servers.json` | Two phones on different networks join the same room. |
| D-02 | **Publish the web build.** Export Web (nothreads) and upload to itch.io (or GitHub Pages). Check load time, then shrink anything big (voice mp3 bitrate, images). | `export_presets.cfg` (coordinate with F) | A public link plays on a phone and a laptop. |
| D-03 | **Fonts.** Add Nunito Regular and ExtraBold to `godot/ui/fonts/`, wire them in `ui/theme_builder.gd`, then regenerate `theme.tres` (`--script res://ui/make_theme.gd`). | `godot/ui/` | The whole UI uses Nunito. |
| D-04 (syakir, music built, ambience later: `bgm-plan.md`) | **Music and ambience.** Fill in `AudioBus.music()` with crossfade: kampung day, night, masjid, kelas. Use a soft azan chime (not a full azan recording until it is approved). Licensed or CC0 audio only. | `godot/autoload/audio_bus.gd`, `godot/assets/audio/` | Music changes by place and time, and the Tetapan toggle works. |
| D-05 | **Bab 3–7 and the Hari Ilmu epilogue.** Script them in `features/cerita/bab.json` the same way Bab 1–2 are done. Write dialogue only around book content. Faris approves before merge. | `godot/features/cerita/bab.json` | Every chapter can be played start to end. |
| D-06 | **Real-device touch pass.** Phone and tablet, landscape: joystick size, interact button, pinch zoom, browser gestures, safe areas. | `godot/core/touch_controls.gd` | A 2-minute session on a tablet feels fine. |
| D-07 | **Pause menu (Esc) and settings polish.** | `godot/core/` (coordinate with F) | Pausing stops the clock and freezes the player. |
| D-08 | **Optional: Blender character models.** Rigged glTF kids and adults to replace the procedural avatars, keeping the same `Avatar` API and animation names. Never make prayer animations. | `godot/avatar/` (after G-003 is merged) | A preset swaps to glTF with no feature changes. |
| D-09 | **Optional: Blender masjid.** Import the existing mosque model (`blender/masjid_sendayan`) as glTF into the world. | `godot/world/` (coordinate with F) | The masjid is the real model, still at or above 50 fps. |
| D-10 | **Performance profiling.** Hit 50+ fps on a mid phone: MultiMesh, LOD, shadow distance, draw calls. | read everywhere, then propose | Profiler numbers posted in the group chat. |
| D-11 | **Classroom whiteboard.** Render the kelas slides onto the 3D whiteboard with a SubViewport (web-safe). | `godot/features/ibadah/kelas.gd` (coordinate with F) | Slide text is readable on the board. |
| D-12 | **Sapu polish.** Bigger or glowing leaves, a heap marker and a beacon, then verify the leaf count and pay. | `godot/features/roleplay/kerja_sapu.gd` | A child finishes a shift without hunting. |
| D-13 | **Mobile layout of the wuduk gesture pad and tertib panel**, plus a real touch test. | `godot/features/ibadah/wuduk.gd`, `gesture_pad.gd` | Usable at 640x360. |
| D-14 | **Lesson "ringkasan".** A short recap or skip-to-quiz mode for long lessons (49 slides now). | `godot/features/ibadah/kelas.gd` (after D-11) | First lesson takes about 5 minutes. |
| D-15 | **Map label collisions** and the "m/s 2-3" jargon on lesson cards. | `godot/features/roleplay/peta.gd` | No overlapping labels. |
| D-16 | **Release flag.** Put the F7, F8, F9 and F10 debug keys behind a debug-only check. | `godot/main.gd`, `features/cerita` | Not active in the release export. |

## Faris: next steps (with Claude agents)

| Id | Task |
|---|---|
| F-01 | Playtest the full loop and fix what QA finds. |
| F-02 | Generate ElevenLabs voices for the new lines in `voice_cerita.json`, `voice_ibadah.json` and `voice_roleplay.json`. |
| F-03 | Make the content decisions listed below. |
| F-04 | Multiplayer rich features: jemaah saf together, co-op sweep, kelas bersama. |
| F-05 | Red-line audit before any public link. |
| F-06 | Sign off the wuduk tangan front-view pose (QA flag), or have it redone with a lower, outward arm. |
| F-07 | Review agent wording: the "Perlu wuduk baharu..." refusal, gesture hints, "Semakan Ustaz" checks, the customer line, the garment catalogue. |

## Decisions waiting on Faris (content and red lines)

1. Sunat wuduk (kumur, hidung, telinga, doa) is not in the book data. Add it from the book, or leave it out.
2. Solat: show the 13 rukun as an optional card strip only? This is the current choice.
3. Muslimat saf layout and a Jumaat alternative for girls.
4. Should the quick-chat phrase "Assalamualaikum" be allowed? It is flagged `confirm` in the JSON.
5. Abang Faiz (kedai) and Encik Faiz (jeti) have clashing names. Rename one?
6. Story inventions (Abah, Adik Iman, Hari Ilmu, chapter mata amounts) need approval.
7. `dalil_baqarah_222.png` (verified book image) is still missing.
8. (Superseded 2026-12-02: the repo is now public, by Faris's choice.) The repo contains verbatim book content and book images. Keep the GitHub repo **private** unless the publisher agrees.
9. ~~Login reward amounts~~ Decided 2026-12-03: keep 5, 5, 10, 10, 15, 15, 30 Syiling over 7 days.
10. ~~Azan recording~~ Decided 2026-12-10 (syakir): keep `Beautiful_adhan.ogg`. Was: choose a licensed recording and approve the reciter. It goes in `godot/assets/audio/azan.ogg`. Candidate 2026-12-03: Wikimedia Commons `File:Beautiful_adhan.ogg` (CC0, 2:34, 1.2 MB). Waiting on download OK and Faris listening to the reciter.
11. ~~Dhuha window~~ Decided 2026-12-03: keep end of Subuh + 28 min until Zohor.
12. ~~Sensitive Hadas items~~ Decided 2026-12-03: keep exactly as printed. The book is written for this age, and rewording would break red line 7.
13. ~~Baligh in the free gift~~ Decided 2026-12-03: yes. The lesson is already built and sits between Aurat and Solat Fardhu in the book.
14. ~~Aurat sort list~~ Decided 2026-12-03: keep the 4 verbatim cards. No invented items (red line 7).
