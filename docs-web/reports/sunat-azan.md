# G-012 report: sunat prayers + azan hook (saved by orchestrator, 2026-12-02)

Status: the code is written and loads cleanly. SELFTEST OK and IBADAH TEST OK pass, but **the sunat flow has not been run in game yet**.

## Sunat prayers
- **Code:** `features/ibadah/solat_sunat.gd` (new). It calls a new `solat.gd` function, `run_sunat(where, nama, niat, rakaat)`, which reuses the fardhu saf, niat, veil and rakaat-dots flow. Nobody is shown praying.
- **Entry:** a "Solat Sunat X" prompt at the masjid saf and the surau saf. The prompt is hidden while a fardhu is owed.
- **Rules:**
  - Wuduk is required but not consumed.
  - Reward is +5 mata, never Syiling.
  - Each jenis can be done once per game day (State key `sunat`).
  - A missed sunat records nothing.
  - Witir only appears after tarawih.
- **Jenis:** dhuha, tarawih, witir, aidilfitri, aidiladha, gerhana. Niat and Arabic images come from verified data and are all present.
- **Today only Dhuha appears.** The others wait for an acara calendar that sets the State keys `acara_aktif`, `acara_hari` and `gerhana`.

## Azan hook
- On each `waktu_azan`, it plays `res://assets/audio/azan.ogg` (or `.mp3`) for 30 s with a 3 s fade.
- If there is no file, it plays the chime.
- It respects the Tetapan "Muzik & bunyi" setting.
- **No recording has been added yet.** A licensed recording is needed, and Faris must approve it.

## Content flags (red line 7)
- Values taken from Roblox AcaraConfig that are not in the book data: +5 points, tarawih = 8 rakaat (the book allows 8 or 20), and the event hours.
- The Dhuha window is derived as end of Subuh + 28 min (from the book's Waktu Dhuha text) until Zohor. **This needs confirming.**
- The Dhuha niat has no rumi in the data, so that line is blank.
- The SUNAT_NOTA notes and Witir's one-rakaat niat are not shown.
