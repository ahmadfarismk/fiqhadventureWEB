# Mini-games with friends (Main Bersama), spec

Status: planned 2026-12-31. For the Three.js game (`web/`) and the relay (`server/`).

## Goal
Two to ten children in one room can invite each other to Lumba Basikal (2-4), Congkak (2) and Penalti (2), see each other play, and get a shared result. Solo games stay as they are.

## Flow
1. At a game's sign, when friends are in the room, the level choice also shows **Main dengan kawan**. No friends in the room: nothing changes.
2. The inviter gets a waiting card: names of who joined, **Mula** (enabled at 2 players), **Batal**. Everyone else gets a small notice with **Sertai** / **Tidak**. It never covers or interrupts a lesson, prayer, wuduk, story talk or another game; it closes itself after 30 s.
3. On Mula, everyone who joined moves to the game and sees the same 3-2-1.
4. Result card for all: places or score, **Main lagi** (needs both), **Tutup**. Every player goes back to where they stood.

## Rules per game
- **Lumba**: same course and rings as solo, no computer riders. The friends' real avatars and bicycles are the rivals (their `pos` events). Each client counts its own rings and reports them; place = rings, then time. Everyone borrows a bicycle, owned or not. Ends when all finish or at the time limit.
- **Congkak**: turn based. Only the chosen hole is sent; both clients run `congkak-logik.js`, so the boards always match. Each move carries its number; a wrong number or illegal hole is ignored. 45 s without a move passes the turn, twice ends the game. Pak Long steps aside.
- **Penalti**: five kicks each, taking turns as kicker and keeper. The kicker sends aim, power and curve; the keeper sends a dive spot. The kicker's client works out the result once and sends it, so both see the same goal or save.

## Protocol
One new relay event, all numbers and known ids, no text:
`main` `{g: 'lumba'|'congkak'|'penalti', k: 'ajak'|'sertai'|'tolak'|'batal'|'mula'|'gerak'|'skor'|'habis'|'keluar', s: <session 0-999999>, to?: [player ids], n?: 0-9999, v?: [up to 6 finite numbers, |x| <= 2000]}`
- Rate 100 ms, burst 10. Unknown fields are dropped. Ids in `to` must be members of the room.
- An older relay answers `tidak_sah`: the client then says games with friends are not available and offers solo.

## Must survive
Inviter leaves or cancels; a player quits, drops for under 60 s, or drops for good; two invites at once; invite while busy; player joins the room mid-game; relay restart; hidden tab; mute; phone screen 844x390.
Whatever happens, nobody is left frozen, unable to walk, or with the camera stuck.

## Red lines
Stars and shared results only, no Syiling, nothing random as a reward. No red or sad sound for losing: everyone gets a positive line. No free text. Fixed phrases only.

## Done when
`server/test.js` covers the new event (good, bad, oversized, non-member ids). A two-browser test plays each game to the end and covers quit, drop and cancel. Solo games and all `web/tools/*.test.mjs` still pass.
