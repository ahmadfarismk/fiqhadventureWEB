# G-006 roleplay report (2026-12-01)
All 9 features ported to godot/features/roleplay/ (telefon, peta, kerja + kerja_sapu/pustaka/baju, kedai, rumah, daily, guide, kenderaan, tetapan, rp_util). Headless clean, selftest ok; a scripted headless test covered pay formulas, cancel, kedai, rumah sleep, kenderaan, daily. Browser check: minimap, phone, full map. Kerja/Kedai/Rumah NOT clicked through by hand in the browser.
APIs: Game.telefon.register({id,label,icon,open}), set_objective(Vector2,label)/clear_objective(); events kerja_selesai {job,pay,done,total,shifts}, rumah_tidur {day}, tetapan_muzik {value}.
Kerja: pay = floor(pay × done/total × levelMult + 0.5), shift < minSeconds pays 0. Sapu = 40 3D leaves, hold Space/Sapu, co-op via net sapu_leaf. Pustaka = carry books to the matching rak. Baju = 3 customers, judge port with verbatim messages.
Qada fix kept: sleep expires open prayer windows first.
Flags: garment catalogue needs sign-off (REVIEW_REQUIRED in Roblox config); customer line "Assalamualaikum. Saya …" is agent wording; pustaka/baju positions assume walkable interiors; ride pose rough.
Core proposals: AudioBus voice 'finished' double-connect; Player.speed_mul; State.reset resets Clock; Clock.expire_windows(); re-import app_*.webp; AudioBus reads muzik setting.
Daniel: kerja models (broom, leaves, trolley, books); pustaka touch drag; bigger baju doll + coin pop; phone tooltips; touch pass; music toggle; Kak Sofia badges; rumah doors/interiors.
