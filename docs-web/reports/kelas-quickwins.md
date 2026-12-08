# G-016 report: kelas quick wins (saved by orchestrator, 2026-12-03)

File: `godot/features/ibadah/kelas.gd`.

Checks:
- SELFTEST OK and IBADAH TEST OK.
- The lesson audit gives `fails=0`: all 17 lessons play through, +5 mata is paid once, and wrong answers stay neutral.
- The Rehat screen and picker were not seen on screen, because no web export or screenshot was made.

## What was built
1. **Chapters:** every lesson over 25 slides is split into parts of about 16 slides, cut only at existing segment boundaries.
   - Between parts, a **Rehat** screen shows "Bahagian N daripada M selesai!" with progress dots and two buttons, Teruskan and Simpan & keluar.
   - Progress is saved in State `kelas[lid].bahagian` and `.earned`, and the picker offers "Sambung bahagian N".
   - Mata and cards are still paid once, at the end.
2. **Picker:** a ✓ when done, and "≈N min" or "N bahagian · ≈M min setiap bahagian".
3. **Ustaz reactions:** they cover both Semakan Ustaz checks and lesson questions.
   - Right answers play `reaksi.betul.1-4` and wrong answers play `reaksi.cuba.1-3`. The line is picked at random; this is cosmetic, not a reward.
   - The ustaz plays "talk" for right and "think" for wrong. There is no nod animation.
4. **Page hint:** after 2 wrong tries, a grey-blue "Lihat m/s N" chip appears.
5. **Unchanged:** `kelas_selesai` is emitted as before, and the ustaz already points on dalil slides.

## Notes
- Sort, order and gate steps have no ustaz reaction.
- `kelas[lid]` can now exist without a `done` key, so read it with `.get("done", false)`.
- Proposal: add a "nod" animation to `avatar_anim.gd`.
