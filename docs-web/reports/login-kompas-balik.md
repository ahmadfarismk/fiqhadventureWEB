# G-011 report: daily login reward, compass, balik rumah, mission list (saved by orchestrator, 2026-12-02)

The web export was checked at 640x360. SELFTEST OK passes.

## 1. Daily login reward (`daily.gd`)
- A fixed 7-day cycle `[5,5,10,10,15,15,30]` Syiling. These amounts are placeholders for Faris to confirm.
- The "Ganjaran Harian" panel opens once per real day when the game is calm. It can also be opened from the "Ganjaran" phone app.
- It pays Syiling only, is never tied to prayer, and missing a day doesn't reset the cycle.
- Saved in State `login`. The claim survived a page reload.

## 2. Screen compass (`kompas.gd`)
- It follows `Game.telefon.objective` and shows a gold arrow with "<place> · <n> m".
- The arrow sticks to the screen edge when the target is off screen.
- It is hidden within 4 m of the target, while a panel is open, and when there is no objective.

## 3. Balik rumah (`rumah.gd`): written, not seen running
- At 21:45 a warning plays (Mak, `rumah.amaran`).
- At 22:00 the screen fades, the player is taken off any vehicle, and placed beside their bed (or a house door), then Mak says `rumah.balik`.
- If the player is busy, it retries until they are free, up to dawn.
- It is skipped while the story is running.

## 4. Objective chip (`guide.gd`)
- Tapping the chip opens "Misi Hari Ini" with a Tunjuk button per task. Tunjuk sets the marker and the compass.

## Proposals
- `ui.gd`: add a public `objective_tapped` signal. Today `guide.gd` reaches into `UI._objective`.
- Dates: the daily tasks reset on Malaysia time (+8), but the login reward uses the device date.
- Story: call `set_objective` from the story so the compass also shows during it.
- Selftest: none of these features are covered yet.
- New voice lines without audio: `rumah.amaran`, `rumah.balik`.
