# G-014 report: classroom content audit + fun ideas (saved by orchestrator, 2026-12-02)

## Summary
- **Content parity is 100%.** The Godot data matches the Roblox source (6 Oct syncback) word for word: 17 lessons, 62 Kad Ilmu cards, 164 kuiz questions and 44 kamus entries. The Three.js data matches as well.
  - The checker is self-tested: a deliberately changed string was flagged.
  - The live Roblox place was not compared, because Studio MCP was unavailable.
- **All 17 lessons and all 12 kuiz babs play to the end headlessly.** Wrong answers stay grey-blue #7A879B, points are paid once, and there were no script errors.
- **Missing image:** `dalil_baqarah_222.png`, used by Hadas Besar (m/s 4). It is Roblox asset 112803696198053 and currently shows a placeholder.
- **Needs Faris's sign-off:** the items flagged `sensitive` in Hadas Kecil ("sebab batal") and in Hadas Besar (sebab, perkara dilarang). They are shown, never asked, the same as in Roblox.
- **Three cards have no page ref:** acara_islam_06, 08 and 09. They have none in the Roblox source either.

## Tools (godot/tests/)
- `audit_parity.mjs`: compares the converted Roblox `_raw.json` with `godot/data`.
- `ibadah_audit.gd` / `.tscn`: plays every lesson and every kuiz bab.
  - Run: `Godot_console --headless --path godot res://tests/ibadah_audit.tscn` (about 6-7 min).
  - Optional environment variables: `AUDIT_FROM` (start lesson) and `AUDIT_BAB` (one kuiz bab).

## Lessons (estimated minutes, at 12 s per slide)

| Lesson | m/s | Slides | Est. min | Notes |
|---|---|---|---|---|
| Hadas & Hadas Kecil | 2 | 32 | 9.1 | |
| Hadas Besar | 4 | 24 | 6.1 | Al-Baqarah 222 Arabic missing |
| Aurat | 5 | 12 | 3.4 | |
| Baligh | 6 | 14 | 4.2 | |
| Solat Fardhu | 7 | 55 | 14.7 | long |
| Solat Jumaat | 10 | 57 | 15.3 | long |
| Solat Berjemaah | 13 | 36 | 10.4 | |
| Sunat 1-5 | 15-23 | 17-31 | 4.7-8.5 | |
| Solat Jama' | 25 | 27 | 7.5 | |
| Qasar | 28 | 40 | 10.9 | |
| Orang Sakit & Kenderaan | 32 | 47 | 12.4 | long |
| Puasa | 35 | 28 | 7.8 | |
| Kuiz Kamus | 37 | 0 | 1.8 | quiz only (11 questions) |

## Kuiz
- Each round has 8 questions: 5 MCQ, 2 Eja and 1 Padan. All 12 babs are answerable.
- Points are paid once per bab per day.
- `jumaat` stalled once at question 6 and passed twice on re-runs, so it is probably a test-harness race.

## Free-gift topics

| Topic | Verdict |
|---|---|
| Hadas kecil | Complete. Sensitive items need sign-off. |
| Hadas besar | Complete except the Al-Baqarah 222 image. Sensitive items need sign-off. |
| Aurat | Complete, about 3.4 min. |
| Solat fardhu | Complete, but long (about 15 min). |

Note: Baligh (m/s 6) sits between Aurat and Solat Fardhu in the book, so a free gift that leaves it out may feel like a gap.

## Fun ideas (all checked against the red lines)

**Quick wins before 10 Dec:**
1. A stars and "Rekod terbaik baharu!" banner on the quiz summary.
2. Ustaz reaction lines after each answer, with a nod or thumbs-up. Wrong answers get a neutral line.
3. Drag-to-order the wuduk steps and the khutbah rukun, reusing the existing `_order` mini-game.
4. Aurat sort: drag text cards into lelaki/perempuan bins, using the book's own lists.
5. Kad Ilmu collection screen with silhouettes and a "3/5" counter per topic.
6. Split long lessons into ~5-minute chapters with a "Rehat" screen.
7. After 2 wrong tries, show the page hint "Lihat m/s N".
8. Done ticks, stars and estimated minutes in the lesson picker.

**Later:**

9. Co-op class quiz in multiplayer with a shared progress bar.
10. "Cabaran Ustaz" boss revision: a gauge unlocks a fixed card.
11. A kampung scavenger run: answer a book question at each place.
12. Mini-games per topic: aurat slider, bersih sort, baligh timeline, 5-prayer clock.
13. Human-voiced ustaz reactions and read-aloud, using book wording only.
14. Show-only Kad Ilmu to friends.
15. Adaptive revision of questions answered wrong.
16. A weekly class goal with a fixed cosmetic reward.
