# Bistro Empire: Street to Skyline — CrazyGames listing (T29)

Paste these into the CrazyGames developer portal. Numbers match build v1.0.0 (5 venues, 20 dishes, 12 manager cards,
20 daily missions, 25 achievements, 7-day login calendar).

## Title
Bistro Empire: Street to Skyline

## Short description (144 / 160 chars)
Start with a tiny street cart: cook, serve and grab the cash, then hire chefs, runners and cashiers and grow five restaurants up to the skyline.

## Description
Run your own restaurant, from a sunny street cart to a five-star bistro high above the city.

**First minute:** walk to the grill and the skewers start sizzling, carry them to the table, scoop up the cash and
spend it on glowing build pads: a new table, a new station, your first chef. Everything happens just by walking up.

**Grow and automate:** hire Chefs who cook, Runners who carry dishes and Cashiers who bank the tips. The Bottleneck Hint
tells you what holds you back (kitchen, tables or service), so every upgrade feels like a fix. Level dishes up for
bigger prices and milestone bonuses.

**Five venues, five menus:** Sunny Street Cart (skewers, tacos, lemonade, churros), Cozy Corner Diner (smash
burgers, fries, milkshakes, apple pie), Neon Night Market (ramen, dumplings, takoyaki, matcha boba), Harbor Sushi Bar
(salmon nigiri, tempura, udon, mochi) and Skyline Grand Bistro (truffle steak, lobster, mocktails, soufflé).

**Stars and more:** earn 5 stars per venue for Golden Stars that boost every restaurant, survive Lunch Rushes, win
over VIP food critics, collect 12 manager cards from free crates, finish daily missions and come back to offline
earnings. Family-friendly cooking fun with no violence. Gems are earned in the game only; there are no purchases.

## Controls
- Keyboard: WASD or arrow keys to move · 1–5 open the tabs, U upgrades · P pause · M mute
- Mouse: hold and drag anywhere to walk toward the pointer
- Touch: floating joystick where your thumb lands, tabs along the bottom
- Cooking, serving, collecting and building happen automatically when you walk up.

## Tags (suggested)
Tycoon, Idle, Restaurant, Cooking, Management, Simulation, Casual, Upgrade, Mobile, Singleplayer

## Category
Simulation (secondary: Clicker / Idle) — pick the closest available in the portal.

## Submission settings
- Upload `release/bistro-empire-web-v1.0.0.zip` as HTML5 (index.html at the zip root, relative paths). If the uploader
  refuses the zip, upload `release/single_ready/index.html` instead (same build, CSS/JS inlined, 278.6 KB).
- Orientation: landscape. Mobile: yes. Languages: English (+ Korean, chosen from `systemInfo.locale`).
- Progress save: "Yes, using the Data module from the CrazyGames SDK".
- SDK v3: loading/gameplay events, happytime (venue opening), midgame + rewarded ads, data module, settings mute,
  locale, device type, completion percentage, game context. In-game purchases: none. Multiplayer: none.

## Assets
| File | What |
|---|---|
| `cover_landscape_1920x1080.png` | Owner-chef with a tray of sizzling skewers, coins flying, Street Cart fading into the skyline, title |
| `cover_portrait_800x1200.png` | Title over the skyline, hero below |
| `cover_square_800x800.png` | Hero bust with the tray, title at the bottom |
| `preview_landscape_1920x1080.mp4` | 18.1 s: title cover → first serve, cash and $30 table pad → staffed cart with a Lunch Rush → Neon Night Market with a VIP critic → Skyline Grand Bistro |
| `preview_portrait_1080x1620.mp4` | Same footage in a 2:3 card: cover backdrop with the title, full gameplay band, native close-up band (no black bars) |

Covers carry only the title — the "Street to Skyline" tagline ribbon is in the pause-menu wordmark only (covers and the
video intro pass `{ tagline: false }`) — and scene text (signs, prices) is not drawn. Reviewed at full size and at
thumbnail size (`docs/screens/t29_cover_thumbs.png`); video frames reviewed on contact sheets
(`docs/screens/t29_preview_landscape_sheet.jpg`, `t29_preview_portrait_sheet.jpg`).

Rebuild: `npm run build && node scripts/make_covers.mjs && node scripts/record_preview.mjs tests/.tmp/preview &&
bash scripts/encode_preview.sh landscape tests/.tmp/preview store_assets/preview_landscape_1920x1080.mp4 &&
bash scripts/encode_preview.sh portrait tests/.tmp/preview store_assets/preview_portrait_1080x1620.mp4 &&
node scripts/check_store_assets.mjs` (needs ffmpeg/ffprobe with libx264 on PATH; built here with FFmpeg 9.1, gyan.dev).

## Check (`node scripts/check_store_assets.mjs`)
```
PASS cover_landscape_1920x1080.png: PNG 1920×1080, 2609 KB
PASS cover_portrait_800x1200.png: PNG 800×1200, 1179 KB
PASS cover_square_800x800.png: PNG 800×800, 868 KB
PASS preview_landscape_1920x1080.mp4: h264 High 1920×1080 yuv420p (tv) 30/1 fps, 543 frames, 18.10 s, 4.52 MB, audio streams 0, faststart yes
PASS preview_portrait_1080x1620.mp4: h264 High 1080×1620 yuv420p (tv) 30/1 fps, 543 frames, 18.10 s, 3.34 MB, audio streams 0, faststart yes
ALL PASSED
```

## ffprobe
```
$ ffprobe -v error -show_entries format=duration,size:stream=codec_type,codec_name,profile,width,height,pix_fmt,color_range,r_frame_rate,nb_frames -of default=nw=1 store_assets/preview_landscape_1920x1080.mp4
codec_name=h264
profile=High
codec_type=video
width=1920
height=1080
pix_fmt=yuv420p
color_range=tv
r_frame_rate=30/1
nb_frames=543
duration=18.100000
size=4741696
$ ffprobe -v error -show_entries format=duration,size:stream=codec_type,codec_name,profile,width,height,pix_fmt,color_range,r_frame_rate,nb_frames -of default=nw=1 store_assets/preview_portrait_1080x1620.mp4
codec_name=h264
profile=High
codec_type=video
width=1080
height=1620
pix_fmt=yuv420p
color_range=tv
r_frame_rate=30/1
nb_frames=543
duration=18.100000
size=3506387
```
