# Background music (D-04)

Started 2026-12-10. Based on task D-04 in `TASKS.md` and note S1 in `reports/critique-2026-12-07.md`.

## Decisions (2026-12-10, syakir)

1. Instruments: any style is fine.
2. No music at the masjid, surau, tempat wuduk, during wuduk, solat or the azan.
3. Audio is chosen by the D-04 owner and reviewed afterwards. CC0 or licensed only, every track credited in the Kredit panel.
4. The azan recording (`assets/audio/azan.ogg`, Wikimedia Commons "Beautiful_adhan.ogg", CC0) is approved (TASKS decision 10).
5. The 8 tracks below are approved.

## Facts the plan rests on

- 1 game hour = 90 real seconds; night (21:30 to 05:30) runs 3x faster. A full day is about 28 real minutes (24 day, 4 night).
- `Clock.is_night` is 19:36 to 06:18. 5 azan a day; each plays 30 s of `azan.ogg` then fades (`features/ibadah/solat.gd`).
- Lessons, quizzes, solat, wuduk and the prologue already pause the clock with a named reason; the music reads those.
- Voice lines measure about -14 to -21 LUFS and play at 0 dB.

## Tracks

All CC0 on OpenGameArt. Files: `godot/assets/audio/music/<name>.ogg` (Ogg Vorbis, about 80 kbps, 5.6 MB in all).
A missing file is silence.

| Track | When | Piece | Author | Shaping |
|---|---|---|---|---|
| `menu` | Title screen, and the loading screen (`assets/loading/bgm.mp3`, 1.0 MB) | [Feel Good Island](https://opengameart.org/content/feel-good-island) | Brandon75689 | Looped at 103.385 s, where the opening returns (sample match 0.991); the trailing 3 s of silence is gone |
| `siang` | Roaming by day | [Town Theme RPG](https://opengameart.org/content/town-theme-rpg) | cynicmusic | Plays once (97 s), 2 s fade at the end, then 30 s rest |
| `malam` | Roaming at night, and the prologue | [A Small Fire Will Do](https://opengameart.org/content/a-small-fire-will-do-calming-loop) | Cal McEachern | The 64 s loop played twice with an 8 s fade, then 30 s rest |
| `kelas` | Lessons and Latihan | [Bluebonnet](https://opengameart.org/content/bluebonnet) | Kistol | The composer's seamless loop |
| `kuiz` | Quiz rounds | [Loop Town](https://opengameart.org/content/loop-town) | Fupi | 5 ms fade-in: the first sample was loud and clicked at each loop |
| `kerja` | During a job shift | [Children's March Theme](https://opengameart.org/content/childrens-march-theme) | Cleyton Kauffman | The composer's seamless loop |
| `kedai` | Inside Kedai Baju and Kedai Runcit | [Shop Theme](https://opengameart.org/content/shop-theme) ("Buy Something!", not the radio edit) | Cleyton Kauffman | The composer's 88 s loop; 10 ms fade at the end so the cut drum tail can't click |
| `hari_ilmu` | Bab 7 at the Balai Raya | [Carnival Rides](https://opengameart.org/content/carnival-rides) | Écrivain | The composer's short loop |
| (none) | Masjid, surau, tempat wuduk, wuduk, solat, azan | | | Silence |

Levels: each file is set to a fixed loudness with plain gain (no compression), true peak at or below -1 dBTP:
`hari_ilmu` -15, `menu` / `siang` / `kerja` -16, `kuiz` / `kedai` -17, `malam` -18, `kelas` -19 LUFS. The game plays music
8 dB lower (`MUSIC_DB`), so roaming music sits about 6 LU under the voices, and 14 LU under them while a line plays.

Sources and the build script live outside the repo in `fiqhadventureWEB/audio-sources/` (git-ignored):
`python -I process.py <src> <work> godot/assets/audio/music godot/assets/loading` rebuilds every file (needs ffmpeg).
OpenGameArt was unreachable on 2026-12-10, so `carnivalrides.ogg`, `shop_theme.zip` and `childrens_march_theme.zip` came
from Internet Archive snapshots of the same URLs; their byte sizes match the sizes OpenGameArt lists.

## Which track wins (first match)

1. "Muzik & bunyi" is off: nothing.
2. Azan, solat or wuduk is running: silence.
3. An activity is running (lesson, quiz, job, prologue, Latihan): its track. The newest activity wins.
4. The building the player is in: masjid / surau / wuduk silent, shops `kedai`, Balai Raya on Bab 7 `hari_ilmu`.
5. Time of day: `siang` or `malam`.

## Transitions

- The old track fades out over 1.2 s while the new one fades in over 2.0 s (fades run between -40 dB and the music level).
- Activities, the azan and the Muzik toggle switch at once. A place or time change must hold for two polls (0.5 s apart),
  so walking past a doorway doesn't flip the track.
- `siang` and `malam` resume where they were after a shop, lesson or azan, instead of restarting.
- Music dips 8 dB over 0.3 s when a voice line starts and comes back over 0.8 s.
- Web: no music plays behind the loading screen. If its music was on, the game starts `menu` at the same position when
  "Masuk ke kampung" is pressed, while the page fades its copy out over 1.5 s, so the song carries on.

## Code

- `autoload/audio_bus.gd`: two players on a "Music" bus, crossfade, ducking, the picker (`_pick()`), `hold()` / `release()`.
- Hooks: `features/roleplay/kerja.gd` (shift start / end), `features/ibadah/solat.gd` (azan), `features/cerita/cerita.gd`
  (Maghrib azan in the prologue), `features/ibadah/latihan.gd`. `Clock.paused_for(reason)` is new.
- `web_shell.html`: `fqLoadMusic.pos()` and `window.fqGo` for the hand-over.
- Headless runs don't decode music (no speakers, and a forced quit mid-song reports the stream as leaked).

## Tests

- `core/selftest.gd`: 9 picker checks (`-- --selftest`).
- `tests/music_probe.gd`: real playback with a silent driver, 14 checks:
  `Godot_console --path godot --audio-driver Dummy --resolution 320x180 -- --probe=res://tests/music_probe.gd`

## Steps

1. Engine and picker. Done.
2. The 4 core tracks. Done.
3. `kerja`, `kuiz`, `kedai`, `hari_ilmu`. Done.
4. Later, separate: ambience (birds, water) and real sound effects (critique S2, S3).
