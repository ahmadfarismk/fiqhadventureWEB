# G-002 — Godot edition: story, wuduk sim, solat, kelas, kerja, multiplayer, characters

Design only. Religious wording is never written here: every rule, niat, step, quiz item is read from `godot/data/*.json` at runtime (key given per item). Story/dialogue lines are *around* content. `[KANDUNGAN: ...]` = missing book content, listed in section 9.

Reference facts I read: wuduk data = **6 STEPS only** (NIAT, MUKA, TANGAN[kanan,kiri], KEPALA, KAKI[kanan,kiri], TERTIB), 3 reps each; solat data = niat per waktu + TIMING + WUDUK_BATAL (no rukun-by-rukun script; the 13 rukun live in lesson `d2_kelas_solat_fardhu.rukun`); kelas = 17 lessons with segment kinds read/quiz/gate/sort/order; jobs = sapu/pustaka(8 units)/baju(3 units), pay = `floor(pay * done/total * levelMult + 0.5)`, `minSeconds` anti-cheat.

---
## 1. STORY — "Dunia UPKK: Tujuh Hari Menuju Hari Ilmu"

**Goal (child-facing):** "Abah balik hujung minggu. Sebelum itu, kumpul Kad Ilmu dan sertai Hari Ilmu di Balai Raya." Gentle, no failure state: Hari Ilmu always happens; the number of Kad Ilmu only changes the cheer, never blocks.

**Premise.** The child (name/look picked at start) and Mak move to Kampung Sah. Abah works away and comes home Sunday. Ustaz Hakim announces *Hari Ilmu* (kampung open day: kuiz kampung + each child shows their Kad Ilmu). Two friends: **Aisyah** (neat, studious, secretly nervous about speaking in front of people; arc = learns mistakes are okay) and **Hafiz** (cheerful, rushes, mixes up steps/order, jokes; arc = slows down, first time standing in saf with friends). Each chapter = one in-game day with one learning topic, one new place, one friend moment, one unlock.

**Structure.** Prologue cutscene + 7 chapters (Isnin–Ahad) + epilogue (free play). Each chapter ≈ 8–10 real minutes (classroom: a chapter ends when its objectives are done and the child taps *Tidur* at home; `Clock.set_hour` skips to next morning). Solat is the daily rhythm and is *offered* every waktu; **no chapter objective requires a rakaat to be "won"** and a missed waktu never blocks anything (neutral, existing `missed()` behaviour).

Mapping to Roblox 27 beats: Ch1 ≈ beats 1–8 + 14 (d1_wake, wuduk, card, subuh, hadas besar, baligh, recap); Ch2 ≈ beats 15–22 solat fardhu; Ch3 ≈ 10+12 (aurat); Ch4 ≈ 17 sebab batal + puasa (21); Ch6 ≈ 25 (musafir); Ch7 ≈ 27 (tamat). riadah (9/23) is dropped (no data) — optional later.

### 1.1 Chapters
| Bab | Hari | Title | Objectives (in order, each tracked by `cerita_*` event) | Lessons (data key) | New place / unlock | Mata (fixed, learning only) |
|---|---|---|---|---|---|---|
| P | Malam | Prolog "Tiba di Kampung" | cutscene (skippable) → walk to Mak's rumah door | — | Controls tutorial (Mak guide lines) | 0 |
| 1 | Isnin | Pagi Pertama | wake -> ambil wuduk (first full simulation) -> meet Aisyah+Hafiz -> kelas | `silibus_hadas`, `d1_kelas_hadas_besar` | Wuduk sim, Kad Ilmu, Telefon (Harian) | 20 |
| 2 | Selasa | Kawan & Kerja | Pak Long Karim -> Tukang Sapu shift -> kelas | `d1_kelas_baligh`, `d2_kelas_solat_fardhu` | Papan Kerja, Syiling, Solat (masjid) hint | 20 |
| 3 | Rabu | Pakaian Kemas | Kedai Baju (pustaka/baju shift or buy) -> wardrobe check -> ceramah | `d1_ceramah_aurat` | Kedai Baju, wardrobe (WARDROBE data) | 20 |
| 4 | Khamis | Perpustakaan | help Kak Sofia (Pustakawan shift) -> try kuiz -> kelas puasa | `d2_kelas_puasa`, `silibus_kamus` | Perpustakaan, Kamus, Kuiz | 25 |
| 5 | Jumaat | Jumaat & Jemaah | lelaki: Jumaat at masjid (niat `jumaat`); perempuan: ceramah with Ustazah Aminah; both: berjemaah class | `silibus_jumaat`, `silibus_berjemaah` | Jemaah saf (NPC friends join), multiplayer jemaah | 25 |
| 6 | Sabtu | Cerita di Jeti | listen to Pak Hamid then Encik Faiz -> ceramah musafir -> ulang kaji with Aisyah | `silibus_jama`, `silibus_qasar`, `d2_ceramah_musafir` | Jeti, Kenderaan | 25 |
| 7 | Ahad | Hari Ilmu | Abah arrives -> dress (wardrobe) -> Kuiz Kampung at Balai Raya (3 rounds from `ibadah_kuiz` BANK, any bab) -> certificate | `ibadah_kuiz` | "Sijil Hari Ilmu" (cosmetic, kad-style), free play | 30 |
| E | after | Epilog | free play; optional "Kelas Malam Sunat" (`silibus_sunat_1..5`) | sunat lessons | everything open | per lesson |

Mata values are my fixed placeholders (red lines 2,3): paid once per chapter, never for worship. [CONFIRM numbers].

### 1.2 Cutscene — Prolog (≈45 s, skippable "Langkau")
Beats: (1) black, village night sounds, UI.fade in; (2) wide dusk shot of Kampung Sah, lamps on, `Clock` frozen at 18:50; (3) camera follows van-less walk: Mak + child walk to rumah (`walk` anims); (4) `waktu_azan` Maghrib plays via `AudioBus.sfx('azan_chime')` only, silhouettes walk toward masjid (walk anim, stop at the door, no praying); (5) Mak line p01–p03 on `talk` while child `idle`; (6) Aisyah+Hafiz wave from the road (`wave`), lines p04–p05; (7) fade to bedroom, `cerita_prolog_selesai`. Face-camera uses `Player.camera_focus`.

### 1.3 Chapter mini-scripts (what happens, camera, friend moment)
- **Ch1**: bedroom wake (glow trail of water drops from bedroom to paip = objective marker). Hafiz at the next paip mixes steps up (comic: he taps cards wrongly, nothing bad). Aisyah leads child to kelas. End: Ustaz announces Hari Ilmu (c1_10).
- **Ch2**: Pak Long Karim at Papan Kerja; sapu minigame; friend moment: Hafiz sweeps badly then asks child to show him; pay shown on a coin pop (no randomness).
- **Ch3**: Aisyah drags child to Kedai Baju; Abang Faiz asks for customer fitting; child wardrobe puzzle uses `WARDROBE` data (judge via GARMENTS covers/fails, MESSAGES verbatim).
- **Ch4**: library in a mess; Aisyah/Kak Sofia need books sorted; Hafiz fails a quiz round and Aisyah says "tak apa" (models neutral failure).
- **Ch5**: Jumaat. Hafiz stands in saf with the child (jemaah sim, section 3). Aisyah (if child is perempuan) takes them to Ustazah Aminah's class instead; both are respectful, equal quality.
- **Ch6**: jeti stories, boat sets sail at dusk (camera glide, pure atmosphere), Aisyah suggests revision together.
- **Ch7**: Abah arrives (hug = `wave`/`clap`), Balai Raya fully dressed with lanterns, kuiz on a stage; all earned Kad Ilmu shown on a bunting line; Ustaz cheers. Fireworks-free (lantern lights only).

### 1.4 Voice line table (ids go into `godot/data/voice_cerita.json` as `[{id, who, text}]`; pass `voice:` to `UI.dialog`)
Existing lines are reused by id: `bilal_wuduk_intro`, `bilal_wuduk_sah`, `bilal_noWuduk`, `bilal_talk_open`, `imam_greet`, `imam_waktu`, `solat_selesai`, `hakim_hello`, `hakim_bye`, `aminah_hello`, `sofia_hello`, `sofia_bye`, `karim.*`, `guide.*`, `mak.*`. Lesson intro lines come from the lesson `ustazLine` (`kelas_<id>` voice ids already exist).

| id | who | text |
|---|---|---|
| ct_p01 | Mak | Kita dah sampai, sayang. Inilah kampung baharu kita. |
| ct_p02 | Mak | Dengar tu, azan Maghrib. Kampung ini sedang memanggil kita. |
| ct_p03 | Mak | Abah balik hujung minggu. Kita buat Abah bangga, ya? |
| ct_p04 | Aisyah | Hai! Saya Aisyah. Kamu budak baharu, kan? |
| ct_p05 | Hafiz | Saya Hafiz! Esok saya tunjuk satu kampung. |
| ct_1_01 | Mak | Bangun, sayang. Hari baharu dah bermula. Jom ke tempat wuduk. |
| ct_1_02 | Hafiz | Eh, awalnya kamu! Saya selalu terbalik-balik bila nak berwuduk. |
| ct_1_03 | Hafiz | Kamu tak silap langsung! Nanti ajar saya, boleh? |
| ct_1_04 | Aisyah | Jom ke Sekolah KAFA. Saya duduk sebelah kamu. |
| ct_1_05 | Aisyah | Kad Ilmu kita makin banyak. Seronok, kan? |
| ct_1_06 | Ustaz Hakim | Ahad ini ada Hari Ilmu di Balai Raya. Semua budak kampung boleh sertai. |
| ct_1_07 | Mak | Hari pertama dah habis. Tidurlah, esok kita sambung. |
| ct_2_01 | Hafiz | Nak Syiling? Jom jumpa Pak Long Karim. |
| ct_2_02 | Aisyah | Bersihnya halaman masjid! Kita memang pasukan hebat. |
| ct_2_03 | Hafiz | Tangan saya penat. Tapi seronok, kan? |
| ct_2_04 | Ustazah Aminah | Hari ini kita belajar tentang baligh. Jangan segan bertanya, ya. |
| ct_2_05 | Hafiz | Saya risau lupa jawapan masa Hari Ilmu nanti. |
| ct_2_06 | Aisyah | Kita ulang kaji sama-sama. Tak payah risau. |
| ct_3_01 | Aisyah | Untuk Hari Ilmu, kita pakai kemas. Jom ke Kedai Baju. |
| ct_3_02 | Abang Faiz | Selamat datang! Pilih pakaian yang sesuai, ya. |
| ct_3_03 | Abang Faiz | Nampak segak! Sesuai untuk Hari Ilmu. |
| ct_3_04 | Ustaz Hakim | Hari ini kita dengar ceramah tentang aurat. Kita belajar dengan hormat. |
| ct_4_01 | Aisyah | Buku-buku ni bersepah! Jom tolong Kak Sofia. |
| ct_4_02 | Kak Sofia | Terima kasih! Perpustakaan nampak cantik semula. |
| ct_4_03 | Hafiz | Saya nak cuba kuiz dulu. Jangan ketawa kalau saya salah! |
| ct_4_04 | Aisyah | Tak apa salah. Kita cuba lagi. |
| ct_5_01 | Mak | Hari ini Jumaat. Pakai pakaian yang kemas, ya. |
| ct_5_02 | Hafiz | Hari ini saya ke masjid dengan kawan. Jangan tinggalkan saya! |
| ct_5_03 | Aisyah | Jom ke kelas Ustazah Aminah sementara Hafiz ke masjid. |
| ct_5_04 | Hafiz | Tadi saya berdiri dalam saf. Hati saya tenang. |
| ct_6_01 | Mak | Pak Hamid nak bercerita tentang perjalanan jauh. Pergilah dengar. |
| ct_6_02 | Pak Hamid | Marilah, adik-adik. Pak Hamid cerita pengalaman di jeti ini. |
| ct_6_03 | Encik Faiz | Ada satu lagi cerita untuk kamu. Dengar elok-elok. |
| ct_6_04 | Hafiz | Bila besar nanti, saya nak naik feri ke pulau! |
| ct_6_05 | Aisyah | Esok Hari Ilmu. Jom ulang kaji sama-sama. |
| ct_7_01 | Mak | Abah dah sampai! Jom ke Balai Raya. |
| ct_7_02 | Abah | Anak Abah dah besar. Abah tak sabar nak tengok kamu. |
| ct_7_03 | Ustaz Hakim | Selamat datang ke Hari Ilmu! Setiap Kad Ilmu ada ceritanya. |
| ct_7_04 | Aisyah | Giliran kita! Ingat, tak apa kalau tersalah. |
| ct_7_05 | Ustaz Hakim | Tahniah semua! Kamu belajar dengan rajin. |
| ct_7_06 | Abah | Abah bangga dengan kamu. |
| ct_7_07 | Mak | Hari Ilmu tamat, tapi belajar tak pernah tamat. Jom teruskan di kampung. |
| ct_w01 | Pak Bilal | Pili dah terbuka. Perlahan-lahan, ikut langkah satu demi satu. |
| ct_w02 | Pak Bilal | Tak apa, cuba lagi. Lihat kad yang bersinar. |
| ct_w03 | Hafiz | Eh, betulkah saya buat macam ni? Tolong tengokkan! |
| ct_s01 | Pak Bilal | Pilih tempat kamu dalam saf. Jemaah menunggu. |
| ct_s02 | Imam Haji Rahman | Terima kasih kerana hadir ke masjid, adik. |
| ct_k01 | Ustaz Hakim | Siapa boleh jawab? Angkat tangan! |
| ct_k02 | Ustaz Hakim | Cuba lagi. Kita fikir bersama-sama. |
| ct_k03 | Ustazah Aminah | Betul! Pandainya kamu. |
| ct_j01 | Pak Long Karim | Gaji kamu dikira ikut kerja yang siap. Rajin, rajin ya. |

Notes: lines p03 is the only "motivation" line referencing Abah; no line states a ruling. ct_1_03 and ct_s01 refer to steps/saf generically.

### 1.5 State / events
New namespaced key `cerita = {bab, step, done:{<objective_id>:true}, selesai:{<bab>:true}}` saved via `State`. Events: `cerita_bab_mula`, `cerita_objektif`, `cerita_bab_selesai`, `cerita_tamat`. Objective chip via `UI.objective()`. Lessons/wuduk/solat/kerja report completion through existing events `kelas_selesai`, `wuduk_sah`, `solat_selesai`, `kerja_selesai`.

**Acceptance (story):** [ ] new game plays prolog then Ch1 without text prompts about controls beyond Mak lines; [ ] Langkau works at any moment; [ ] each chapter's objectives complete from real play, chapter ends only after Tidur; [ ] rejoin mid-chapter resumes at the saved objective; [ ] missing a solat or failing a quiz never blocks a chapter; [ ] every spoken line has a voice id in the table; [ ] Ch7 runs with any number of Kad Ilmu (0..124).

---
## 2. WUDUK SIMULATION — "Tempat Wuduk"

**Goal:** the child *performs* the six rukun in tertib at the paip, seeing and hearing water, and learns the order by doing it.

**Content source:** `Data.get("ibadah_wuduk")`: `STEPS[*].key/label/subtitle/actions[{prompt,caption,reps}]`, `NIAT{arab,rumi,makna}`, `REPEAT_SPEED`. Labels/subtitles verbatim. Sunat steps (kumur, hidung, telinga, doa) **not in data → not built** (anims `wuduk_kumur`, `wuduk_hidung`, `wuduk_telinga`, `wuduk_tangan_pergelangan`, `wuduk_doa` stay unused until book content arrives).

**Scene.** The child avatar walks to a paip (Map.POINTS.wudukPaip) and is snapped to a mark facing the tap (`freeze`, `face_towards`). Basin + tap with a handle; low stone step. `Clock.pause('wuduk')`.

**Screen layout.** Top: 6-dot tertib track (`STEPS`). Bottom: gesture hint chip (caption), 3 water-drop pips. Right: "tertib strip" of all six step cards, shuffled, each showing its label+subtitle. The player picks the next card; correct → performs it; wrong → card shakes grey-blue `#7A879B`, soft `salah`, hint = the next step's subtitle; after 2 wrong, the correct card glows gold. Nothing washes on a wrong pick (the body never does a wrong thing).

**Per-step table**
| Step key | Camera (Player.camera_focus) | Avatar anim | Kid input | Reps/counter | Water + sound |
|---|---|---|---|---|---|
| NIAT | medium close, chest-up, slight low angle, 1.8 m | `wuduk_niat` | niat card shows `UI.arab("wuduk")` + rumi + makna; child **presses and holds** the *Saya berniat* ring for 2.5 s | 1 | none; soft chime `klik` |
| MUKA | close face shot 1.1 m, pitch 5 | `wuduk_muka` per rep | **swipe up** from the water cupped-hands icon to the face (up-stroke), 3 times | 3 pips (`reps`) | tap stream on, CPU particles at hands, splash on face; sfx `air` loop; face gets droplet overlay |
| TANGAN (kanan) | side shot on forearm 1.5 m | `wuduk_tangan_kanan` | **rub gesture**: drag finger from the fingertips to the glowing siku marker on the arm; ring fills along the arm | 3 | water runs over arm; wet sheen on skin of that arm |
| TANGAN (kiri) | mirror side shot | `wuduk_tangan_kiri` | same, left arm | 3 | same |
| KEPALA | 3/4 high shot 1.6 m | `wuduk_kepala` | **stroke** from the hairline back over the head (sebahagian kepala: one stroke = one rep) | 3 | small drip, hand moistened (just a sparkle) |
| KAKI (kanan) | low shot at foot 1.2 m, avatar steps one foot onto the basin edge (anim) | `wuduk_kaki_kanan` | drag from toes up to the buku-lali marker (ring) | 3 | water over foot, ripples in basin |
| KAKI (kiri) | same mirrored | `wuduk_kaki_kiri` | same | 3 | same |
| TERTIB | back to medium shot, all six dots light | `idle` then a 1 s bow-free "selesai" sparkle | tap *Selesai* (data prompt) | 1 | `kad` sfx; Pak Bilal short line |

Rep counter: after each successful gesture one drop pip fills, `AudioBus.sfx('air')`; rep animation speed = base for first-ever run, `REPEAT_SPEED`× faster after (as in web). A gesture released early only keeps its partial ring and shows "Teruskan" — no sound, no penalty. Idle for 12 s: Pak Bilal bubble (ct_w01) pops, the active card/marker pulses.

**Tertib handling (neutral).** Wrong pick = grey-blue shake + subtitle hint; never resets progress; no counter of mistakes shown. Replays have 3 levels: (1) *Berpandu* cards labelled with numbers, (2) *Ingat sendiri* no numbers, (3) *Ajar Hafiz* a NPC (or a friend in multiplayer) at the next paip makes the pick for the child to confirm/correct — peer teaching. Levels only change difficulty, never rewards.

**Completion & link to masjid.** `State.set_v("wuduk", true)`, `Bus.emit_event("wuduk_sah")`, wuduk chip in HUD, kad `hadas_kecil_01` given (existing). A trail of wet footprints decals (fading in 30 s) leads from paip to the masjid door, and Pak Bilal at the door shows a small "Wuduk: Ada" check when the child passes. Wuduk is consumed after solat and cleared at a new day (`WUDUK_BATAL` copy verbatim from `ibadah_solat`). If the child tries to enter solat without wuduk: neutral Pak Bilal line `bilal_noWuduk`, marker returns to paip.

Cinematic rules: no prayer pose anywhere; `wuduk_*` set only. Respect modesty: avatar keeps clothes on (sleeves rolled-up variant for tangan, trouser hem folded for kaki) — avatar agent must supply `lengan_gulung` and `kaki_gulung` toggles.

**Acceptance (wuduk):** [ ] six step labels/subtitles equal `STEPS` exactly; [ ] every washing step uses its `wuduk_*` anim and plays water particles + `air`; [ ] reps equal `reps`; [ ] tertib wrong pick is grey-blue, never red, no loss; [ ] release-early does not fail; [ ] TextBox/LineEdit absent; [ ] touch works for hold/swipe/rub (min target 56 px); [ ] sets `wuduk=true`, emits `wuduk_sah`; [ ] closing mid-way (X) leaves wuduk false and unfreezes; [ ] runs at 30 fps on web with ≤ 120 particles; [ ] `wuduk_doa`, `wuduk_kumur`... are NOT referenced.

---
## 3. SOLAT — respectful, non-depicting

**Goal:** the child follows the solat journey (azan, wuduk check, niat, rakaat) through UI and atmosphere, never as a posed body.

**Data:** `ibadah_solat` `NIAT[waktu].arab/rumi/makna`, `LABEL`, `TIMING`, `COPY`, `WUDUK_BATAL`; rakaat count = niat makna + Clock WAKTU; jumaat variant for lelaki on Jumaat zohor (existing rule). Rukun list for the optional "Ingat Rukun" card strip = `ibadah_kelas` lesson `d2_kelas_solat_fardhu.rukun` (verbatim).

**Flow**
1. **Azan.** `waktu_azan`: sky tint by `KampungLighting`, minaret glow, `azan_chime` only (no recited azan audio, [KANDUNGAN]). Toast/objective "Azan <waktu>!" and marker to paip (if no wuduk) or masjid door. NPCs walk toward the masjid.
2. **Wuduk check.** At the door Pak Bilal checks `State wuduk`; false → neutral `WUDUK_BATAL[...]` panel, marker back to paip (existing retry loop).
3. **Choose saf.** Interior view; floor shows translucent saf lines with free slots; child taps a slot (tap/click) and the avatar walks there and `idle`s facing the qiblat (mihrab). Perempuan: slots in the muslimat area [layout CONFIRM]. NPCs and (multiplayer) friends occupy other slots; if the child has no preference "Isi mana-mana" auto-picks nearest.
4. **Niat.** Panel with `UI.arab(NIAT[w].arab)`, rumi, makna; *Saya sudah berniat* unlocks after `NIAT_HOLD` 3.4 s.
5. **Ingat Rukun (optional, first 3 times)**: a swipeable card strip of the 13 rukun from the lesson (text only, no animation of poses); skippable; completing it shows a calm star (no reward).
6. **Jemaah moment.** Camera moves behind the saf toward the mihrab (Imam standing, idle), room dims (`TIMING.FADE_IN`), *only idle animations*; lower third of the frame covered by a quiet veil card with the waktu name and a ring of rakaat dots (count = rakaat). Dots light one by one every 1.5 s with a soft pulse. No body animation, no rukun synchronised to a pose.
7. **Soal Rakaat.** After the veil: a one-tap check "Berapa rakaat <waktu>?" (3 chips, correct from makna). Wrong = neutral dim, reveal answer on the next tap.
8. **Selesai.** Done card (`COPY.done`): `+10 mata` (+10 Jumaat bonus, existing) and *rentetan* +1; no Syiling. `wuduk` cleared with `selesai solat` copy. Imam `ct_s02`, Pak Bilal `solat_selesai`. Camera released, `Clock.resume`.
9. **Later waktu / lewat.** Behaviour as web build: late prayer gives no mata, no scolding (toast in batal colour with the book's sentence on the missed waktu is existing verbatim text).

**Red line 1 check:** the avatar and every NPC only `idle`/`walk`/`sit` during solat; the camera deliberately never frames a body from the front; no `ruku`/`sujud` assets exist.

**Acceptance (solat):** [ ] no solat-related animation names beyond brief list; [ ] solat without wuduk is refused neutrally and recoverable; [ ] saf selection works by tap; [ ] niat uses the verified Arabic image; [ ] rakaat dots == rakaat of that waktu (2/4/4/3/4, jumaat 2); [ ] only mata + rentetan awarded; [ ] interruption (leave panel, disconnect) leaves no frozen player / no paused clock; [ ] 5 waktu + jumaat variant each reachable.

---
## 4. KELAS — a lesson, not a text dump

**Goal:** each lesson feels like sitting in a class: Ustaz speaks one point at a time, shows a picture, asks, the class reacts.

**Data:** `ibadah_kelas.LESSONS[*]` (`segments[kind: read|quiz|gate|sort|order]`, `shows` keys, `awards` kad ids), `HEADING`, `ibadah_gambar` (COVER/PEL pictures), `ibadah_kad`, `kelas_<id>` voice ids.

**Scene.** A classroom with a 3D blackboard (a `SubViewport` texture shows the slide), desks, Ustaz Hakim (Ustazah Aminah on topic days, jeti speakers for `jeti`, Kak Sofia for `pustaka` venue). Child sits (`sit` anim) at an empty desk; Aisyah/Hafiz desk-mates (NPCs or friends). Camera: desk-eye view of the board with a gentle push-in per new slide.

**Slide pacing rules (anti text-dump):** one point per slide; max 12 words visible (the data point is shown full if longer, but in 2 lines at 22 size); picture fills left half; Ustaz `talk` while voiced, `point` when a listed item is emphasised; after **every 3 points a check** (taken from the lesson's own quiz/sort/order) rather than at the end; tap *Seterusnya* / swipe; *Kembali* allowed. Slide `sensitive` items (data flag) get no picture and a calm text-only slide as in the web build.

**Interactive checks (data-driven)**
| Kind | New interaction | Feedback |
|---|---|---|
| quiz | options appear as cards on the desk ("angkat tangan"); tap one | correct: green tick `betul`, Hafiz `clap`; wrong: card dims grey-blue, Ustaz ct_k02, retry |
| gate (Sijil Mukallaf) | question card + big stamp; tap-and-hold to stamp | certificate kad appears |
| sort | drag item card to a bin drawn on the blackboard (touch drag) | snap + chime / spring back |
| order | drag cards into numbered slots on the board | slot-by-slot green when right; wrong card returns |
| read dalil | `UI.arab(dalil.arab)` image + terjemahan + rujukan | none |

**Kad Ilmu unlocks.** `awards` ids fly from board to HUD kad icon (`kad` sfx); end screen shows earned/ already-had; once-per-lesson mata `MATA_PELAJARAN` 5 (carried from web). "Ulang kaji" replays allowed, no mata.

**Perpustakaan Kuiz (Kak Sofia).** Port of web kuiz: round = 5 MCQ + 2 Eja (letter tiles, no keyboard) + 1 Padan (match), mata +1 per first-try right, +5 full round, once per bab per real day (`MATA_BETUL`, `MATA_PENUH`, `ROUND`). Presented as a quiz-show stage with stars (3 levels), friends cheering anims.

**Kelas bersama (multiplayer).** Section 6.

**Acceptance (kelas):** [ ] every segment kind renders & completes; [ ] no slide shows text the data does not contain (except nav buttons); [ ] check appears at least every 3 slides; [ ] wrong answers neutral (grey-blue, `salah`, nothing lost); [ ] sensitive items have no picture; [ ] awards unlock exactly the `awards` ids; [ ] closing mid-lesson restores movement/clock; [ ] drag works with touch and mouse.

---
## 5. KERJA — real minigames, fixed pay

Common: Pak Long Karim at Papan Kerja gives the job (karim lines); shift starts at the job site; HUD bar `done/total`; pay at the end = `floor(pay * (done/total) * levelMult + 0.5)` (**deterministic, no random bonus**, red line 2); shift refused if `< minSeconds` (anti-cheat); money only here (red line 3); level by shifts per `levels[]`. Random *placement* of leaves/books is cosmetic only.

| Job | Minigame | Controls | Done/total | Level feel |
|---|---|---|---|---|
| Sapu (`SAPU`: 40 leaves, radius 1.9, cooldown 0.35) | Leaves scattered on the masjid courtyard (`AREA_HALF`); child holds broom (`sweep` anim) and drags a broom arc; leaves slide into a pile cart | hold/drag to sweep; a swept pile fills a bar; leaf fade 0.45 | leaves piled / 40 | each level adds a broom skin and a smoother broom arc width |
| Pustaka (8 units) | Books on a trolley; carry (`carry` anim) each to the rak whose colour matches its cover (`RAK`, `COLOUR_NAME`, `TAJUK`); title read aloud | tap book, tap rak (or walk + interact) | shelved / 8 | levels add Kak Sofia's title badge, cart size |
| Baju (3 units) | A customer (from `PELANGGAN`: name + reason) arrives; child picks 3 garments via the wardrobe data; judge with `GARMENTS`/`WARDROBE.MESSAGES` | choose slot items; neutral feedback "Baju ini terlalu ketat..." verbatim; retry same customer | customers dressed / 3 | levels add faster queue; pay mult from data |

Co-op (multiplayer): sapu area is shared; per-player pay uses group completion `groupDone/40` (same formula, requires own >= 5 leaves) — no extra reward for being first (no competition).
Daily tasks (`roleplay_daily`) unchanged, `REWARD`=15 etc.

**Acceptance (kerja):** [ ] pay equals formula for several done/total/level combos (unit-checkable); [ ] shift shorter than `minSeconds` pays 0; [ ] no random reward anywhere; [ ] cancel mid-shift = no pay, state clean; [ ] works with touch; [ ] level thresholds match `levels[].shifts`.

---
## 6. MULTIPLAYER

**Room model.** Small rooms, **max 8**. Create/join with a **picture code**: 3 pictures chosen from 8 (e.g. kucing, bulan, padi, bintang, layang-layang, perahu, buku, lampu) = 512 codes, also shown as 3 Malay words. Lobby = buttons only: *Buat Bilik*, *Sertai Bilik*, *Main Sendiri*. Rooms expire 10 min after the last player leaves. Teacher use: teacher announces the 3 pictures; optional Mod Guru uses a number-tile pad (tiles, not TextBox) [CONFIRM].

**Shared:** avatar positions/anim names (10 Hz), emotes (`wave`, `clap`), quick-chat id, jemaah saf occupancy (friends stand in saf as idle avatars), sapu co-op area, "Kelas bersama" (host picks an unlocked lesson; everyone sees the same slide; each answers on own screen; others see only "x/8 sudah jawab", never who was wrong), wuduk neighbours see each other's `wuduk_*` anims, "Ajar kawan" (level-3 wuduk), world clock follows room host. **Per-player:** save, mata, Syiling, kad, chapter progress, wuduk validity, solat record, rentetan, kerja levels. No leaderboards of religious progress; only cooperative counters.

**Kid safety.** No text input of any kind (red line 4): names from preset pick-lists (first-name list + animal/colour tag, e.g. "Aiman Kancil"); quick-chat only from ~16 preset phrases (ids on wire, text mapped locally): "Hai!", "Jom!", "Tunggu saya", "Terima kasih", "Betul!", "Tak apa, cuba lagi", "Jom ke masjid", "Jom belajar", "Saya nak sapu", "Bagus!", "Maaf", "Tolong saya", "Jom ulang kaji", "Jumpa lagi", plus 'Assalamualaikum' [CONFIRM: greeting = religious content, orchestrator/user to approve]. No voice chat, no DMs, no friend lists, no images. Per-player *Senyapkan* (hides a player's emotes/chat locally). No Robux/real-money items; server stores nothing but room state. Rate limit chat 1/2 s.

**Net events (via net agent API):** `pos`, `anim`, `emote`, `chat_id`, `saf_slot`, `sapu_leaf`, `kelas_slide`, `kelas_answered`. All calls null-safe (`if Game.net`).

**Acceptance (multiplayer):** [ ] 2–8 clients in one room see each other move/emote/quick-chat; [ ] no LineEdit/TextEdit in project (`grep`); [ ] room code by pictures only; [ ] a client leaving leaves no ghost avatar after 10 s; [ ] jemaah: friends visible standing in saf, nobody animated praying; [ ] co-op sweep pays per formula; [ ] offline (`Game.net == null`) all features still work.

---
## 7. CHARACTER LOOK SHEET (for avatar agent)
`look = {gender, skin, baju, seluar|kain, kopiah|tudung, hair, age}`; all long sleeves, long hems, no tight clothes; female adults/teens always tudung; kopiah/songkok swapped in masjid. Hex values draw on brand palette; skin tones vary across NPCs.
| Character | gender/age | baju | seluar/kain | head | hair / extras |
|---|---|---|---|---|---|
| Pemain default L | L/kanak | baju Melayu cream `#F4EFE4` | seluar navy `#24324A` | songkok `#16202F` | short black; custom picker adds colours |
| Pemain default P | P/kanak | baju kurung teal `#186A72` | kain `#186A72` | tudung cream `#F4EFE4` | fringe hidden |
| Mak | P/dewasa | kurung soft clay `#C47B5E` | kain same | tudung cream `#F4EFE4` | apron when cooking (optional) |
| Abah | L/dewasa | baju Melayu navy `#24324A` | seluar navy, samping gold `#E0A03C` | songkok `#16202F` | short hair, light stubble |
| Adik Iman (optional) | L/kanak (7) | T-shirt lengan panjang mint `#6FA89A` | seluar kelabu `#6B7280` | none | short, scale 0.8 |
| Aisyah | P/kanak | kurung sky `#3FA7B0` | kain same | tudung cream `#F4EFE4` | school bag |
| Hafiz | L/kanak | kemeja lengan panjang mustard `#E0A03C` | seluar kelabu `#3F4A5C` | kopiah white in masjid | messy short black, round face |
| Ustaz Hakim | L/dewasa | baju Melayu cream `#F4EFE4` | seluar navy `#24324A` | songkok `#16202F` | trimmed beard |
| Ustazah Aminah | P/dewasa | kurung teal `#186A72` | kain teal | tudung cream `#F4EFE4` | glasses |
| Pak Bilal Osman | L/warga (50s) | baju teal `#186A72` | seluar `#24324A` | kopiah `#16202F` | grey moustache |
| Imam Haji Rahman | L/warga (60s) | jubah putih `#F2ECE0` | — | kopiah/serban white `#FFFFFF` | white beard, calm |
| Kak Sofia | P/remaja (20) | kurung lilac `#8E6FB0` | kain navy | tudung navy `#0E1A33` | glasses, book |
| Abang Faiz (kedai) | L/remaja (19) | kemeja longgar mint `#6FA89A` | seluar khaki `#B8A47A` | none | short, name tag |
| Pak Long Karim | L/dewasa | baju hijau `#6B8E5A` | seluar `#3F4A5C` | kopiah putih `#F2F2F2` | broad build |
| Pak Hamid (jeti) | L/warga | vest nelayan oren `#D98C3A` over kelabu | seluar `#3F4A5C` | songkok `#16202F` | weathered, grey |
| Encik Faiz (jeti) | L/dewasa | kemeja biru `#5B8DB8` | seluar navy | songkok `#0E1A33` | lanyard, glasses |
| Extras (4 templates) | mixed | muted palette (green/grey/ochre/navy) | matching | kopiah/tudung per gender | villagers |
Name clash: Abang Faiz vs Encik Faiz [CONFIRM rename one]. Avatar needs toggles `lengan_gulung`, `kaki_gulung` (wuduk), seated pose `sit`, and all anims from the brief.

---
## 8. BUILD ORDER + SPLIT
**Order (value to the user's complaints first):**
1. Characters (look sheet) + avatar anims — wuduk set first.
2. Wuduk simulation (biggest complaint) + paip scene + footprints.
3. Solat flow (saf choice, niat, rakaat veil, soal rakaat).
4. Kelas board scene + 5 interactive kinds + kuiz stage.
5. Story: prologue, Ch1–2 (voice lines), `cerita` state and objective chain.
6. Kerja minigames (sapu, pustaka, baju) with fixed pay.
7. Multiplayer lite: room picker, positions, emotes, quick-chat.
8. Multiplayer rich: jemaah, co-op sweep, kelas bersama. Ch3–7 + epilogue. Polish pass.

**Faris + Claude agents (content/red-line-sensitive, depend on shared data):** avatar/look sheet (1), wuduk sim (2), solat flow (3), kelas scene + story (4,5), chapter scripting and voice list, acceptance playtests.

**Daniel (self-contained, clear interfaces):**
- D1 `godot/net/` + `server/`: WebSocket relay (Node), rooms of <=8, picture-code join, event types in section 6, `Game.net.broadcast/Bus "net_*"`, null-safe. Deliver: demo with 2 browser tabs.
- D2 Lobby/Name UI scenes: picture-code picker, preset name list, quick-chat wheel, emote buttons (no text input), *Senyapkan*.
- D3 Kerja minigames as standalone scenes with signal `selesai(done:int,total:int)` — sapu, pustaka, baju — fed by `roleplay_jobs.json`; plus pay unit test.
- D4 Reusable Control scenes for kelas checks: `QuizCards`, `SortBins`, `OrderSlots`, `StampGate` (touch drag), input = data dict, output = signal `betul/salah`.
- D5 Quiz stage (eja tiles, padan match) as scene.
- D6 Web export / itch checks and 30 fps profiling.

---
## 9. Flags needing book content or a decision
1. **Sunat wuduk** (kumur, hidung, telinga, doa after wuduk) not in `ibadah_wuduk`; anims exist but unused.
2. **Azan/iqamat audio text** and any "doa" — not in data; only `azan_chime`.
3. **Solat rukun-by-rukun on screen** — only rakaat dots + optional rukun card strip (data exists); animating rukun with the HUD during the veil needs a user decision.
4. **Muslimat saf layout** and **Jumaat for perempuan** alternative (data has jumaat niat for lelaki only).
5. Mata amounts per chapter (placeholders) and "Hari Ilmu / Abah / Adik Iman / Aisyah-Hafiz arcs" are story inventions, not book content.
6. Quick-chat phrase "Assalamualaikum".
7. Abang Faiz vs Encik Faiz naming; room-code Mod Guru (tile pad).
8. Wuduk footprint trail and rolled-sleeve/trouser avatar toggles need avatar agent work.

## 10. Red-line check (whole spec)
1) Solat only via UI/camera, avatars idle; wuduk anims only. 2) Pay formula and mata fixed; shuffles are cosmetic. 3) Mata/rentetan for prayer, Syiling only from work. 4) No text input; picture codes, preset names/chat. 5) All Arabic via `UI.arab(key)`. 6) Wrong = grey-blue `#7A879B`, `salah`, nothing lost. 7) All rulings from data keys; story text avoids rulings; gaps flagged. 8) No purchase UI, only Syiling-from-work shop.
