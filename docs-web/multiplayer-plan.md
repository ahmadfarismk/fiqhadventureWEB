# Multiplayer: bugs found, fixed and tested (F-04)

Bugs found 2026-12-12 on commit `f613a35`, the same code as the live site.

**Status: all 30 bugs are fixed, phases 1 to 5 are done, and 21 more bugs found on the way are fixed too** (section G).
Nothing is live yet: the server has to go live first, then the website. Phase 6 (group lesson) is not started. What could not
be tested is at the end. The bug tables below describe the game **before** the fixes, so their line numbers are from `f613a35`.

**What it was like before.** Two children can create a room, join with pictures, see each other walk and chat. Around that,
30 bugs were reproduced. The worst four:

1. Joining a friend's room damages the child's own save: their day, time and prayer streak (bugs 1 to 4).
2. If joining fails, the child is dropped into the village alone, and the pause menu button to try again does nothing (bugs 5, 6).
3. A locked phone or hidden tab leaves ghosts in the list, and friends who joined meanwhile never appear (bug 10).
4. Friends look wrong: jerky walking, wrong outfit or gender, invisible vehicles, several children in one spot (bugs 11 to 16, 19, 29).

## How it was tested

- Two to four real copies of the game (Windows build), two browser copies in separate Chrome profiles, and up to 9 simulated
  friends, all on a local copy of the server. Buttons were pressed with real mouse clicks, so covered buttons count as broken.
- Phone screen size (844 x 390) was simulated. No real phone was used.
- The live server was only checked for wake-up time and delay, plus one short two-player room after the fixes.

## Decisions

Answered by syakir on 2026-12-12:

1. **Time:** the room has its own clock that never pauses. Your own day and time come back when you leave. Coins, points and
   cards earned in the room are kept.
2. **New players:** pick the look first, then go straight into the room. The story opening plays the next time they play alone.
3. **Server:** stay on the free plan, wake it early, wait longer, and show a proper waiting screen with Cuba Lagi.
4. **Features this round:** left to the planner. See the next list.
- "Assalamualaikum" is allowed in Sembang. It is switched on in phase 4.
- Anyone on the team may put server changes live.

Chosen by the planner, change any of them:

5. This round: sweeping together, sharing a saf, friends on the map. The group lesson is a later phase, because it is the
   biggest piece and needs phases 1 to 3 first.
6. In a room, sleeping and the 22:00 "balik rumah" are off, because one child cannot skip the night for everyone. A night lasts
   about 4 real minutes.
7. In a room, the story (all chapters, not only the opening) waits. Its chapters need sleeping to the next morning.
8. Prayers in a room give mata as usual, but are not written to the child's own days and do not change their streak.
   Known limit: a child could open new rooms to repeat a prayer for mata. It never gives Syiling (red line 3).

## Bugs, all reproduced

Size: **S** = a few lines in one file. **M** = several places or client plus server. **L** = new screen or new system.

### A. The child's save and the clock

| # | What the child sees | Cause | Fix | Size |
|---|---|---|---|---|
| 1 | Their Hari 10 save becomes Hari 1 after joining a friend. It stays that way after leaving. | `net.gd:196` sets the shared clock, and `clock.gd:119` saves it as their own every game minute. | Room clock (see Design). | M |
| 2 | They cannot pray Zohor with friends if they prayed Zohor on their own Hari 1, even if they are on Hari 10 now. If they had not, and miss it in the room, their real 7-day streak becomes 0. | Prayer records are stored by day number (`solat.gd:76`, `:234`), so the room's Hari 1 reads and writes their own Hari 1. | Same fix: own records are put aside while in a room. | M |
| 3 | The time jumps backwards every minute (12:38, 13:15, 12:38 ...). One child missed Zohor while the clock showed about 12:50. | The host's clock stops in lessons, prayers, wuduk, shops and talks. Friends' clocks run on, then get pulled back. | Same fix: no host clock at all. | M |
| 4 | They sleep, wake up on Hari 2 at 05:31, and within a minute it is 21:46 on Hari 1 again. | `rumah.gd:237` changes only their own clock. | Decision 6. | S |

Bug 2 was checked in one game by making the same clock change a room makes. Bugs 1, 3 and 4 were seen in a real room.

### B. Getting in and staying in

| # | What the child sees | Cause | Fix | Size |
|---|---|---|---|---|
| 5 | Pause, then "Main Bersama" or "Pemain": nothing happens. Every time. | `hud.gd:294` opens the lobby while the pause menu still counts as open, so `lobby.gd:89` gives up silently. | Wait until the pause menu is really closed. | S |
| 6 | Wrong picture, full room or sleeping server: one short message, then they are alone in the village. | `hud.gd:216` and `:221` start the game before knowing whether joining worked. | Join first, from the title screen. On failure show Cuba Lagi / Main Sendiri. | M |
| 7 | The first child after a quiet spell can fail to join. | The server took 13.7 s to wake (measured once). The game gives up after 12 s (`net.gd:19`). | Call the server as the page opens, wait up to 60 s, show "server sedang bangun". | S |
| 8 | One child's wrong code blocks the whole class, even children with the right code. | Wrong codes are counted per internet address (`server/index.js:137-151`), which a school shares, and a success never clears the count. | Allow 30 wrong codes per 5 minutes per address before blocking (proposed number). | S |
| 9 | Wi-Fi drops for a moment: the room is gone, the code is gone, there is no way back. An open Pemain list still shows friends, and its Senyapkan button throws an error. | Nothing reconnects. `lobby.gd:315` uses a list that no longer exists. | Keep the code and rejoin automatically for 60 s. After that, offer Cuba Lagi. | M |
| 10 | After their phone was locked or the tab was hidden: friends who left are still listed (9 listed, 2 real), and friends who joined meanwhile never appear. Others see them vanish after 10 s. | Browsers freeze a hidden tab. Messages pile up past the 64 KB limit and join/leave news is lost. | On return, ask the server for the full list. Show a resting friend as "(rehat)" instead of removing them. | M |

Bug 10 may explain the 10 December report that two players could not see each other. That is not proven.

### C. How friends look

| # | What the child sees | Cause | Fix | Size |
|---|---|---|---|---|
| 11 | Friends walk in jerks, even on a perfect connection: shown speed swings from about 2 to 7 m/s eight times a second while the real speed is a steady 4.2. | `remotes.gd:109` chases the newest position and slows down as it arrives. Sending is also uneven (117 ms instead of 100, `remotes.gd:89`). | Show friends 150 ms late and move evenly between two known positions. | S |
| 12 | A girl appears as a boy. The uniform is missing its samping and bag, and a white tudung shows dark. New clothes never appear for friends. | The look is sent before "Siapa kamu?" and only once. `net.gd:21-22` and `server/index.js:37-38` use old field names, so most of the outfit is dropped. | Choose the look before joining. Use the real field names on both sides. Send the look again when it changes. | M |
| 13 | After Lambai or Tepuk a child keeps waving forever. | Timer race: `remotes.gd:59` sometimes checks a moment too early and never stops the wave. Friends copy it. | Count emotes instead of comparing clock times. | S |
| 14 | A friend on a bicycle or scooter slides along in a squat. | `kenderaan.gd:105` adds the vehicle on the rider's own screen only. | Send the vehicle with the position and show the same model. | M |
| 15 | Everyone starts inside each other, so a friend's name floats over your own head. The same happens on the 22:00 trip home (4 of 4 on one spot) and after the fall rescue. | One start point (`rumahKatil`), one home spot (`rumah.gd:281`), one rescue point (`player.gd:241`). | Pick the nearest free spot (see Design). | S |
| 16 | All children in class (tested with 2 and 4) merge into one body in the empty aisle, while 12 real desks stay unused. | One seat for all (`kelas.gd:109`, `:149`). | Give each child a free desk. | S |
| 29 | Children taking wuduk stand inside each other, and their names pile up. 4 of 4 merged when they started from the pavilion door, and 3 of 3 near the same tap, while other taps were free. Children who walk to different taps are fine. | The door always sends you to the middle tap (`wuduk.gd:129-131`), and a tap never checks for friends (`wuduk.gd:231`). | Go to the nearest free tap. There are 5 taps for 10 players, so children 6 to 10 stand 0.75 m beside a tap (proposed, check how it looks). | S |

### D. Doing things together

| # | What the child sees | Cause | Fix | Size |
|---|---|---|---|---|
| 17 | A friend swept 29 leaves, and all 40 are still there for you. | The game sends `i`, the server only accepts `id`, and the game then reads the answer in the wrong place (`kerja_sapu.gd:177`, `:260`). | Agree on one name and read it correctly. | S |
| 18 | A friend sweeps with no broom. By reading: books and boxes too. | Avatars have built-in props, switched off for friends (`avatar.gd:37`). | Switch them on for friends. One line. | S |
| 19 | A place in the saf where a friend stands still shows as free. 4 of 4 boys who pressed "Isi mana-mana" together stood in one spot. | Same message mismatch (`solat.gd:55`, `:446`). The numbers also mean different places for boys, girls, masjid and surau. | No message needed: a place is taken when a friend stands on it. Two choosing at the same moment need the tie rule (see Design). | S |
| 30 | The saf is too small for a full room. Free places: masjid 13 boys, 7 girls; surau 7 boys, 3 girls. By reading: when none are left, "Isi mana-mana" just cancels. | Every 4th place is given to a computer jemaah (`solat.gd:407`). | In a room, leave the jemaah out (18, 9, 10 and 4 places) and add places for girls to reach 10. | S |

### E. Phone screen

| # | What the child sees | Fix | Size |
|---|---|---|---|
| 20 | Pressing Lari opens Sembang: the button covers about 93% of it. The room label covers the top half of Lompat. | Move Sembang and Pemain to the top, next to the room label. Shorten the label to 4 small pictures. | M |
| 21 | In Sembang, the first row (Hai!, Jom!, Tunggu saya) is cut off above the screen. | Make it fit: 4 columns on wide screens, scroll when needed. | S |
| 22 | In Masuk Bilik, 4 of the 8 pictures and the Padam button are hidden below the edge. In Pilih Nama, the animals are hidden. | One row of 8 pictures. Names and animals side by side. | S |

### F. Smaller things

| # | What the child sees | Fix | Size |
|---|---|---|---|
| 23 | A second chat within 2 s shows on their own screen, but friends never get it. | Grey out Sembang for 2 s. | S |
| 24 | "Sedang masuk bilik..." stays up after joining and stacks with other messages. The compass label covers it. | Replaced by the waiting screen of bug 6. | S |
| 25 | Nobody is told when a friend leaves. | "%s keluar bilik.", like the join message. | S |
| 26 | A boy can get a girl's name at random, and two friends can have names starting the same. Names are hard to read from about 10 m. | Pick a name that fits the chosen look, add a number to exact doubles, keep names the same size at any distance. | S |
| 27 | The moon picture shows a cream circle on white. A code can repeat a picture (bintang-layang-perahu-layang), which is confusing to say out loud. | Draw a real crescent. Use 4 different pictures: 1,680 codes instead of 4,096. | S |
| 28 | A new host sees "Bilik Anda" stacked on top of "Siapa kamu?". | Solved by choosing the look first (bug 12). | - |

### G. Found while fixing and testing, also fixed

| # | What the child saw | Fix |
|---|---|---|
| 31 | The second finger could not press any button while the first held the joystick. Also when playing alone. | A short tap of any other finger now counts as a press. |
| 32 | The Pemain list crashed about 9 times out of 10 when closed, and stayed on screen. | Compare the answer safely. |
| 33 | A friend who had turned around a few times disappeared. | The server now accepts any angle. |
| 34 | A vehicle pointed the wrong way under its rider. | It turns with the rider. |
| 35 | A child could ride a bicycle into class or the surau and sit down still on it. | The vehicle is put away first. |
| 36 | When the server restarted, every room was gone. | The first child back reopens the same room, with the same pictures and time (first 5 minutes after a restart). |
| 37 | After a server restart the room time jumped backwards. | The clock takes the new start time. |
| 38 | After a server restart two children could get the same player id. | Ids never repeat. |
| 39 | Every tiny network drop told friends "keluar bilik" and then "masuk bilik". | The place is kept for 20 s. |
| 40 | Friends jerked on slow networks (shown speed 0 to 18 m/s). | The server no longer throws away bunched moves, and the delay adapts to each friend. |
| 41 | With 50 full rooms, 9 to 12% of moves were lost. | Messages are sent in bundles: about 3 times less work for the server. |
| 42 | After losing the room during a lesson, the story opened on top of the lesson. | First "Masuk semula ke bilik yang sama?", then the story. |
| 43 | "Padam" (new game) inside a room left the new game stuck on the room's time. | It leaves the room first. |
| 44 | Children leaving class together, or rescued after a fall, stood inside each other. | They use the free-place helper too. |
| 45 | One of the girls' places in the surau was inside a wall. | Moved. |
| 46 | Several join messages piled up. | One message: "X dan 3 kawan lagi masuk bilik." |
| 47 | The compass label covered the messages at the top. Also when playing alone. | It hides while a message is shown. |
| 48 | The waiting text was cut off on small phones. | More height. |
| 49 | The chapter title card closed whatever panel was on top. | It closes only itself. |
| 50 | Starting to sweep alone and then joining a room mixed up the two sets of leaves. | A job started alone stays your own. |
| 51 | The wrong-code limit could be dodged by claiming another address. | The server uses the address Render reports. |

### Found by reading only, at the start

All fixed, except the group lesson, the neighbours at the taps and "Ajar kawan", which nobody has planned yet.

- "Menu Utama" reloads the page, so it leaves the room with no warning.
- The chapter title card closes whatever panel is on top after 2.4 s, which could be the room code (`cerita.gd:_card`).
- The Pemain list does not update while open, and the host is not marked for other players.
- Once bug 5 is fixed, pressing twice could open two rooms. `_connect` needs its own "busy" check.
- Group lesson, neighbours at the wuduk taps and "Ajar kawan" are in the spec (section 6) but no screen uses them.
- The server believes the address a visitor claims (`server/index.js:182`), so the limit in bug 8 can be dodged. Low risk: there is no
  free text, and a guessed room only lets someone walk and use the fixed phrases.

### What already works

Creating and joining by pictures, jumping, chat bubbles, the "room is full" message for an 11th player, handing the room to
another player when the host leaves, every wuduk and work animation, and speed (60 fps with 10 players on this PC).

## Design

**Room clock (bugs 1 to 4).**
- The creator sends their hour and day once. The server remembers them and when the room opened, and tells each joiner
  "started at 10:00, 7 minutes ago". Each game works out the same time from that, so no player's pause, sleep or hidden tab
  can change it. A full game day is 28 real minutes, so it is one short formula.
- On joining, the game puts `clock`, `solat`, `sunat` and `streak` aside inside the save and starts clean copies for the room.
  On leaving it puts them back. If the page closes mid-room, the next start puts them back. Features that use these fields should then need no changes of their own.
- Lessons and wuduk still report "busy", so the existing extra prayer time after a lesson (`solat.gd:_on_tamat`) should keep working.

**Free spot helper (bugs 15, 16, 19, 29).** One small function, "nearest place with no friend on it", using positions the game
already has. Starting points, the home spot, taps, desks and saf places all use it. It works for late joiners and after a lost
connection, with no new messages.
- **Tie rule:** two children can choose in the same instant, before either sees the other arrive. Shortly after arriving, the
  game checks again. If a friend is on the same place, the one with the higher player id moves to the next free place.
- **Not changed:** children can still walk through each other. Solid friends could block a door or trap someone.
- **Checked, no fixed spot:** the library quiz leaves children where they stand (tested). By reading: shops, jobs, sleeping and
  talking do too.

**Message safety.** Bugs 17 and 19 stayed hidden because the game ignores the server saying "invalid message"
(`net.gd:171-177`). It will log an error instead, and `godot/tests/fulltest_mp.gd` will check that each message type arrives.

**Layout reference.** Chat and player list at the top, movement buttons alone at the bottom right, as in Roblox on phones,
where this game started. Colours, buttons and fonts stay the game's own.

## Phases

Each phase is its own pull request and can go live by itself. The server goes live before the website each time, and must keep
working with the older website until that is updated.

**Phase 1. Stop the damage.** Bugs 1 to 5, and message safety.
- Done when: a Hari 10 save with a 7-day streak joins a Hari 1 room, prays with the others, misses one prayer, and leaves with
  Hari 10, the same time and streak 7. Also after closing the tab mid-room.
- Done when: two clocks stay within 1 game minute for 10 real minutes while one child does a lesson.
- Done when: the pause menu buttons work 10 times out of 10.

**Phase 2. Get in and stay in.** Bugs 6 to 10, 24 and 28, plus choosing the look first (part of 12).
- Done when: joining works with a server that takes 30 s to wake, and a wrong code never starts the game alone.
- Done when: a 20 s Wi-Fi cut ends back in the same room without pressing anything.
- Done when: after 2 minutes hidden, the list matches the real players within 2 s.
- Done when: 30 children on one address can join with 10 wrong codes among them.

**Phase 3. Friends look right.** Bugs 11 to 16, 18, 19, 25 to 27, 29 and 30.
- Done when: 10 children start, take wuduk, choose a saf and sit in class at the same moment, and no two share a spot.
  Nobody is shown praying (red line 1).
- Done when: a walking friend's shown speed stays within 10% of the real speed.
- Done when: for both genders, friends see the same outfit you see, also after changing clothes.
- Done when: 20 waves in a row all stop.

**Phase 4. Phone.** Bugs 20 to 23, and switch on "Assalamualaikum" in Sembang.
- Done when: at 844 x 390, no two buttons overlap and every picture and phrase is visible or scrolls. Then on a real phone.

**Phase 5. Together.** Bug 17, plus friends as dots on the minimap and big map.
- Done when: two children clear one set of 40 leaves and both are paid by the existing group rule (at least 5 leaves of your own).

**Phase 6. Group lesson (later).** The host moves the slides, everyone answers at their own desk, and the others see only
"3/5 sudah jawab", never who was wrong (spec section 6). Needs its own short plan first.

## Test results after the fixes

| Check | Result |
|---|---|
| Hari 10, streak 7 joins a Hari 1 room, misses a prayer, leaves, also with the game killed mid-room | Own day, time, streak, wuduk and records all come back |
| Two clocks for 10 minutes, one child in a lesson | Less than 1 game second apart |
| Pause menu "Pemain" | 10 of 10 |
| Server asleep for 30 s, or dead | Waits and joins. If dead: Cuba Lagi after 60 s |
| Network gone for 20 s | Back in the same room by itself, about 7 s after the network returns |
| Server restarted with 10 players inside | All 10 back, same names, places and time |
| Browser tab hidden for 2 minutes | Friend shown "(rehat)", right list and time on return |
| 27 joins from one address with 10 wrong codes | All 27 joined, slowest 1.1 s |
| An 11th player | "Bilik sudah penuh (10 orang)." |
| 10 players in the same instant: start, wuduk, saf (boys and girls, masjid and surau), class, leaving class, fall rescue | Nobody shares a place. Closest two: 0.9 m |
| A walking friend's speed (real 4.2 m/s), with up to 400 ms extra delay | Steady at about 4.2 |
| All 12 clothing items, on a boy and on a girl | The friend sees exactly the same outfit |
| 20 waves and claps in a row | All stop |
| Sweeping together | 40 shared leaves, both paid |
| Two rooms at once | Nothing leaks from one to the other |
| Browser at 844 x 390 with touch: look, room, join, two fingers | Works |
| Old website with new server, new website with old server | Both work. With the old server there is no shared time |
| Repo tests | Server tests, self-test and `fulltest_mp` pass. The solo tour passes. `fulltest_story` logs the same missed steps as the old version |

**Speed.** In a browser slowed down 4 times: 41 frames a second alone, 27 with nine friends all in view. Each character is about
44 separate pieces. If a real phone feels slow, joining those pieces in `avatar.gd` is the next step.

**Server.** 1 to 50 full rooms on this PC: every message arrived, typically after 47 ms. Render's free plan has a tenth of a
processor, so expect a few full rooms at once, not dozens. That is an estimate, not a measurement.

## Not tested, because it needs people or a live update

- A real phone in the hand.
- Two homes on different networks. `TASKS.md` D-01 asks for this too. Slow and broken networks were only simulated.
- The new server on Render itself.

## Still to decide

1. Wording of the new Malay messages. All of them are drafts, for example "Server sedang bangun. Ini boleh ambil masa seminit.",
   "(rehat)", "keluar bilik", "Terputus daripada bilik" and "Masuk semula ke bilik yang sama?".
