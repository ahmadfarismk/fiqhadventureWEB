# Phone check: live web build, 2026-12-10

Site: https://ahmadfarismk.github.io/fiqhadventureWEB/ (live GitHub Pages build).
Tested in the Claude built-in browser (Chromium) with phone emulation: 812x375 (no touch emulation, because width ≥ 768), 667x375 (Android Pixel 8 UA, touch, `pointer: coarse`) and 375x812 portrait. Screenshots are in `phone-check-2026-12-10/`.

**Limits of this test**
- I could not throttle the network. Every load after the first came from cache, so the ~26 MB download wait was not felt. Only the engine-start stall (wasm compile and scene build) was measured.
- Clicks are mouse events, not real touches. A mouse drag on the joystick turned the camera instead of moving the player, and the mouse wheel or a drag did not scroll the Godot list in "Misi Hari Ini". Both may only fail under emulation, so check them on a real phone. To move the player I sent keyboard events (WASD).
- Tap sizes are estimated from screenshots (screenshot px ÷ 1.2 = CSS px at 667x375).

## Results

| # | Check | Result | Screenshot |
|---|---|---|---|
| 1a | Slideshow zooms slowly, crossfades, shows caption and tip | PASS | `01-loading-812x375-ready.jpg`, `03-loading-667x375-ready.jpg` |
| 1b | Zoom is a running Web Animation (`getAnimations()`) | PASS after the engine starts. **FAIL during engine start**: see below | (sampled, no picture) |
| 1c | No shake or jitter | PASS. The scale changed smoothly at every sample (e.g. 1.1340 → 1.1198 → 1.1050, then 1.022 → 1.111 on the next slide) | — |
| 1d | Caption and bar do not overlap UI at phone size | PASS (caption y=160–205, bar y=236–261 at 812x375). The bar does run across the children in the picture, which only looks a little odd | `03-loading-667x375-ready.jpg` |
| 1e | Tips suit phones | **FAIL**: the touch phone shows keyboard tips: "Jalan dengan WASD… Tahan Shift… Space…" and "Tekan P untuk buka Telefon" | — |
| 2 | Portrait shows the rotate overlay | PASS ("Pusingkan telefon kamu untuk bermain", animated phone) | `02-portrait-rotate-375x812.jpg` |
| 3a | Start menu → Main Sendiri → choose character → game | PASS | `04-start-menu-667x375.jpg`, `05-siapa-kamu-667x375.jpg` |
| 3b | Touch controls (joystick, Lompat, Lari, Telefon) appear | PASS (drawn, sizes OK). Joystick movement **not verified** (mouse drag turned the camera) | `07-hud-touch-controls-667x375.jpg` |
| 3c | Objective chip | PASS ("Solat di masjid bila masuk waktu") | `10-compass-masjid-kampung-ilmu.jpg` |
| 3d | "Harian n/3 · …" line under the chip is visible | PASS with a flaw: it shows "Harian 0/3 · Topik Hari Ini: Solat Hari Raya & Gerh" and is **cut off mid-word with no "…"** | `08-harian-line-zoom.png` |
| 3e | Tapping Harian opens "Misi Hari Ini" | PASS. Flaws: the 4th row's "Tunjuk" button sits behind the "Tutup" button, and the rows I could see were Panduan items; the list would not scroll, so I could not see the 3 Harian tasks themselves | `09-misi-hari-ini-667x375.jpg` |
| 3f | Gold chevrons lead toward the objective | PASS: indoors they point to the door, outside along the path and road | `13-chevrons-indoor-to-door.jpg`, `15-chevrons-path-to-road.jpg`, `16-chevrons-on-road.jpg` |
| 3g | Compass chip "Masjid Kampung Ilmu · n m" | PASS on wording ("Masjid Kampung Ilmu · 112 m"). **FAIL on placement**: see problems 1 and 2 | `10-…`, `11-…`, `17-…` |
| 4a | Console errors | PASS (nothing new). The only error is a 404 on the HEAD request for `loading/bgm.mp3`, which is the planned "no music yet" probe. Earlier loads also printed two WebGL warnings (`bindBuffer: element array buffers can not be bound to a different target`, `bufferSubData: no buffer`), with no visible effect | — |
| 4b | Tap targets ≥ 44 px | **FAIL** for several: see problem 5 | — |

### Loading-screen timing (667x375, cached)
For the first ~3.2 s after reload the slide animation stayed `playState: running`, `startTime: null` (pending) and `currentTime: 0`. One 250 ms sample took 3.5 s, because the main thread was blocked by engine start. Slide 1 (bg1) **never zooms**: it sits still at scale 1.02, then crossfades to bg2, which only starts moving once the main thread is free. A Web Animation needs one main-thread tick to start, so moving it to the compositor does not help a slide that is created or restarted during the stall. After the stall it runs smoothly. On a phone, where the stall is longer, expect the first picture to be still for several seconds. Still, not shaking.

## Real problems, ranked

1. **The compass chip covers the joystick.** The chip follows the on-screen direction arrow, so when the target is behind or beside the player it lands on the joystick ring (`11-compass-chip-over-joystick.jpg`, `12-…`). A child's thumb on the joystick then also sits on the chip, and the chip may take the touch. Pin it to a fixed spot (e.g. top-centre under Harian), or keep it out of the joystick area.
2. **The compass chip also covers the left HUD chips.** When the arrow points up-left, the chip lies on top of "Wuduk: Tiada" (`17-compass-chip-over-wuduk-chip.jpg`).
3. **Keyboard hints on a touch phone**: the loading tips ("WASD", "Shift", "Space", "Tekan P") and the in-world prompts "E · Tidur" and "E · Rumah Keluarga (perabot & tidur)". The prompts are also large and sit mid-screen over the player (`14-outside-E-prompt-midscreen.jpg`). Pick touch text when `pointer: coarse` is true (`game.gd` already sets `is_touch`).
4. **The Harian line is truncated mid-word** ("…& Gerh") with no ellipsis at 667 px, and its right end almost touches the "0 mata · Murid Baru" chip. Shorten the text (e.g. drop "Topik Hari Ini:") or add an ellipsis.
5. **Tap targets under 44 CSS px** (estimated): Misi "Tunjuk" ~38 px tall, "Tutup" ~40, Misi "×" ~38; "Siapa kamu?" options ~40; start-menu rows ~40 apart; pause "II" ~40 tall; Harian line ~25 tall (it is tappable). Joystick (~98), Lompat and Lari (~55) and Telefon (~45) are fine.
6. **The first loading slide never zooms** (it is still for the whole engine-start stall, see timing above). Cosmetic, but it is exactly the moment the slideshow is for. One possible fix: hold slide 1 until the engine has started, or start the first animation before the engine script loads.
7. **The toast covers the Harian line** for a few seconds after "Azan Subuh!" appears (`06-hud-toast-over-harian-667x375.jpg`).
8. **"Seterusnya: Zohor" showed while Azan Subuh was the current prayer** (at 06:00–06:01, before it switched to "Waktu Subuh - 98s"). This could confuse a child for a moment.
9. **The camera clips inside a wall** when the player backs into the house wall: the whole screen turns brown (`12-camera-in-wall-compass-on-joystick.jpg`). The camera needs a collision or pull-in.
10. "Misi Hari Ini": the last row's "Tunjuk" button is hidden behind "Tutup". Scrolling did not work under emulation; check on a real phone.
