# Fiqh Adventure relay server

A small Node.js WebSocket relay for "Main Bersama". It keeps rooms of up to 10 players and forwards validated JSON events between them. It stores nothing except live room state.

## Run locally

```
cd server
npm install
node index.js        # listens on port 9080 (override with PORT=...)
node test.js         # self-check
```

Health check: `GET http://localhost:9080/health` returns `{"ok":true,"rooms":N,"clients":N}`.
The Godot client picks its server from `godot/net/servers.json` (first entry is `ws://localhost:9080`).

## Rules the server enforces (kid safety)

- No free text anywhere. Names are `n` (index 0-11 into `names.json` "nama") and `a` (0-7 into "haiwan"); chat is a phrase id from a fixed list; colours must be `#rrggbb`. Anything else is rejected with `{"t":"error","code":"tidak_sah"}`.
- Max message 1024 bytes, text frames only.
- Room: at most 10 players. Code = 4 pictures out of 8 (`kucing bulan padi bintang layang perahu buku lampu`, 4096 codes), sent as an index array such as `[0,3,5,1]`. A wrong join code makes that IP wait 3 s x fails (max 60 s) before the next join (error `pelan`).
- Rate limits per client: `pos` 15 Hz, `chat` 1 per 2 s (the client is told `pelan`), `emote` 2 per s, other events 5-10 per s. Excess is dropped.
- Host-only events: `clock`, `kelas_slide`. The host is the first player; if the host leaves, the next player becomes host (`{"t":"host"}`).
- A room is deleted 10 minutes after its last player leaves. Dead sockets are dropped by ping/pong every 15 s.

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

- Render: New Web Service, root directory `server`, build `npm install`, start `node index.js`, health check path `/health`. Render terminates TLS, so the game connects to `wss://<name>.onrender.com`.
- Railway: New project from the repo, set the root directory to `server`. Start command `node index.js`.
- Fly.io: `fly launch` inside `server/` (internal port 8080 via `PORT=8080`, force HTTPS on).

Then edit the `production` entry in `godot/net/servers.json` to the real `wss://` URL and re-export the game.

Notes for production:
- A page served over https (itch.io) can only open `wss://`, never `ws://`.
- One Node process comfortably serves hundreds of rooms. State is in memory, so run one instance only; for several instances, route by room code (sticky) or move rooms to Redis.
- Free tiers sleep when idle, so the first player may wait 30 s for wake-up (the client shows a "menyambung" message and times out at 12 s).
- Rooms of 8 at 10 Hz `pos` use roughly 8 x 7 x 10 x 100 bytes = 56 KB/s per room outbound.
