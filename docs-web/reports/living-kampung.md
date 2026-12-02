# G-013 report: living kampung (saved by orchestrator, 2026-12-02)

Status: done. Headless runs are clean and SELFTEST OK passes. The web build has not been viewed in a browser, and FPS has not been measured.

## Files
- `world/penduduk.gd` (new):
  - 6 villagers pace road verges, avoiding spawn, the wuduk pavilion, the masjid and every building.
  - 3 kids play on the padang with a ball.
  - 6 chickens near porches, drawn as one MultiMesh.
  - 1 cat near Kedai Runcit.
- `world/world.gd`:
  - `Ambient` replaced by `Penduduk`; `ambient.gd` deleted.
  - Added `set_life_level(0|1|2)` and `get_life_level()`.
  - `npc()` now registers every NPC for look, wave and nod reactions.
  - New F6 debug shots: penduduk, kanak, ayam, kucing.

## Behaviour
- **Night:** villagers go home between 21:25 and 23:05 and return between 05:30 and 06:30. Kids go home at 19:54 and return at 06:36.
- **Azan:** up to 3 villagers walk to the masjid door and vanish, then reappear after the prayer window. Nobody is shown praying.
- **Reactions:** an NPC within 6 m turns its head toward the player. Within about 3.4 m it waves or nods, at most once per 25 s, and only when idle.

## Performance levels

| Level | When | Villagers | Kids | Chickens | Hide/freeze beyond |
|---|---|---|---|---|---|
| 0 | off | none | none | none | everything hidden |
| 1 | default on touch | 3 | 2 | 3 | 28 m |
| 2 | default on desktop | 6 | 3 | 6 | 40 m |

Villagers and kids beyond 16 m update at 5–10 Hz.

## Open items
- Ustaz pointing during kelas: proposed for `kelas.gd` as `ustaz.play("point")`.
- Story NPCs are not hidden or frozen at distance.
- Core proposal: a "Grafik" setting in Tetapan that calls `Game.world.set_life_level`.
- Chickens and cat are not collision-checked against porch props.
- Wave frequency and hide distances need a playtest.
