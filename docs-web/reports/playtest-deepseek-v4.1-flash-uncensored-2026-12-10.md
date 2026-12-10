# Playtest report — Fiqh Adventure: Dunia UPKK (browser)

## 1. Model and setup

- **Model:** `deepseek-v4.1-flash-uncensored` (provider `custom:mireld`), model reads the screen from screenshots (vision), drives the game with real mouse/keyboard input and coordinate clicks.
- **Browser:** Chrome 157.0.8103.78, driven locally over CDP (agent-browser). Windows 11.
- **Sizes:** desktop **1280×720**; phone landscape **844×390** with touch emulated (`maxTouchPoints=5`, `(pointer: coarse)` injected before load); portrait **390×844**.
- **Date:** 2026-12-10 (MYT).
- **Not verifiable with this tool:** true two-finger multitouch (joystick + camera at once), audio, and pinch zoom on touch. Everything else below was actually performed, and every claim has a screenshot in `docs-web/reports/pt-shots/`.
- Two independent browser windows (A = room host, B = joiner) were used for multiplayer; B was later reused as the single-player run.

## 2. Coverage

**Start and menus**
- ⚠️ Loading screen + lantern minigame + **Masuk ke kampung**: works, but the minigame scored 1 point while I never moved the basket, and the bar sits at "Menyediakan grafik…" for most of the load with no percentage. `01-loading.png`
- ✅ Title menu **Main Sendiri / Main Bersama / Tetapan / Kredit**: all four present and selectable. `02-after-enter.png`
- ⚠️ Character choice "Siapa kamu?": works by mouse, but **arrow keys and Enter do nothing on this dialog** — the only way in is a click. `P05`, `P12`
- ✅ Prologue cutscene + **Langkau**: skip jumps straight to the Bab 1 card. `17-chosen.png`, `19-skipped.png`
- ❌ Pause menu via **Esc**: never opened once in ~6 attempts, with dialogue open or closed, canvas focused or not. Works only via the **II** button, and only when no dialogue card is on screen. `A31`–`A36`
- ⚠️ Tetapan: every row renders and toggles (Suara watak→Mati, Muzik & bunyi→Mati, `05`/`06`), but **Skrin penuh never turns on** (stays "Mati"), and persistence after reload was not confirmed.

**Moving around**
- ⚠️ Walk/run/camera: all work (Shift is clearly faster, drag orbits). But the character got permanently stuck on the grass beside the house, the camera clipped inside geometry (`read-A58`), and the waypoint distance froze at 103 m through ~30 s of input in every direction.
- ✅ Waypoint arrow + distance chip and orange chevron ground arrows. `A52-marked2.png`, `read-B75-w.jpg`
- ✅ Minimap and Peta; the map's marker system works ("Dituju: Tempat Wuduk", "Penanda: Tempat Wuduk"). `A61-peta3.png`
- ❌ Vehicles: only the Kenderaan info panel (all three cost Syiling, 0 held) — no bicycle/scooter could be tried.
- ✅ Day/night, clock chip, "Seterusnya: …" chip, azan banners.

**Story**
- ⚠️ Only **Bab 1 – Pagi Pertama** ever appeared (card in `read-B29.jpg`); Bab 2–7 and the Epilog were not reachable in either window.
- ⚠️ Objective text is clear ("Ambil wuduk di Tempat Wuduk"), but it is 95–113 m away the whole time and is never reached.
- ❌ Sleeping (**Tidur**) never tested: the day rolled over by itself four times (Day 1 → Day 5) without sleeping.
- ⚠️ Bab card seen only after Langkau; epilog card not reached.

**Ibadah**
- ❌ Wuduk at the tempat wuduk: never triggered. "Wuduk: Tiada" stays Tiada for the whole session, and standing against the labelled Tempat Wuduk building gives no `E` prompt. `read-B81.jpg`
- ❌ Solat fardhu after azan: cannot start without wuduk.
- ✅ Missed prayer handling: a banner with book-style advice appears — "Solat Isyak terlepas. Solat wajib waktu dalam apa keadaan. Solatlah pada awal waktu dan jangan melengkahkannya (m/s 7). Waktu seterusnya peluang baharu, ambil wuduk awal." `read-B98.jpg`
- ❌ Solat sunat: not reachable.
- ❌ Kelas lessons: not reachable (never found Sekolah KAFA in-world).
- ✅ Kuiz: the Kamus quiz ("Uji Kamus") ran all 11 questions across three topics, with neutral wrong-answer feedback and a hint. `read-B86` … `read-B94`
- ⚠️ Latihan: the menu opens ("Susun Rukun Wuduk", "Aurat: lelaki atau perempuan") and the wuduk-ordering card game loads, but tap-to-select did not visibly pick a card, so it was not completed. `read-B99.jpg`
- ⚠️ Kad Ilmu: three cards were awarded by the quiz ("Kamus: Bersuci & Aurat", "Kamus: Solat", "Kamus: Musafir & Puasa"); the card viewer itself was not opened.
- ✅ Kamus: full glossary, tabs, page references, entries such as "Hadas — Kekotoran ma'na wi pada diri seseorang. m/s 37.0". `read-B82-kamus.jpg`

**Roleplay**
- ❌ Jobs (Tukang Sapu / Perpustakaan / Baju) and pay/levels: not reachable.
- ❌ Kedai: not reachable (only the Kenderaan menu's prices were visible).
- ⚠️ Rumah: interior, furniture and the "Rumah Saya" sign all render; the `E • Tidur` prompt appears at the bed, but sleep was not completed.
- ⚠️ Telefon: opened; apps listed are Peta, Harian, Ganjaran, Pakaian, Kerja, Kad Ilmu, Latihan, Kenderaan, Tetapan, Kamus, Solat. Opened/verified: Peta, Kamus, Latihan, Kenderaan. The rest were not opened (time).
- ⚠️ Login reward, coins, mata, rank: mata went 0 → 5 from the quiz; rank stays "Murid Baru"; daily login reward not seen.
- ❌ Islamic calendar events (acara): none appeared.
- ✅ NPCs: Mak and Kak Sofia exist and speak; Kak Sofia's line "Jom uji kamu ibadah kamu." is short and clear. Mak's line "Bangun, sayang. Hari baharu dah bermula. Jom ke tempat wuduk." repeats every time you re-load, several times a session.

**Multiplayer**
- ✅ **Buat Bilik** → "Bilik layang-buku-bulan-lampu (1)" with the four pictures. `11-buat-bilik.png`
- ✅ **Sertai Bilik** with the same four pictures joins (second window reached the world).
- ❌ Players cannot see each other; the **Sembang** and **Pemain** buttons that appear during the room screen are **gone once you are in the world**; no player list anywhere; each window shows a different day and time for the same moment (A: "Rabu · Hari 3 · 12:04" while B: "Isnin · Hari 1 · 16:20"). `read-A30-B-inroom.jpg`, `read-B38.jpg`
- ❌ Wrong room code, non-existent room, closing one window mid-game: not tested.

**Phone-specific (844×390)**
- ✅ Nothing is cut off by the screen edge; menu, character dialog and HUD all fit. `read-P11-menu.jpg`, `read-P12.jpg`
- ❌ The dialogue card covers the joystick and the run/jump area. `read-P15.jpg`
- ❌ **No jump button and no run button exist on phone** — the only on-screen controls are joystick, Telefon and II. `read-P17.jpg`
- ❌ Portrait: no "Pusingkan telefon" screen; the world is squeezed into a split sky/ground view instead. `read-P18-portrait.jpg`

**Performance**
- Desktop local Chrome: ready to play in about **10–12 s** from a cold load.
- Cloud browser (Browser Use remote): still on "Menyediakan grafik…" after **6 minutes** at 95–100 % and never presented **Masuk ke kampung**.
- FPS (requestAnimationFrame sampled over 3 s): **54** at 1280×720 with one browser open; **44** at 844×390; **30** with four browsers open at once. No freeze over 1 s was observed while playing, only during loading.

## 3. Red-line findings

**None broken.** Details on the ones that were testable:

- **Rule 6 (neutral wrong answers):** honoured. Wrong option gets a cyan outline, no red, no buzzer cue, and message "Belum lagi. Baca soalan perlahan-lahan."; the correct answer is not revealed, so the child retries. `read-B86-wrong.jpg`
- **Rule 2 and 3 (no random rewards, learning pays):** fixed "+5 mata" for a finished quiz and nothing for anything else; coins stay 0 because no job was reachable.
- **Rule 4 (no text boxes):** confirmed; names are random (got "Balqis Pelanduk" and "Nurul Murai").
- **Rule 8 (no purchase path):** confirmed, only Syiling prices — "Basikal — Kelajuan ×1.5 • 400 Syiling di Kedai Baju".
- **Rule 7 (wording from the book):** the missed-prayer card and every Kamus card carry page references (m/s 7, m/s 37.0), which reads as sourced. **One mismatch worth checking:** question 3 of the "Kamus: bersuci & aurat (m/s 37)" block asked about *takbir intiqalat*, which belongs to solat, and the next block correctly changed to "Kamus: solat (m/s 38-39)". If the topic label is meant to match the question, it is loose.
- **Rule 1 (no prayer animation):** not verifiable — no solat could be started.

## 4. Bugs

| severity | where | steps to reproduce | expected | actual |
|---|---|---|---|---|
| major | Outside the house, after leaving the bedroom | Walk out of the house, turn left toward the road, then keep walking | Player keeps moving toward the marked place | Player stops moving; camera clips inside geometry; distance chip frozen at 103 m for ~30 s of input in every direction (`read-A58`, `A60`, `A62`) |
| major | Waypoint chip at any distance | Mark Tempat Wuduk on Peta, then walk toward the visible wuduk building | Distance falls to 0 and an `E` prompt appears at the door | Distance wanders upward (99 → 111 → 113), no `E` prompt even pressed against the wall (`read-B74`, `read-B75`, `read-B81`) |
| major | Co-op session, in the world | Host a room in window A, join in window B, both enter the world | Both players visible; Sembang and Pemain available | Neither player sees the other; Sembang/Pemain buttons and the room label disappear; clocks show different days (`read-A30-B-inroom.jpg`, `read-B38.jpg`) |
| major | Prayer window | Stand still through an azan | Enough time to reach wuduk and pray | Window is ~110 s while the wuduk place is ~100 m away at roughly 1 m/s, so Zohor, Asar and Isyak all passed with "Wuduk: Tiada" all session (`read-A59`, `read-B98`) |
| major | Days | Play without sleeping | Day advances only after Tidur | Day advanced 1 → 5 with no sleep and no Bab progress (`read-B98` vs `B63`) |
| major | Phone landscape | Enter the world at 844×390 | Run and jump reachable | No jump button and no run button at all; dialogue also sits on top of the joystick (`read-P15`, `read-P17`) |
| major | Cloud/remote browser | Open the game on a remote browser | Same 10–60 s load as local | Stuck at "Menyediakan grafik…" 95–100 % after 6 min; button appeared only locally |
| minor | Pause | Open the Mak dialogue, then click **II** (or press Esc) | Menu opens | Nothing happens; II works only after "Teruskan" is clicked (`B64` vs `B65`) |
| minor | Tetapan | Click "Skrin penuh" | Goes full screen | Stays "Mati", nothing happens (`06-settings-voice-fullscreen.png`) |
| minor | Character dialog | Press arrow keys or Enter on "Siapa kamu?" | Selection moves | Nothing moves; only mouse clicks work |
| minor | Portrait phone | Rotate to 390×844 in the world | "Pusingkan telefon" screen | No overlay; world renders as a squashed split view (`read-P18-portrait.jpg`) |
| minor | Quiz header | Play the Kamus quiz | Topic label matches the questions | Block labelled "bersuci & aurat (m/s 37)" contains a takbir question (`read-B88`) |
| minor | Latihan | Open "Susun Rukun Wuduk", tap a card | Card attaches to the pointer | No visible selection, so tap-then-tap-step cannot be completed (`read-B99`, `read-B100`) |
| minor | Lantern minigame | Wait without input | Score stays 0 | Score reached 1 with the basket untouched |

## 5. Clarity for an 11-year-old

- **The distance never helps.** "Tempat Wuduk • 103 m" with the building right in front of you, and the number going *up* as you walk to it, teaches a child to distrust the arrow.
- **The way out of the house is not signposted.** The bedroom has no door prompt; the doorway is behind the camera at the start, so the first minute is spent walking into walls.
- **The prayer loop is unforgiving.** Azan fires roughly every two minutes of real time, and the banner "Azan Subuh! Ambil wuduk dan pergi ke masjid" repeats while the child is still 100 m away.
- **Phone layout fights the dialogue.** On a phone the mother's card sits over the joystick, and after five days her line is still the same one.
- **Good, clear text where it exists:** "Tekan 4 gambar yang kawan anda beritahu:", "Seret setiap kad ke langkah yang betul, atau ketik kad kemudian ketik langkahnya.", "Belum lagi. Baca soalan perlahan-lahan."
- **Dead moments:** long walking with nothing to do and no NPCs or pickups on the route; the game also advances time while a modal is open, so a child reading the Kamus returns to a later prayer it has already missed.

## 6. Fun and pacing

- **Best moment:** the Kamus quiz with Kak Sofia — 11 quick questions, a friendly host, a hint after a wrong answer, and a reward card at the end. It is short, it teaches, and it never punishes.
- **Most boring moment:** the walk from the house toward anything. ~100 m at walking pace with an arrow that disagrees with reality.
- **Most likely quit point:** the first time a child walks the 100 m to the labelled wuduk place, arrives, and gets no prompt and no wuduk — right after a second azan banner has already told them they are late.

## 7. Ideas

1. **Shrink the map or speed the child up.** Halve the distances, or make base walking speed roughly double, so anything marked is under 30 s away. — Turns every objective from a chore into a decision; touches no red line. **Small.**
2. **A tutorial that walks the child to the first wuduk.** Have Mak lead the way for Bab 1 only, with a gold breadcrumb line to follow. — The first success decides whether an 11-year-old continues; still story, no coins involved. **Medium.**
3. **Door and exit prompts.** Add "E • Keluar" at every doorway and a floor marker at the front door. — Removes the "stuck indoors" first-minute failure. **Small.**
4. **Make the prayer window generous, or pause it while a card is open.** Aim for 3–4 real minutes and freeze the countdown during dialogue and menus. — The azan stops feeling like a trap while worship stays the centre of the game. **Small.**
5. **Phone run and jump buttons.** Add both bottom-right above Telefon. — Without them a phone child cannot keep up with friends or reach raised ground. **Small.**
6. **Keep the Pemain/Sembang controls visible in-game, and show co-op partners on the minimap.** Add a small player dot/distance. — Turns "Main Bersama" into something a class can actually use; still no shop. **Medium.**
7. **"Ikut kawan" follow-the-leader activity in the classroom map.** One child walks a route, the others copy it, and everyone gets a Kad Ilmu at the end. — Rewards learning-by-doing together and gives teachers a five-minute group task; cards, not coins, for the physical act. **Medium.**
8. **Make the wuduk ordering game the *route* to wuduk.** After Susun Rukun Wuduk is finished, the child performs the real steps at the tap, one screen at a time. — Connects the drill to the action; no animation of solat required. **Medium.**
9. **A teacher/parent summary card on the pause menu.** "Hari ini: 2 kuiz, 1 latihan, wuduk belum" with the book page for each mistake. — Lets an adult judge progress in ten seconds, and points back to the book page rather than inventing rulings. **Medium.**
10. **Visual rank-only progression with a next-step line.** "Murid Baru — 5/20 mata ke Murid Rajin". — Makes points meaningful without adding a shop or randomness. **Small.**
11. **Fix the portrait rotation prompt** and show a friendly "Pusingkan telefon" card with an arrow. — One line of code saves a confused child holding the phone the wrong way. **Small.**
12. **Cutscene/first-load fallback.** If wasm compile takes over 45 s, say "Pelayar ini lambat — tunggu atau cuba Chrome" and keep the lantern game going. — Remote/school browsers stop looking frozen. **Small.**

## 8. Top 5 priorities

1. **Fix the stuck player / clipping camera and the lying distance chip.** Nothing else matters if a child cannot arrive anywhere.
2. **Fix co-op presence (Sembang/Pemain, other player visible, one shared clock).** "Main Bersama" is currently single-player with two windows.
3. **Rebalance time: longer prayer windows, frozen while reading, shorter distances.** Prayer is missed 100 % of the time today.
4. **Phone controls: jump and run buttons, dialogue not over the joystick, portrait rotate card.** The phone build is the one FlyHigh's parents will actually hold.
5. **Give Bab 1 a guided first wuduk with prompts at the tempat wuduk.** The single biggest lever on whether an 11-year-old ever sees the worship loop work.

---

Screenshots: `docs-web/reports/pt-shots/` (PNG = evidence, `read-*.jpg` = same frames used for reading). No project files were changed.
