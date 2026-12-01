# Fiqh Adventure relay server

A small Node.js WebSocket relay for "Main Bersama". It keeps rooms of up to 8 players and forwards validated JSON events between them. It stores nothing except live room state.

## Run locally

```
cd server
npm install
node index.js        # listens on port 9080 (override with PORT=...)
npm test             # self-checks: protocol (test.js) and public-host limits (test-limits.js)
```

Health check: `GET http://localhost:9080/health` returns `{"ok":true,"rooms":N,"clients":N}`.
The Godot client picks its server from `godot/net/servers.json` (first entry is `ws://localhost:9080`).

## Rules the server enforces (kid safety)

- No free text anywhere. Names are `n` (index 0-11 into `names.json` "nama") and `a` (0-7 into "haiwan"); chat is a phrase id from a fixed list; colours must be `#rrggbb`. Anything else is rejected with `{"t":"error","code":"tidak_sah"}`.
- Max message 1024 bytes, text frames only.
- Room: at most 8 players. Code = 3 pictures out of 8 (`kucing bulan padi bintang layang perahu buku lampu`), sent as an index array such as `[0,3,5]`.
- Rate limits per client: `pos` 15 Hz, `chat` 1 per 2 s (the client is told `pelan`), `emote` 2 per s, other events 5-10 per s. Excess is dropped.
- Host-only events: `clock`, `kelas_slide`. The host is the first player; if the host leaves, the next player becomes host (`{"t":"host"}`).
- A room is deleted 10 minutes after its last player leaves. A room nobody else ever joined is deleted after 1 minute, so the 512 codes free up quickly. Dead sockets are dropped by ping/pong every 15 s.
- Public-host limits (all set by environment variable): at most `MAX_CLIENTS` sockets in total (default 500), `MAX_PER_IP` per IP (default 60, generous because a whole class shares the school's IP), `CREATES_PER_MIN_PER_IP` room creations per minute (default 20), and one create or join per second per socket. A refused create gets `pelayan_penuh` ("Pelayan sibuk"); a refused socket is closed with 1013 or, for a foreign origin, 1008.
- `ALLOWED_ORIGINS` (optional, comma list) limits which web pages may connect, e.g. `.itch.zone,http://localhost:8060`. An entry starting with `.` matches any subdomain. Native builds send no Origin and are always allowed. Leave it empty until the hosting page is final.
- On SIGTERM (a redeploy) every client is closed with 1001, so players see "disconnected" at once.

## Protocol (JSON text frames)

Client to server:
- `{t:"create", n, a, look}` or `{t:"join", code:[i,j,k], n, a, look}` (`look` = `{gender:"L"|"P", age, skin, baju, ...}` with hex colours)
- `{t:"leave"}`
- `{t:"ev", e:<event>, d:{...}}`

Server to client:
- `{t:"joined", id, code, host, peers:{id:{n,a,look}}, clock}`
- `{t:"peer_join", id, p:{n,a,look}}`, `{t:"peer_leave", id}`, `{t:"host", id}`
- `{t:"ev", from, e, d}` (never echoed to the sender)
- `{t:"error", code}`: `tidak_sah`, `tiada_bilik`, `bilik_penuh`, `bukan_hos`, `pelan`, `sudah_dalam_bilik`, `pelayan_penuh`

Events and payloads:

| event | payload | who |
|---|---|---|
| `pos` | `{x,y,z,r,a}` (r = yaw radians, a = animation name) | everyone, 10 Hz |
| `emote` | `{e:"wave"|"clap"}` | everyone |
| `chat` | `{id:<phrase id>}` | everyone |
| `saf_slot` | `{slot:0-63, on:bool}` | everyone |
| `sapu_leaf` | `{id:0-999}` | everyone |
| `kelas_slide` | `{lesson:<id>, slide:0-99}` | host only |
| `kelas_answered` | `{slide:0-99}` | everyone |
| `wuduk_anim` | `{a:"wuduk_..."}` | everyone |
| `clock` | `{hour:0-48, day:1-9999}` | host only; the last value is sent to new joiners |

To add an event, add one line to `EVENTS` in `index.js`.

## Deploy (Render, Fly.io or Railway)

The server is one file plus `ws`, with no database. It reads `PORT` from the environment.

- Render (chosen for D-01): New → Web Service → connect `ahmadfarismk/fiqhadventureWEB`, branch `main`, **Root Directory `server`**, Runtime Node, Build `npm ci`, Start `node index.js`, Health Check Path `/health`, **Instances 1**. Render terminates TLS, so the game connects to `wss://<name>.onrender.com`. A `render.yaml` Blueprint is not used because the repo's root `.gitignore` only admits the four project folders.
- Railway: New project from the repo, set the root directory to `server`. Start command `node index.js`.
- Fly.io: `fly launch` inside `server/` (it picks up the `Dockerfile`, port 8080), force HTTPS on, and keep one machine running (`min_machines_running = 1`, `auto_stop_machines = "off"`).
- Any Docker host: `docker build -t fiqh-relay server && docker run -p 8080:8080 fiqh-relay`.

Then edit the `production` entry in `godot/net/servers.json` to the real `wss://` URL and re-export the game.

Notes for production:
- A page served over https (itch.io) can only open `wss://`, never `ws://`.
- One Node process comfortably serves hundreds of rooms. State is in memory, so run one instance only; for several instances, route by room code (sticky) or move rooms to Redis.
- Free tiers sleep when idle (Render free: after about 15 minutes) and take about 30 s or more to wake, longer than the client's 12 s connect timeout (`CONNECT_TIMEOUT` in `godot/net/net.gd`). So on a sleeping free instance the **first** try fails with "Tidak dapat menyambung" and a retry a few seconds later works. For classroom use, run an always-on paid instance. For a free pilot, either warn the teacher to press once and retry, or have the client call `GET /health` when the Main Bersama menu opens so the server wakes while the child is choosing (proposal for the net owner, not done here).
- Check it is live: `curl https://<name>.onrender.com/health`, then connect from a browser console: `new WebSocket("wss://<name>.onrender.com").onopen = () => console.log("ok")`.
- Rooms of 8 at 10 Hz `pos` use roughly 8 x 7 x 10 x 100 bytes = 56 KB/s per room outbound.
