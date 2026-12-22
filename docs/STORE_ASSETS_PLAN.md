# Store assets plan — covers, preview videos, listing

Rules verified on 2026-12-12 at [Game covers](https://docs.crazygames.com/requirements/game-covers/) and the
[Basic Launch Guide](https://docs.crazygames.com/resources/basic-launch-metrics/). Since 2026-11-23 **click-through
rate (CTR)** is a Basic Launch metric ("top 20% of games in Basic Launch in their category"), so covers and the
preview video directly affect whether the game reaches Full Launch.

## 1. Covers (3 mandatory)
| File | Size | Composition |
|---|---|---|
| `store_assets/cover_landscape_1920x1080.png` | 16:9 | Left 55%: the owner-chef (hero) holding a sizzling skewer tray, cash bills flying; right: wordmark "Bistro Empire" + smaller "Street to Skyline"; background: the street cart at golden hour turning into a skyline silhouette at the right edge |
| `store_assets/cover_portrait_800x1200.png` | 2:3 | Wordmark top third; hero centered; cart below, skyline glow at top |
| `store_assets/cover_square_800x800.png` | 1:1 | Hero bust + tray, wordmark bottom; readable at 150 px |

Restrictions (from the docs): no borders; no text except the game title (no "New", "Play", "Free"); no icons or store
logos; no copyrighted visuals; not blurry or pixelated. Guidelines: not a plain screenshot, one clear focal point, bold
stylized font, consistent look across the three, honest about the genre (a restaurant tycoon).

v1.1 (2026-12-22): the illustrated key-art covers were replaced by in-engine covers in the v1.1 game look (sharp
scene with rugs and lamp light, dusk skyline, close-up guests, coins and confetti) so the cover matches what the player
sees after the click.

Production: the hero, food and cart come from the game's own atlas/renderer (T26) rendered at high resolution by
`scripts/make_covers.mjs` (a cover scene entry that reuses the renderer, as done for the earlier games), then composited
with the wordmark. Check each at 100% and at thumbnail size (≈ 300×169) before committing.

A/B ideas for after Full Launch (A/B testing is only available then): hero close-up vs. full restaurant; warm street
palette vs. skyline gold.

## 2. Preview videos (2 mandatory)
| File | Spec |
|---|---|
| `store_assets/preview_landscape_1920x1080.mp4` | 1080p 16:9, 15–20 s (longer is cut at 20 s), ≤ 50 MB, H.264 yuv420p, 30 fps, faststart, **no audio** |
| `store_assets/preview_portrait_1080x1620.mp4` | 1080p 2:3, same specs |

Must: start on the static cover as the opening frame (seamless from thumbnail); real gameplay; no black screen or logo
transition, no black bars, no default mouse cursor, no "Play now"/promo text, no app/social icons, no fast-forward (the
site speeds it up slightly itself), no sound.

Storyboard (≈ 18 s):
1. 0.0–1.0 s cover frame, crossfade.
2. 1.0–5.0 s Street Cart: owner grabs skewers, serves, cash magnet arcs into the owner, pad `$30` pops a new table.
3. 5.0–9.0 s Same cart later: chefs/runners/cashier working, Lunch Rush banner, cash stacks everywhere, milestone ribbon.
4. 9.0–13.0 s Neon Night Market: lanterns, ramen bubbles, VIP critic served, stars filling.
5. 13.0–18.0 s Skyline Grand Bistro: marble and gold, full staff, Venue Opening celebration ending on the wide shot.

Portrait: the same footage framed for 2:3 by **rendering the game at a portrait-friendly camera crop** (the renderer
supports a camera zoom/viewport for recording) rather than letterboxing into black bars. If a crop would hide the HUD
meaningfully, use a card layout with a colored (not black) background, title above and gameplay in the middle, as the
earlier games did.

Production pipeline (written in T29):
- `scripts/record_preview.mjs <segment> <outDir>`: opens `dist/` with `?test=1&manual=1&nosdk=1&seed=…`, loads a scripted
  save per segment via test hooks, runs the autopilot, advances a **virtual 30 fps clock** and screenshots each frame
  (deterministic, so recording can be split with `FROM`/`TO` to fit 2-minute command limits). Cursor hidden.
- `scripts/encode_preview.sh landscape|portrait <framesRoot> <out.mp4>`: cover still → 0.5 s crossfade → segments with
  0.3 s crossfades, `libx264 -crf 18 -pix_fmt yuv420p -movflags +faststart -an`.
- Verify with `ffprobe` (duration 15–20 s, size, no audio stream) and paste the output into `listing.md`.

## 3. Listing text (`store_assets/listing.md`, written in T29)
Draft (final numbers after balance):

- **Title:** Bistro Empire: Street to Skyline
- **Short description (≤ 160 chars):** Start with a tiny street cart, cook, serve and grab the cash, then hire chefs and
  runners and grow a five-restaurant empire up to the skyline.
- **Description:** what you do in the first minute (cook, serve, collect, build), automation and bottlenecks
  (chef/runner/cashier), five venues with their menus, stars and Golden Stars, manager cards, daily missions and offline
  earnings. No violence; family-friendly cooking theme.
- **Controls:** WASD/arrows or mouse drag to move · actions happen automatically when you walk up · 1–5 open tabs, U
  upgrades · P pause · M mute · Touch: floating joystick, bottom tabs.
- **Tags (suggested):** Tycoon, Idle, Restaurant, Cooking, Management, Simulation, Casual, Upgrade, Mobile, Singleplayer.
- **Category:** Simulation (secondary: Clicker/Idle) — pick the closest available in the portal.
- **Submission settings:** HTML5; orientation landscape; mobile yes; Progress save: "Yes, using the Data module from the
  CrazyGames SDK"; SDK v3 used (loading/gameplay events, happytime, midgame + rewarded, data, settings mute, locale,
  device type, completion percentage, game context); in-game purchases none; multiplayer none; languages EN (+KO).

## 4. Checklist before upload
- [x] 3 covers at exact sizes, reviewed at thumbnail size (T29, `docs/screens/t29_cover_thumbs.png`)
- [x] 2 videos within spec (ffprobe pasted), first frame = cover (T29, `scripts/check_store_assets.mjs`)
- [x] listing.md final, numbers match the build (venues, cards, missions)
- [x] screenshots in `docs/screens/` refreshed for README (full e2e run, T28/T29)
