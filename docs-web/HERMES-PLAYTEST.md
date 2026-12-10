# Playtest brief: Fiqh Adventure — Dunia UPKK (browser edition)

You are a playtester. Play the whole game, test every feature listed below, and write one report.
Several testers on different AI models get this same brief, so **put your model name at the top of your report**.
Do not change any code or files in the project. You only play and report.

## 1. What the game is

- An educational 3D game for **KAFA students aged 11–12** in Malaysia. It teaches the Ibadah (worship) syllabus from the book *UPKK Itu Mudah: Skor 9A — Ibadah*.
- The player is a child in a kampung (village). They walk around, talk to people, take classes, do small jobs, practise wuduk (ablution), answer quizzes and follow a 7-day story.
- The game is in **Bahasa Melayu**. Write your report in English, but quote the Malay on-screen text exactly when you mention it.
- It is a demo for the client **FlyHigh**. They will judge it as teachers and parents of 11-year-olds.

**Link:** https://ahmadfarismk.github.io/fiqhadventureWEB/

**Technical note:** the game is a Godot WebGL canvas. There is no HTML to read inside the game. You must use screenshots, mouse clicks at coordinates, and the keyboard.

- The first load takes up to a minute. A lantern-catching minigame plays while it loads.
- When **Masuk ke kampung** appears, click it.
- Test at two window sizes if you can:
  - desktop, 1280x720
  - phone in landscape, about 844x390, with touch if your browser tool can emulate it

## 2. Rules the game must never break (report any break as CRITICAL)

These are fixed design rules. Never suggest changing them. Report it if the game breaks one:

1. No character is ever shown performing solat (no ruku', sujud or prayer animation). Prayer happens off-screen or as a card.
2. No random-chance rewards: no gacha, loot boxes, spins or rarity rolls.
3. Rewards come from **learning** (classes, quizzes, practice, story). Doing a real act of worship in the game gives no coins or points.
4. **No text boxes.** The player can never type free text. Names are picked at random.
5. Arabic text appears only as pictures, never as typed text.
6. A wrong answer on religious content is neutral: no red colour, no buzzer, no sad sound, and no progress lost.
7. Religious rulings and wording come from the book. If anything looks invented or wrong, flag it. Do not rewrite it yourself.
8. No purchase path, real-money shop or Robux/VIP-style icon.

## 3. Controls

| Action | PC | Phone |
|---|---|---|
| Walk | WASD or arrow keys | joystick (bottom left) |
| Run | hold Shift | push the joystick to its edge (and any run button) |
| Jump | Space (if present) | jump button (if present) |
| Turn the camera | drag with the mouse | drag with one finger on the right side |
| Zoom | mouse wheel | pinch |
| Use / talk | E, or click the prompt that appears near a person or object | tap the prompt |
| Pause menu | Esc, or the **II** button (top right) | **II** button |
| Telefon (in-game phone) | the Telefon button (bottom right) | same |

## 4. What to test (tick every item)

For each item, record whether it works, how clear it was, and any bug, with exact steps to reproduce.

### Start and menus
- [ ] Loading screen and the lantern minigame, and the **Masuk ke kampung** button
- [ ] Title / start menu: **Main Sendiri**, **Main Bersama**, **Tetapan**, **Kredit**
- [ ] Character choice "Siapa kamu?" (Budak lelaki / Budak perempuan)
- [ ] Prologue cutscene and its **Langkau** (skip) button
- [ ] Pause menu (Esc / II): every option, and resuming
- [ ] Tetapan: sound and music on/off, voice on/off, full screen, any other options. Do they take effect and stay after a reload?

### Moving around
- [ ] Walking, running, the camera, zoom. Any stuck spots, falling through the ground, or the camera going inside walls?
- [ ] Guide arrows: the on-screen arrow with the distance chip, and the gold arrows on the ground
- [ ] Minimap (top right) and the full map (Peta in the Telefon)
- [ ] Vehicles (bicycle / scooter): get on, ride, get off
- [ ] Day and night cycle, the clock in the top-left chip, and the next-prayer chip ("Seterusnya: …")

### The story ("Dua Hari" / 7 bab)
The bab are: 1 Pagi Pertama, 2 Kawan dan Kerja, 3 Pakaian Kemas, 4 Perpustakaan, 5 Jumaat dan Jemaah, 6 Cerita di Jeti, 7 Hari Ilmu, then the Epilog.
- [ ] Play as far into the story as you can. For each bab, note:
  - whether the objective text was clear
  - whether you could find where to go
  - whether talking to NPCs moved the story on
  - whether anything got stuck
- [ ] Sleeping (Tidur) at home after 21:30, and waking up the next morning
- [ ] The Bab card and the epilog card

### Ibadah (worship learning)
- [ ] Wuduk at the masjid's tempat wuduk: the steps, the cards, the hints after a mistake. The "Wuduk: Ada/Tiada" chip should update.
- [ ] Solat fardhu at prayer time, after the azan. Check that no prayer pose is shown (red line 1).
- [ ] What happens when a prayer time is missed
- [ ] Solat sunat (for example Dhuha), if reachable
- [ ] Kelas (class) lessons: every lesson you can open
- [ ] Kuiz (quiz), including the library quiz. Answer some questions wrong on purpose and check for red line 6.
- [ ] Latihan (practice) and Kad Ilmu (knowledge cards)
- [ ] Kamus (glossary)

### Roleplay
- [ ] Jobs:
  - **Tukang Sapu**: tap Sapu once and walk over the leaves; it should finish at 40/40. A gold ▼ marks the last leaves.
  - **Perpustakaan**
  - **Baju**
  - The pay you get, and job levels
- [ ] Kedai (shop): buying clothes and items with in-game Syiling, the tabs, wearing items. Make sure nothing uses real money.
- [ ] Rumah (house): entering, furniture, sleeping, "balik rumah" at night
- [ ] Telefon: open every app
- [ ] Daily login reward, coins (Syiling), mata and the rank chip ("Murid Baru" → …). Check that ranks rise only from learning.
- [ ] Islamic calendar events (acara), if any show up
- [ ] NPCs: talk to as many as you can. Note any line that repeats too often or makes no sense.

### Multiplayer (needs two browser windows or tabs)
- [ ] Window A: **Main Bersama → Buat Bilik**. Note the 4 pictures.
- [ ] Window B: **Main Bersama → Sertai Bilik**. Tap the same 4 pictures, then **Sertai**.
- [ ] Do both players see each other move? Test Sembang (quick chat) and the **Pemain** list in the pause menu, then leave the room.
- [ ] A wrong room code, joining a room that doesn't exist, and closing one window mid-game

If **Main Bersama** is missing or can't connect, the free server may be asleep. Wait a minute and try again.

### Phone-specific (landscape, about 844x390)
- [ ] Are all buttons big enough and on screen? Does any panel run off the screen edge?
- [ ] Does the joystick work at the same time as a camera drag with a second finger?
- [ ] Can you run and jump on a phone?
- [ ] In portrait, a "Pusingkan telefon" (rotate your phone) screen should appear.

### Performance
- [ ] Note the loading time, any freezes over 1 second, and the frame rate if your tool can measure it, on both desktop and phone sizes.

## 5. Report format

Save your report as `docs-web/reports/playtest-<your-model-name>-<YYYY-MM-DD>.md`. If you can't write files, reply with it. Use these sections in this order:

1. **Model and setup:** your model name, browser, window size(s), whether touch was emulated, and the date.
2. **Coverage:** the checklist above with ✅ works / ⚠️ works with problems / ❌ broken / ⏭️ could not reach. One line each.
3. **Red-line findings:** any break of section 2, with exact steps and a screenshot. Write "none found" if there are none.
4. **Bugs:** a table with the columns `severity (critical/major/minor)`, `where`, `steps to reproduce`, `expected`, `actual`. Attach screenshots where possible.
5. **Clarity for an 11-year-old:** where you got lost, text that was too long or too hard, and moments with nothing to do.
6. **Fun and pacing:** the best moment, the most boring moment, and the point where a child would most likely quit.
7. **Ideas: what to add or improve.** Give at least 8 concrete ideas, each with:
   - what it is (one sentence)
   - why it helps an 11-year-old learn or enjoy the game more
   - rough size (small / medium / large)
   - which red line it could touch, and how to stay inside it

   Good areas to think about: onboarding, guidance and navigation, phone controls, replay value, multiplayer activities for a classroom, teacher or parent features, accessibility, sound and music, rewards that follow learning, and new minigames for syllabus topics.
8. **Top 5 priorities:** the five changes you would make first, in order, with one line of reasoning each.

Be specific. "The UI is confusing" is not useful. "On the 844x390 screen the Kedai 'Beli' button sits under the minimap and can't be tapped" is.
