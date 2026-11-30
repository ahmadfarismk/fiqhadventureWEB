# G-008 cerita report (2026-12-01)
Files: godot/features/cerita/{cerita.gd,_group.gd,bab.json}, godot/data/voice_cerita.json (51 lines).
Works (headless-tested): prologue (letterbox, camera shots, Mak/Aisyah/Hafiz, Langkau skip), quest runner (chapter card, objectives with UI.objective + world marker, complete on Bus event / zone / talk / tidur / kuiz), save/resume via State `cerita` {bab, step, done, selesai, prolog}, Bab 7 Kuiz Kampung (verbatim mcq from ibadah_kuiz, neutral wrong), Epilog. F9 = skip objective (debug).
Chapters: Prolog, Bab 1 Pagi Pertama, 2 Kawan dan Kerja, 3 Pakaian Kemas, 4 Perpustakaan, 5 Jumaat dan Jemaah, 6 Cerita di Jeti, 7 Hari Ilmu, Epilog.
Listens: wuduk_sah, kelas_selesai, kerja_selesai, zone_enter, game_start. Emits: cerita_prolog_selesai, cerita_bab_mula, cerita_objektif, cerita_bab_selesai, cerita_tamat.
Placeholders: chapter mata 20/20/20/25/25/25/30 (needs approval); Jeti spot coordinates rough (no Jeti in Map); ct_w/ct_s/ct_k lines written but not wired.
Core proposals: UI.dialog cancel()/skip; documented event payloads; Clock day 0 invalid.
Daniel: script Bab 3–7 scenes; Jeti place + boat scene; Bab 5 perempuan branch; Kad bunting + Sijil Hari Ilmu; epilogue menu; prologue camera visual pass.
