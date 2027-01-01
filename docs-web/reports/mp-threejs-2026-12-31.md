# Multiplayer test: Three.js game (2026-12-31)

Branch `threejs`, local dev server and local relay only. Real headless Chrome clients (at most 3) with real mouse clicks,
plus `ws` bots. Nothing in `web/src` or `server/` was changed. The hosted relay was not contacted.

Harness: `web/tools/mp.mjs`. Smoke test: `node tools/mp.mjs` in `web/` (about 25 s). The dev server listens on `localhost:5173`,
not `127.0.0.1:5173`. Screenshots: a temporary folder on the test computer, scenario scripts
one folder up (`s1.mjs` to `s16.mjs`). That folder is temporary.

## Bugs (all reproduced)

None is high. The old Godot build's main bugs are not back (see "Passed").

| # | Sev | Steps | Evidence | Cause | Smallest fix |
|---|---|---|---|---|---|
| 1 | Med | In a room, lose the server for more than 60 s with the room gone on return (tested: relay restarted). Dialog "Masuk semula ke bilik yang sama?", press Cuba Lagi. | Toast "Bilik itu tidak dijumpai. Semak gambar.", then the child is alone with no further choice. `cuba-lagi.jpg`, `s8.mjs`. | `web/src/features/net.js:79` calls `connect('join', lastCode)` without `again: true`, so the relay (`server/index.js:231`) will not reopen the room. Only the automatic retry sends it (`net/client.js:33`). | Pass an `again` flag from this dialog into `createClient`'s first message (with hour and day). If it still fails, say the room has closed and offer Buat Bilik. A normal restart after 5 minutes still cannot reopen. |
| 2 | Med | Phone 844x390, room with 10, tap the room button. | Only your own row is visible. All 9 friends and every Senyapkan button are below the fold. `ph-players.jpg`. | `features/net.js:96` puts the large code cards above the list. | On `max-height: 520px`, shrink the code cards (or put them in one line with the title). |
| 3 | Low | Pray in a room, leave, create or join a room in the same prayer time, pray again. | Mata 10, then 20, for the same day and prayer. `s14.mjs`. | `core/state.js:56` `roomEnter` starts an empty `solat` record every time, and `features/solat.js:143` pays mata from it. | Remember paid `day:waktu` keys for room prayers until reload, or per room code, and pay once. |
| 4 | Low | Friend starts "Lumba Basikal". | You see them running on foot at bicycle speed, no bicycle. `lumba.jpg` against `lumba-own.jpg`. | `net/friends.js:54` reads the vehicle only from `ctx.kenderaan.riding`. The race sets `player.ride` itself (`games/kampung.js:137`). | In `send()`: `const car = ctx.kenderaan?.riding \|\| (av.anim === 'kayuh' ? 'basikal' : '')`. |
| 5 | Low | Friend plays congkak. | You see them standing on the stool, their own screen shows them seated. `congkak.jpg`. | `net/friends.js:9-10`: pose `congkak` is not in `ALIAS` or `KNOWN`, so it is sent as `idle`. | Add `congkak: 'sit'` to `ALIAS`. |
| 6 | Low | Senyapkan a friend. That friend leaves and joins again (or your relay restarts, giving everyone new ids). | The friend is unmuted and their messages show again. `mute-rejoin.jpg`, `s11.mjs`. | `net/friends.js:13,32`: `muted` holds connection ids. | Key the set by name numbers (`p.n` and `p.a`). Two friends with the same name would share the mute. |
| 7 | Low | Phone 844x390, Tukar Nama. | All 8 animal buttons are below the fold, only the heading "Haiwan" shows. `ph-names.jpg`. (Old bug 22.) | `features/net.js:37`, `net.css:3`: names and animals are stacked. | Two columns on short, wide screens. |

## What passed

- **Create and join** by pictures, from the title menu (returning and brand-new player) and from Pause. A new player who leaves gets the story opening, as designed.
- **Wrong code:** clear message, picker stays open, the game does not start alone.
- **Full room:** the 11th player gets "Bilik sudah penuh (10 orang)." with Main Sendiri and Cuba Lagi.
- **Looks and names:** boy, girl, shop clothes, and a change of clothes in the room all show correctly on the other side.
- **Spawn:** three children joining get three different spots.
- **Walking:** friend shown at a median 4.14 m/s for a real 4.2 (5th to 95th percentile 3.2 to 6.7 on an uncapped headless frame rate). No visible jerk in stills; not judged by eye in motion.
- **Bicycle and scooter** models show under friends. **Emotes and quick chat** arrive, **mute** hides chat while the friend stays connected.
- **Sweeping together:** one set of leaves, both screens at 22/40.
- **Selfie to friends:** toast, "Gambar dari bilik" in Mesej, photo redrawn with the sender's clothes.
- **Friends on the big map** and minimap (purple dots).
- **Wuduk:** friend sees each gesture. **House chair:** friend sees the child sitting. **Library and class:** the friend is visible where they are and does not freeze.
- **Own save:** day 10, 09:00, streak 7, prayer record and coins all return after Keluar Bilik, a reload, and closing the page mid-room. Coins and mata earned in the room are kept, as designed.
- **Connection:** 20 s black hole ends back in the same room by itself; friend shows "(rehat)" meanwhile. Relay restart brings both clients back. Hidden tab: a friend who joined meanwhile appears. Host leaving hands the room over; leaving and rejoining works.
- **Unreachable relay:** "Server sedang bangun" with seconds and Batal, after 60 s an error with Main Sendiri and Cuba Lagi; playing alone and retrying from Pause both work.
- **Two rooms at once:** nothing leaks between them.
- **10 players:** 175 to 155 frames a second on this PC (headless). With the CPU slowed 4 times: 26 alone, 18 with 10, so a weak phone is at risk even before friends arrive. Per client about 9 KB/s down (75 messages/s, about 32 MB per hour of constant movement) and about 1 KB/s up.
- **Phone 844x390:** title, menu, code picker, wrong code, code card, HUD, Sembang and Pause have no covered or off-screen buttons.

## Red lines

- **No praying avatar:** a bot recorded every pose received while two children went through Solat Zohor. Only `idle` and `walk`. Friends stand on separate saf places.
- **No free text:** no `<input>` or `<textarea>` in `web/src`. The relay accepts only numbers and listed ids.
- **No typed Arabic** seen on any multiplayer screen.

## Not tested

- A real phone, a real touch screen (mobile emulation with mouse events), two networks, and the hosted relay.
- Girls' saf, surau saf, and two children pressing "Isi mana-mana" in the same instant.
- Two children in the same lesson, mini-game or wuduk tap at once.
- Fishing, penalty, goalkeeper and football as seen by a friend.
- Outage longer than 60 s while friends stay in the room. The 10 and 2 minute room expiry. The wrong-code and create rate limits.
- Audio.

## Most valuable improvements for children playing together

1. **One thing to do together, with a goal.** Sweeping is the only shared task. Add a two-player congkak or a penalty shootout between friends.
2. **Group quiz or lesson:** everyone answers at their own place, others see only "3/5 sudah jawab", never who was wrong. Planned as phase 6 before.
3. **Show what a friend is doing:** a small icon over the name (in class, library, game, wuduk). Today a child in a menu just stands there.
4. **"Jom ke masjid" with a marker:** tapping a friend in Pemain, or their quick message, points the way to them.
5. **Tell friends apart:** the Pemain list shows the same generic icon for every friend. Show their portrait, and mark the host.
6. **Make invite easy:** keep the four pictures readable on the HUD (they are 20 to 26 px), or enlarge on tap without the full list.
