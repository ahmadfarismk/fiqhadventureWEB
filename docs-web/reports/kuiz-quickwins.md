# G-015 report: kuiz quick wins (saved by orchestrator, 2026-12-03)

Files: `godot/features/ibadah/kuiz.gd` and `godot/data/voice_ibadah.json` (+8 lines).

1. **Summary:**
   - 1-3 stars, plus "Skor terbaik: n / m".
   - When the best score improves, a gold "Rekod terbaik baharu!" banner pops and `reaksi.rekod` plays.
   - Rewards are unchanged.
2. **Ustaz reactions:**
   - After each MCQ, Eja and Padan answer, a grey-blue line shows "Ustaz Hakim: …" or "Ustazah Aminah: …". The speaker alternates by bab.
   - Lines rotate in order, not at random: `reaksi.betul.1-4` for right and `reaksi.cuba.1-3` for wrong.
   - The voice does not block the quiz.
   - Every voice line is Ustaz Hakim's, so a line shown under Ustazah Aminah's name still plays in his voice. **This is a known mismatch.**
3. **Page hint:** after 2 wrong tries on one MCQ, a grey-blue "Lihat m/s N" chip appears.

Checks:
- SELFTEST OK and IBADAH TEST OK.
- The kuiz audit passes. The `jumaat` bab is flaky in the test harness: answer counts change from run to run, and a re-run passed 8/8. Its bank has 15 questions.
- The orchestrator fixed a freed-instance error in `world/penduduk.gd:607` that this run exposed.

Not done: no screenshots, and the banner's pop pivot may be slightly off-centre.
