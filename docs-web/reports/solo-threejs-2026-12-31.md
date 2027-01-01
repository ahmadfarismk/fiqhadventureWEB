# Solo playtest, Three.js build, 2026-12-31

Headless Chrome 1280x720, dev server `http://localhost:5173/` (listens on `[::1]` only). Nothing in `web/src` or `server/` was edited.
Lessons, quizzes and mini-games were run with the `web/tools` bots in virtual time, so their fun and difficulty were not judged by hand.

Evidence screenshots: a temporary folder on the test computer (temporary folder, copy what you want to keep). Names below refer to `<name>.jpg` there.

## Bugs (all reproduced)

| # | Sev | Steps | Evidence | Cause | Smallest fix |
|---|---|---|---|---|---|
| 1 | High | New game, stay out of the masjid until Subuh closes (about 105 s). The story objective chip disappears and stays gone until the next story step. Seen as boy and as girl. | `.objective` had class `hidden` while `cerita.cur` was `wuduk` | `features/solat.js:62-64` clears the chip because `myObjective` is still true after `features/cerita.js:57` overwrote the text | In `clearObjective`, restore the story text (`ctx.cerita.cur?.text`) instead of `ui.objective(null)` |
| 2 | High (pacing) | New game: the Subuh countdown starts before wuduk is taught; the child is about 114 m from the tap and gets "Solat Subuh terlepas" in the first 2 minutes. | console/UI toast | `features/solat.js:54-60, 108-112` run during the tutorial | No countdown or "terlepas" until the first story wuduk is done |
| 3 | High (pacing) | Reach the story "tidur" step in the morning and press E at the bed: "Belum masa tidur". The wait to 21:30 is about 20 real minutes from 08:00. The test forced the clock. | bed prompt; `core/clock.js` (1 game minute = 1.5 s) | `features/cerita.js:100` | Let the story bed skip to night ("Rehat sampai malam") |
| 4 | Medium | Walk into a corner of the home and turn with the arrow keys: the child vanishes completely, or the head fills the screen. At the home spawn the "E Tidur" prompt covers the head. | `z0` | `core/player.js:113` hides the figure; indoor camera slides into the child | Raise/tilt the camera when squeezed instead of hiding; offset the prompt |
| 5 | Medium | Ride the basikal and press Shift (the run key on foot): the child is dismounted at once. Holding Shift and W then walks. | `__ctx.kenderaan.riding` became null; `v1` | `features/kenderaan.js:59` | Dismount on the Turun button or another key only |
| 6 | Low | Arrival cutscene: a fence post stands in front of Mak's face (boy and girl). | cutscene | camera position | Move the camera or post |
| 7 | Low | Hadas lesson shows the placeholder "Imej teks Arab dari buku" because `web/public/arab/dalil_baqarah_222.png` is missing (only console error found). | console `MISSING` | `data/ibadah/kelas.js:422`, `ui/kit.js:152-155` | Content owner supplies the verified image. Do not generate or type it |
| 8 | Low | Library desk chooser ignores Escape. | `ui.choice` is not closable | `features/kuiz.js:285`, `ui/kit.js:97` | Pass `{ closable: true }` |
| 9 | Low | World name labels grow huge near the camera ("Stesen Sapu" across the bottom, "Ustaz" cut off); the distance badge overlaps "Kak Sofia". | classroom/library shots | `world/npc.js:19, 54` world-scale sprites | Clamp label screen size |
| 10 | Low | Walk to the edge of the map: a flat dark green wall fills the whole screen, child not visible. | `edge`, `w3` | bounds clamp at 158 lets the player touch the hill ring | Clamp a few metres earlier or add trees/fence |
| 11 | Low | Library job camera goes into a table (large blue surface at the bottom); toasts cover panel titles (map "Peta Kampung"); the yellow objective beam covers the classroom view. | job/map/classroom shots | camera and toast placement | Hide beam indoors, move toasts below the title |

## Top 15 improvements, ranked by value for the child

1. Teach wuduk and the masjid before any prayer countdown (bug 2).
2. Never make the story wait in real time: add "rehat sampai malam" (bug 3).
3. Split the first lesson: chapter 1 needs a full multi-part lesson (about 8 minutes at bot speed; the picker quotes about 28 minutes for all of Hadas). Count one part for the story.
4. Keep the objective chip and gold path visible at all times (bug 1).
5. Shorter lessons of 3-5 minutes with a stop point and visible reward. Longest bot runs were 17-19 minutes (Qasar, Jumaat).
6. Bigger lesson reward: a finished lesson gives only 5 mata. Show a new card or badge at the end.
7. Library quiz: give some credit for learning after a mistake. One wrong first try on each question gave 0/8, 0 stars, 0 mata, against +13 for all correct.
8. Cut the 2-4 s wait per classroom answer (avatar walking, clicks ignored); let a second tap skip it.
9. Keep "Ingat Rukun" short on the first prayer (13 questions plus other steps, with a delay after each wrong pick). Four, as on later prayers, is enough.
10. Fix the home camera (bug 4); it is the first room the child sees.
11. Confirm before Escape leaves a lesson, and say where it will resume.
12. A travel shortcut: distances of 100-200 m are common before the bicycle is bought. A "go to objective" from the map would help.
13. Sell the basikal somewhere that reads as a bike shop; it is in "Kedai Baju".
14. Show the date in Malay day/month form, not `2026-12-31`, in the tasks screen; make the "U" north badge look unlike a key hint.
15. Add scenery and a soft barrier at the map edges (bug 10).

## Passed

- Loading, menu, Setting, Kredit, Main Bersama (picture codes and preset chat only; no text inputs).
- Opening story as boy and girl, dialogue keys, Escape over cutscene, save message.
- Full wuduk with the mouse: wrong pick gives a neutral hint; no reward for wuduk.
- All 17 classroom lessons finished with about 25% wrong answers; no console errors or stuck states. Wrong feedback is neutral.
- Library quiz, all 12 chapters. Kad Ilmu grid (62 cards), locked card, "Ingat kad" review.
- Jobs sapu and pustaka, including Berhenti. Shop purchases and the not-enough-money message.
- Phone apps, camera, messages, map.
- Mini-games: penalti (easy, hard), jaga gol (easy, hard), 3v3 (easy, a loss), congkak (easy, hard loss), memancing (easy), lumba (easy, hard), Berhenti mid-game.
- Zohor prayer flow in the masjid: no praying animation; +10 mata, no Syiling; wuduk consumed.
- Bicycle riding, pond edges, night lighting, sleeping (day 2 at 05:30).
- Reload mid-wuduk and mid-lesson kept the save (lesson part and item).
- Performance (headless, d3d11): median 5.5 ms a frame, max 7.9; 102 draw calls, 449k triangles.
- Red lines: none seen broken (no praying shown, no random rewards, no text input, Arabic as images, neutral wrong answers, no purchase in classroom). Not a full audit.

## Not tested

- Story beyond chapter 3 "ceramah" (the rest of 7 chapters and the epilogue).
- Baju job; house claim and furniture; Perabot shop tab.
- Mini-game medium level (all six), and these not at hard: 3v3, memancing. Mouse/keyboard feel of every mini-game (bots played them).
- Scooters; Jumaat, surau, Dhuha and other prayer times; Acara events; multiplayer beyond the lobby.
- Reload mid-job; touch/phone layout; sound.
