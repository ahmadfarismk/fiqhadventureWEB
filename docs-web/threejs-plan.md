# Fiqh Adventure: Godot → Three.js

Decided by Faris in December 2026: Godot is no longer used, because it made the browser game choppy. The game in `web/` (Three.js + Vite) replaces it.
Branch `threejs`. `godot/` stays in the repo as the reference until the switch-over.

## Phases

| # | What | State |
|---|---|---|
| 1 | Movement, camera, village, characters, light, UI look | done |
| 2 | Lessons, prayer, wudhu, quiz, jobs, shop, house, vehicles, map, phone apps | done |
| 3 | Story (prologue + 7 chapters), voices, music | done |
| 4 | Multiplayer on the same relay server and message format | done against the local server; not tried on the live relay |
| 5 | Phone controls, loading screen | done; not tried on a real phone |
| 5b | Solid rooms, mini-games, livelier village, real phone with camera and messages (29 Dec 2026) | done on this computer; not tried on a real phone |
| 5c | Full revamp (29-30 Dec 2026): characters, buildings, jobs, shop, mini-games, wuduk by washing the body, classroom games, loading screen, menus and every UI frame | done on this computer; not tried on a real phone or in a shared room |
| 6 | Switch the website over | **needs Faris's approval** |

## How it is put together

- `src/core/` engine: player, camera, collision grid, input, clock, save, audio, quality, `spots` (nobody stands inside a friend).
- `src/world/` the village, one merged mesh per material, about 60 to 85 draw calls. `vehicles.js` builds the three vehicles.
- `src/avatar/` the characters (one skinned mesh each) and every pose. **No prayer poses exist, and none may be added (red line 1).**
- `src/features/*.js` load by themselves: `export default { id, order, init(ctx), update(dt, ctx) }`.
- `src/games/` mini-games: `kit.js` (level picker, HUD, stars), `padang.js` (Penalti, Jaga Gol, 3 lawan 3), `kampung.js` (Congkak, Memancing, Lumba Basikal). Registered in `features/mainan.js`. Stars only, never Syiling.
- `src/data/roleplay/warga.js` + `features/penduduk.js`: 13 villagers with a day plan, small talk, friends who follow. Ordinary chatter only.
- `features/telefon.js`: the phone. While an app runs, `ui.host` puts every `ui.panel` on the phone's screen. `features/kamera.js`, `features/mesej.js`, lists in `data/foto.js` (append only; sizes repeated in `server/index.js` FOTO).
- `src/belajar/`: the classroom games. `rancang.js` turns any lesson into games (pure data, tested), `gelanggang.js` is the 3D classroom, `susun.js` build and carry, `lompat.js` hop, sort and throw, `ingatan.js` spaced review, `taman.js` the class garden. Wrong options are always true items of another list, never invented. Outside the school the same games run flat, without walking.
- `src/ui/ikon.js` the icons; `src/ui/style.css` every frame. The loading screen is all in `index.html`.
- `src/net/` shared rooms: `client.js` (connection, reconnect, sync), `friends.js` (what you see of others), `pics.js` (room pictures).
- `src/data/` lessons, quiz, story, jobs. Religious wording is copied word for word; never edit it by hand.
- Old full-size pictures are kept in `web/img-src/` (not in git); the game uses the small ones in `public/img/`.

## Run and test

```
npm --prefix web run dev      # http://localhost:5173
node server/index.js          # local rooms, ws://localhost:9080
node web/tools/quality.test.mjs
node web/tools/logic.test.mjs
node web/tools/congkak.test.mjs
node web/tools/ibadah.test.mjs
node web/tools/belajar.test.mjs   # every lesson against the book data
```

In the browser console: `(await import('/tools/bench.js')).bench()` measures speed; `(await import('/tools/play.js')).story([])` plays the whole story by itself; `const g = await import('/tools/games.js'); await g.go('penalti', 0); await g.penalti()` plays a mini-game (also `gol`, `bola`, `ikan`, `lumba`, `congkak`).
Fast-forward (about 20x) for long test runs: `const M = g.maya()`, take one screenshot, then `M.maju(seconds)`. Never together with `belajar.js` `cepat()`.
`?relay=wss://…` points a build at another relay (remembered in that browser).

## Left out on purpose

- Solat Tarawih, Witir, Hari Raya and Gerhana as playable prayers: they need an Islamic calendar in the game (their lessons are in).
- Portrait phones: the game asks to turn the phone.

## Needs a decision or an answer

- Is the girls' saf layout right (a block on the right of the prayer hall)? It is a placeholder.
- Danial's women's prayer area and any unpushed Godot changes have to be moved over by hand.
- When to switch the website.
- Prayer gives mata (never Syiling, never Ilmu rank), as in the Roblox and Godot versions. Settled: Faris said yes, 30 Dec 2026.
- Wuduk: the girl keeps her tudung on, with the hand under its front edge. Needs an ustazah's OK (Faris, 30 Dec 2026: an ustazah, not an ustaz).
- Photos to real friends in a room need the relay (`server/`) redeployed with the new `foto` event. Photos to village friends work without it.
