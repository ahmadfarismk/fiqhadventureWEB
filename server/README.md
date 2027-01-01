# Fiqh Adventure relay server

A small Node.js WebSocket relay for "Main Bersama". It keeps rooms of up to 10 players and forwards validated JSON events between them. It stores nothing except live room state.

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
- Room: at most 10 players. Code = 4 different pictures out of 8 (`kucing bulan padi bintang layang perahu buku lampu`, 1,680 codes), sent as an index array such as `[0,3,5,1]`. After `FAIL_MAX` wrong codes (default 30) in 5 minutes an IP gets `pelan` until those 5 minutes are over. A whole class shares one IP, so a few typos must not block anyone.
- Rate limits per client: `pos` 15 Hz on average (up to 20 at once after a network hiccup), `chat` 1 per 2 s (the client is told `pelan`), `emote` and `look` 2 per s, other events 5-20 per s. Excess is dropped.
- Host-only events: `clock`, `kelas_slide`. The host is the first player; if the host leaves, the next player becomes host (`{"t":"host"}`).
- A room is deleted 10 minutes after its last player leaves. A room nobody else ever joined is deleted after 2 minutes, so unused codes free up quickly. Dead sockets are dropped by ping/pong every 15 s.
- A player whose connection is cut (no goodbye) keeps their place for `GRACE_MS` (default 20 s). Joining again with the secret `key` gives the same id back, so friends never see a leave and a join.
- Writes to one player are bundled for 40 ms. Without it a full room costs about three times as much CPU.
- Public-host limits (all set by environment variable): at most `MAX_CLIENTS` sockets in total (default 500), `MAX_PER_IP` per IP (default 60, generous because a whole class shares the school's IP), `CREATES_PER_MIN_PER_IP` room creations per minute (default 20), and one create or join per second per socket. A refused create gets `pelayan_penuh` ("Pelayan sibuk"); a create or join sent too soon gets `pelan`; a refused socket is closed with 1013 or, for a foreign origin, 1008.
- `ALLOWED_ORIGINS` (optional, comma list) limits which web pages may connect, e.g. `.itch.zone,http://localhost:8060`. An entry starting with `.` matches any subdomain. Native builds send no Origin and are always allowed. Leave it empty until the hosting page is final.
- On SIGTERM (a redeploy) every client is closed with 1001, so players see "disconnected" at once.

## Protocol (JSON text frames)

Client to server:
- `{t:"create", n, a, look, hour, day}`: `hour`/`day` = the time the room starts at (10:00 on day 1 when missing)
- `{t:"join", code:[i,j,k,l], n, a, look}`. `look` = `{gender:"L"|"P", age, skin, baju, ...}` with hex colours, plus worn shop items as ids (`kepala atas bawah set`)
- `{t:"join", code, key, again:true, hour, day, n, a, look}`: back after a lost connection. If the server was restarted and forgot the room, the first one back opens it again with the same code and time (only in the first 5 minutes after a start).
- `{t:"sync"}`: ask for the full state (the game does this every 10 s and after a hidden tab)
- `{t:"leave"}`
- `{t:"ev", e:<event>, d:{...}}`

Server to client:
- `{t:"joined", id, key, code, host, peers:{id:{n,a,look,d}}, start:{hour,day,ago}, sapu:[leaf ids], clock}`: `d` = that player's last `pos`; room time = `start` + `ago` ms of real time; `clock` is only for older clients
- `{t:"sync", id, code, host, peers, start, sapu}`: the same truth again, the answer to `sync`
- `{t:"peer_join", id, p:{n,a,look}}`, `{t:"peer_leave", id}`, `{t:"host", id}`
- `{t:"ev", from, e, d}` (never echoed to the sender)
- `{t:"error", code}`: `tidak_sah`, `tiada_bilik`, `bilik_penuh`, `bukan_hos`, `pelan`, `sudah_dalam_bilik`, `pelayan_penuh`

Events and payloads:

| event | payload | who |
|---|---|---|
| `pos` | `{x,y,z,r,a,v?,t?,b?}` (r = yaw radians, any angle; a = animation name; v = vehicle id; t = sender's clock in ms; b = 0-7, what the child is busy with) | everyone, 10 Hz while something changes |
| `look` | same as `look` above | everyone, when clothes change |
| `emote` | `{e:"wave"|"clap"}` | everyone |
| `chat` | `{id:<phrase id>}` | everyone |
| `foto` | a photo as numbers: `{k,x,y,z,r,u:[3],q:[4],f,a,g,m,l,w,c,cy,s:[[i,x,y]]}` (indexes into web/src/data/foto.js); 1 per 5 s; the friend's game draws it again | everyone |
| `main` | games with friends: `{g:'lumba'|'congkak'|'penalti', k:'ajak'|'sertai'|'tolak'|'batal'|'mula'|'gerak'|'skor'|'habis'|'keluar', s:0-999999, to?:[player ids], n?:0-9999, v?:[up to 6 numbers, |x| <= 2000]}`; sent only to `to` when given (ids not in the room are dropped), else to everyone; unknown fields dropped; 10 per s | everyone |
| `saf_slot` | `{slot:0-63, on:bool}` | everyone |
| `sapu_leaf` | `{ids:[...]}`, up to 40, id = round x 40 + leaf | everyone |
| `kelas_slide` | `{lesson:<id>, slide:0-99}` | host only |
| `kelas_answered` | `{slide:0-99}` | everyone |
| `wuduk_anim` | `{a:"wuduk_..."}` | everyone |
| `clock` | `{hour:0-48, day:1-9999}` | host only; kept for older clients, the game now uses `start` |

To add an event, add one line to `EVENTS` in `index.js`.

## Deploy (Render, Fly.io or Railway)

The server is one file plus `ws`, with no database. It reads `PORT` from the environment.

- Render (chosen for D-01): New → Blueprint → connect `ahmadfarismk/fiqhadventureWEB`. It reads `render.yaml` at the repo root (service `fiqh-relay`, free plan, Singapore, root `server`, health check `/health`). Keep one instance. Render terminates TLS, so the game connects to `wss://<name>.onrender.com`.
- Railway: New project from the repo, set the root directory to `server`. Start command `node index.js`.
- Fly.io: `fly launch` inside `server/` (it picks up the `Dockerfile`, port 8080), force HTTPS on, and keep one machine running (`min_machines_running = 1`, `auto_stop_machines = "off"`).
- Any Docker host: `docker build -t fiqh-relay server && docker run -p 8080:8080 fiqh-relay`.

Then edit the `production` entry in `godot/net/servers.json` to the real `wss://` URL and re-export the game.

Notes for production:
- A page served over https (itch.io) can only open `wss://`, never `ws://`.
- `node load.js ws://localhost:9080 30 15` walks 30 full rooms for 15 s and prints what arrived and how late (start the relay with `MAX_PER_IP=2000 MAX_CLIENTS=2000 CREATES_PER_MIN_PER_IP=200`). On a developer PC, 12 Dec 2026: 50 full rooms, nothing lost, about 0.5-1% of one CPU core per room. Render's free plan has 0.1 CPU, so plan for a few full rooms there, not dozens.
- State is in memory, so run one instance only; for several instances, route by room code (sticky) or move rooms to Redis.
- Free tiers sleep when idle (Render free: after about 15 minutes) and take up to a minute to wake. The web client calls `GET /health` early (`godot/features/net/lobby.gd`) to wake it, and the waiting screen keeps trying for 60 s (`CONNECT_FOR` in `godot/net/net.gd`).
- Check it is live: `curl https://<name>.onrender.com/health`, then connect from a browser console: `new WebSocket("wss://<name>.onrender.com").onopen = () => console.log("ok")`.
- Rooms of 10 at 10 Hz `pos` use roughly 10 x 9 x 10 x 100 bytes = 90 KB/s per room outbound.
