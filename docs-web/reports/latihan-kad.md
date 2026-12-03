# G-017 report: latihan drag activities + Kad Ilmu collection (saved by orchestrator, 2026-12-03)

Checks:
- SELFTEST OK and IBADAH TEST OK.
- Both activities were driven headlessly: 6 wuduk cards and slots, and 4 aurat cards with 2 bins. Each paid +2 mata.
- Nothing has been checked visually yet.

## Latihan (`features/ibadah/latihan.gd`)
- **Susun Rukun Wuduk:** the 6 verbatim `rukunWuduk` strings from `silibus_hadas` go into the slots "Langkah 1-6".
- **Aurat sort:** the bins are "Aurat lelaki" and "Aurat perempuan". There are only 4 cards (the verbatim batas sentences and dalil terjemahan lines), because the book has no discrete item list. **This is a content gap.**
- **Controls:** drag a card, or tap the card then tap the target.
  - A wrong drop shows a grey-blue flash and a shake, with no sound.
  - The finish panel says "Selesai!" with "Main lagi" and "Tutup".
- **Reward:** a fixed +2 mata, once per activity per real date (`firstDone["latihan_<id>"]`). No Syiling.
- **Where it is offered:**
  - "Cuba latihan?" after `silibus_hadas` and `d1_ceramah_aurat` finish.
  - The "Latihan" phone app.
  - A "Latihan" button in Kad Ilmu.

## Kad Ilmu collection (`kad_ilmu.gd`)
- Uncollected cards show as silhouettes with "?" and "Belajar: <lesson title>".
- The header shows "Semua kad · x / 62", with "n / m" for each topic.

## Proposals
- An `app_latihan.webp` icon. The Latihan app currently has none.
- A "Latihan" button on the lesson-finish board. This needs a change in `kelas.gd`.
