# G-007 multiplayer report (2026-12-01)
Verified with local relay + two browser tabs: preset names, Buat/Sertai Bilik with 3-picture code, quick-chat bubbles, emotes, remote avatars + name labels, leave cleanup, host clock sync. `node server/test.js` passes.
Files: server/{index.js,test.js,package.json,README.md}; godot/net/{net.gd (NetClient), servers.json, names.json, phrases.json}; godot/features/net/{_group.gd, lobby.gd, remotes.gd}.
Protocol: JSON frames. C→S {t:create|join, n, a, look, code?}, {t:leave}, {t:ev, e, d}. S→C joined/peer_join/peer_leave/host/ev/error. Server validates every event schema; no free text; 1 KB max; 8/room; pos 15 Hz; chat 1/2 s; empty rooms dropped after 10 min; GET /health.
API: Game.net.broadcast(e, d), peers(), my_id, is_host, room_code; Bus "net_<e>" {from, data}; net_joined/left/peer_join/peer_leave/host.
Hooks: saf_slot {slot 0-63, on}, sapu_leaf {id}, kelas_slide {lesson, slide} (host), kelas_answered {slide}, wuduk_anim {a}.
Flag: "Assalamualaikum" phrase hidden (SHOW_CONFIRM=false in lobby.gd) until Faris approves.
Untested: 3+ clients, host handover, Senyapkan, room-full path, real devices.
Daniel: host server with wss:// and set servers.json production; scaling notes (in-memory, single instance; free tiers sleep ~30 s vs 12 s client timeout); teacher mode; reconnect; live player list; bubble/label polish; 8-client + load test.
