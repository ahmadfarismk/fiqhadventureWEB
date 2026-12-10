# Loading screen pictures: Gemini prompts

The browser edition's loading screen (`godot/web_shell.html`) shows a slideshow of full-screen kampung scenes. Each scene slowly zooms and pans, then crossfades into the next. This file has one Gemini image prompt per slide.

## How to swap in a picture

1. Paste a prompt into Gemini and generate. If it offers an aspect ratio, pick 16:9.
2. Check the picture against the red lines below. Throw it away if anything is wrong; do not try to edit it.
3. Make it 1280×720 WebP at about quality 60–70 (target 40–80 KB, because phones download it before the game). With ffmpeg:
   `ffmpeg -i in.png -vf "scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720" -c:v libwebp -quality 65 bgN.webp`
4. Save it as `godot/assets/loading/bgN.webp`, replacing the old file. Nothing else changes. The next Web export copies the folder beside `index.html`.

Slots `bg6` and `bg7` have no file yet, so the slideshow skips them. Adding the file adds the slide. The caption for each slot is set in `SLIDES` in `godot/web_shell.html`.

## Red lines (check every picture)

- Nobody is praying. No ruku', sujud, raised hands in prayer or rows of people facing one way at the mosque. Where people appear, they walk, talk, play or work.
- No Arabic letters or calligraphy anywhere, not even on the mosque. Gemini often adds them, so look closely at domes, arches and signboards.
- No text of any kind, and no logos or brands (shop signs, cars, drink bottles).
- Kid-friendly for 11–12-year-olds: bright and calm, nothing scary.

## Shared style (already in every prompt)

Low-poly 3D cartoon, soft flat shading, chunky simple shapes, bright friendly sky with puffy low-poly clouds, warm colours, Malaysian kampung, wide 16:9 game-loading-screen view with open space in the lower-left third for a caption, no text.

---

## bg1: Jalan Kampung (kampung road with stilt houses)

> A wide 16:9 low-poly 3D cartoon illustration of a peaceful Malaysian kampung road in the morning. A winding red-earth road runs between traditional Malay wooden stilt houses (rumah kampung) with orange zinc roofs, wooden stairs and small verandas. Coconut palms, banana trees, a few chickens, a bicycle leaning on a fence, green hills behind. Bright blue sky with puffy low-poly clouds. Soft flat shading, chunky simple shapes, warm friendly colours, kid-friendly game art. Keep the lower-left third calm and simple. No people praying, no text, no letters, no Arabic calligraphy, no logos.

## bg2: Masjid Kampung Sah at sunset

> A wide 16:9 low-poly 3D cartoon illustration of a small white kampung mosque with one green dome and a short minaret, at sunset, seen from across a grassy field with coconut palms. Warm orange and pink sky with puffy low-poly clouds, birds flying, gentle golden light on the walls. The mosque is plain with simple arched windows and no writing or decoration on it. A dirt path leads to it. No people. Soft flat shading, chunky simple shapes, calm and friendly, kid-friendly game art. Keep the lower-left third open. No people praying, no text, no letters, no Arabic calligraphy, no logos.

## bg3: Sekolah KAFA

> A wide 16:9 low-poly 3D cartoon illustration of a small Malaysian village religious-school building: a single-storey cream building with a blue roof, a covered walkway, a small playground with a slide and swings, a bicycle rack, and a frangipani tree. Two or three children in school uniforms (boys in white shirts and songkok, girls in white tudung) walking and chatting with school bags. Bright morning sky with puffy low-poly clouds. Soft flat shading, chunky simple shapes, warm cheerful colours, kid-friendly game art. Keep the lower-left third open. No one praying, no text on the building or signboard, no letters, no Arabic calligraphy, no logos.

## bg4: Pasar Kampung (market and kedai)

> A wide 16:9 low-poly 3D cartoon illustration of a small Malaysian kampung market in the late morning: a row of wooden kedai with striped awnings, stalls with baskets of fruit (bananas, rambutan, durian, mangosteen), vegetables and kuih, a kopitiam table with plastic stools, a parked motorbike. A few cheerful low-poly villagers shopping and chatting. Bright sky with puffy low-poly clouds, coconut palms behind. Soft flat shading, chunky simple shapes, warm colours, kid-friendly game art. Keep the lower-left third simple. No one praying, no shop signs with words, no text, no letters, no Arabic calligraphy, no logos or brands.

## bg5: Tasik dan Jeti (lake and jetty)

> A wide 16:9 low-poly 3D cartoon illustration of a calm kampung lake with a wooden jetty stretching into the water, a small painted wooden sampan tied to it, water lilies, reeds and coconut palms on the bank, a wooden stilt house on the far shore, green hills and a bright blue sky with puffy low-poly clouds reflected in the water. A child fishing from the end of the jetty, seen from behind. Soft flat shading, chunky simple shapes, warm friendly colours, kid-friendly game art. Keep the lower-left third calm. No one praying, no text, no letters, no Arabic calligraphy, no logos.

## bg6: Padang at dusk (village field)

> A wide 16:9 low-poly 3D cartoon illustration of a grassy kampung padang at dusk: children playing sepak takraw and flying a colourful wau kite, a small wooden goalpost, a big shady tree with a wooden bench, stilt houses and coconut palms at the edge. Soft purple-orange dusk sky with puffy low-poly clouds and the first star. Soft flat shading, chunky simple shapes, warm calm colours, kid-friendly game art. Keep the lower-left third open. No one praying, no text, no letters, no Arabic calligraphy, no logos.

## bg7: Kampung Waktu Malam (night kampung with street lamps)

> A wide 16:9 low-poly 3D cartoon illustration of a Malaysian kampung at night: a quiet road lined with warm yellow street lamps, wooden stilt houses with glowing windows, pelita oil lamps on verandas, fireflies over the grass, coconut palm silhouettes, a big friendly moon and stars in a deep blue sky with soft low-poly clouds. Cosy and calm, not scary. Soft flat shading, chunky simple shapes, kid-friendly game art. Keep the lower-left third simple. No people praying, no text, no letters, no Arabic calligraphy, no logos.

---

## Music

The loading screen has a speaker button for soft background music. It starts muted, and browsers only allow sound after a tap. No licensed calm track exists in the project yet, so the button stays hidden. To add music, put a licensed track at `godot/assets/loading/bgm.mp3` (calm, loopable, about 1–2 MB at most, 64–96 kbps). Do not use the azan or any recitation for this.
