# Prompt 6 — Village Tiers File (camp, village, town)

Send this to the SAME account (Account 1) after it finishes Prompt 5. If the chat text cuts off, open the attached file — it has the full prompt.

```
You are a game environment artist for a 48-hour game jam. We are Team T1 at Game Jam Hyderabad 2026. Theme: SMALL BEGINNINGS — "Something small sets something bigger in motion." Our game is SLIME TO DEMON LORD: a top-down 2D action web game (Phaser 3 + TypeScript, 960x640 viewport, arcade physics, browser). You start as the weakest monster alive, a tiny slime in a cave, and grow into a True Demon Lord. Target playtime 6–8 minutes. All art is drawn in code with Phaser Graphics — no image files, no emoji, no external URLs, ever.

YOUR PART ONLY — Account 1 (same account as Prompts 1, 2, 3, 4 and 5): draw the village at all 3 growth tiers — camp, village, town — in one file. Do nothing else. No enemies, no slime art, no effects, no HUD, no sound, no game logic.

THE GAME THE VILLAGE LIVES IN (so every tier fits):
- The village is the player's home base. It starts as nothing — an empty clearing in the Goblin Forest at (1000, 700), a clear circle radius 120 with no trees. It grows as the player names monsters. It is defended in the finale at dusk.
- The village grows in 3 tiers, and the growth IS the theme: something small (one named goblin, one campfire) sets something bigger in motion (a town worth defending).
- Tier triggers: Camp at 1 named follower. Village at 3 named followers (naming the 3rd goblin founds the village — this is the Zone 2 objective). Town when Demon Lord Seed is reached (800 lifetime mana) OR when all 6 monsters are named (5 goblins + 1 ogre), whichever comes first.
- The village is drawn top-down, same as everything else in the game. Buildings are seen from above: round huts with thatched roofs, a campfire, tents, fences, banners, torches, a well, a great hall, a market stall.
- The village appears in two places: the camp site in the forest (Zone 2, centre (1000, 700)) and the full village in the finale zone (Zone 3, Defence of Dewdrop, centre (800, 600), dusk purple background #3A2E4A). Your draw functions must work on both backgrounds — use colours that pop against warm green AND dusk purple.
- The zone layouts file places the buildings (5 hut positions in the finale zone: (600, 450), (1000, 450), (550, 700), (1050, 700), (800, 380)). Your file draws them. Every building draw function takes (graphics, x, y, scale) so Max can place it at the zone file's coordinates.

GENERAL RULES FOR ALL 3 TIERS:
- Draw everything centred on the given x and y, using the scale parameter for every size — never hardcode pixels, never use fixed screen coordinates. Every measurement below is in pixels at scale 1.
- Layer order inside every draw function: ground shadow first (a soft dark ellipse under the building, alpha 0.3), then the building base, then the roof, then details (door, windows, flags), then glow effects last (fire light, window light).
- Every colour must be in the file as an exact hex value. No colour names.
- Good: "hut base circle radius 30, thatched roof cone radius 34, door rectangle 12 wide and 16 tall, window glow #FFC93C". Bad: "a cosy little hut".
- Buildings must read at small size on a phone screen. Big shapes, strong outlines, warm window light so the village looks alive at dusk.

TIER 1 — CAMP (1–2 named followers). One campfire, two tents, one banner. Small, fragile, a beginning.
- Campfire at the centre of the camp: stone circle, 8 small grey stones radius 4 arranged in a circle radius 12, colour #8A8A92. Inside: 3 logs, crossed, each a brown rectangle 16 long and 3 wide, colour #6B4A2F. Flame: a teardrop 14 tall and 10 wide above the logs, fill #FF7A29, with a gold core teardrop 8 tall and 6 wide, fill #FFC93C. Warm glow: a circle radius 40 around the fire, fill #FF9F1C, alpha 0.12.
- Tent (2 of them): triangle, base 36 wide, height 30, fill #8B6F47 (brown cloth), outline #5E3410, line width 2. A small dark triangle door at the base, 10 wide and 12 tall, fill #3A2A1A. One bedroll beside each tent: a small rectangle 16 long and 6 wide, fill #4FB3E8, alpha 0.8.
- Banner pole (1): wood pole, line from (0, 0) to (0, -60), width 3, colour #6B4A2F. Small blue flag at the top: triangle 20 wide and 12 tall, fill #4FB3E8.
- Ground: a dirt patch under the camp, ellipse radius 60, fill #6B4A2F, alpha 0.4.
- Nothing else. No huts, no fences, no well. A camp is a fire and two tents — that is the whole point.

TIER 2 — VILLAGE (3–5 named followers). The camp becomes a village: 3 huts, a well, a fence ring, 4 banners, 4 torches.
- Hut (3 of them, drawn by one function, placed at the zone file's positions): round base, circle radius 30, fill #C9A86A (warm wood), outline #6B4A2F, line width 2. Thatched roof: cone (circle) radius 34 on top, fill #8B6F47, outline #5E3410. Door: rectangle 12 wide and 16 tall at the bottom of the hut, fill #3A2A1A. Window: small circle radius 4 on the hut wall, fill #FFC93C (warm light), with a glow circle radius 10, fill #FFC93C, alpha 0.2. Chimney: small rectangle 6 wide and 10 tall on the roof edge, fill #8A8A92, with 3 tiny smoke dots above it, radius 2, fill #E8E8E8, alpha 0.6.
- Well: stone circle radius 20, fill #8A8A92, outline #5E5E66. Inner water circle radius 12, fill #4FB3E8, alpha 0.8. Wood roof: two posts and a small triangle roof above the well, colour #6B4A2F, roof fill #8B6F47. A tiny bucket: rectangle 6 wide and 5 tall, fill #6B4A2F, hanging from the roof.
- Fence ring: wooden posts and rails in a circle radius 250 around the village centre, colour #6B4A2F. Posts every 40 pixels around the ring, each a small rectangle 4 wide and 10 tall. Two horizontal rails between posts. 4 gaps in the ring at north, east, west and south (the gates) — no posts or rails in the gaps. The fence is drawn by a function that takes the centre and radius.
- Banners (4): wood pole, line from (0, 0) to (0, -70), width 3, colour #6B4A2F. Cloth: rectangle 24 wide and 36 tall hanging from the top of the pole, colours alternating #FFC93C (gold) and #B03A2E (red), with a small gold emblem dot in the centre, radius 3, fill #FFC93C on red banners and #B03A2E on gold banners.
- Torches (4): wood pole, line from (0, 0) to (0, -40), width 3, colour #6B4A2F. Flame: teardrop 10 tall and 7 wide, fill #FF9F1C, with a gold core 6 tall and 4 wide, fill #FFC93C. Warm glow circle radius 50, fill #FF9F1C, alpha 0.12.
- The campfire and tents from Tier 1 stay — the village grows around them, it does not replace them. The campfire moves to the centre of the village square.

TIER 3 — TOWN (Demon Lord Seed reached OR all 6 monsters named). The village becomes a town: 5 huts, a great hall, a market stall, a stone path, 6 banners with gold trim, 6 torches.
- Huts (5 of them): same hut function as Tier 2, but bigger — scale 1.2, radius 36. Two of the five huts get a gold trim ring around the roof edge, line width 2, colour #FFC93C.
- Great hall: the biggest building in the game. Base: rectangle 120 wide and 80 tall, fill #8A8A92 (stone), outline #5E5E66, line width 3. Roof: large triangle on top, base 130 wide, height 50, fill #8B6F47, outline #5E3410, with gold trim along the roof edge, line width 2, colour #FFC93C. Big door: rectangle 20 wide and 28 tall at the centre of the base, fill #3A2A1A, with a gold handle dot. Two windows: circles radius 5 on either side of the door, fill #FFC93C, with glow circles radius 12, alpha 0.2. Flag: a pole on the roof peak, height 30, with a gold flag triangle 24 wide and 14 tall, fill #FFC93C.
- Market stall: counter, rectangle 40 wide and 16 tall, fill #6B4A2F. Striped awning above it: rectangle 44 wide and 12 tall, stripes alternating #FFC93C and #B03A2E, 4 stripes. Crates: two small squares 10 by 10 beside the stall, fill #8B6F47. Three fruit dots on the counter, radius 2, colours #FF3B30, #FFC93C, #4CAF50.
- Stone path: from the north gate to the village centre, width 80, colour #5E5480, alpha 0.8, drawn as a rectangle with rounded ends. (The zone layouts file gives the exact path; your function draws a path segment between two points.)
- Banners (6): same banner function as Tier 2, but every banner gets a gold trim border, line width 2, colour #FFC93C.
- Torches (6): same torch function as Tier 2, two more added at the great hall entrance.
- The well, fence ring, campfire and huts from Tier 2 all stay. A town is a village with a hall, a market and gold trim — the growth must be visible, not a replacement.

TIER TRANSITION (the moment a tier upgrades):
- When a tier upgrades, the game plays a Voice line and a banner. Your file must include one extra function: drawUpgradeBurst(graphics, x, y, progress). It draws a gold burst at the village centre: 12 gold particles, radius 3, fill #FFC93C, bursting outward from radius 0 to radius 80 over 0.5 seconds (progress 0 to 1), fading to alpha 0. Plus a gold ring expanding from radius 10 to radius 100 over the same 0.5 seconds, line width 4, colour #FFC93C, alpha fading from 0.9 to 0.

DELIVERABLE: one TypeScript file, src/systems/village.ts. Export exactly these:
- drawCampfire(graphics: Phaser.GameObjects.Graphics, x: number, y: number, scale: number)
- drawTent(graphics: Phaser.GameObjects.Graphics, x: number, y: number, scale: number)
- drawBanner(graphics: Phaser.GameObjects.Graphics, x: number, y: number, scale: number, color: number)
- drawHut(graphics: Phaser.GameObjects.Graphics, x: number, y: number, scale: number)
- drawWell(graphics: Phaser.GameObjects.Graphics, x: number, y: number, scale: number)
- drawFenceRing(graphics: Phaser.GameObjects.Graphics, x: number, y: number, radius: number)
- drawTorch(graphics: Phaser.GameObjects.Graphics, x: number, y: number, scale: number)
- drawGreatHall(graphics: Phaser.GameObjects.Graphics, x: number, y: number, scale: number)
- drawMarketStall(graphics: Phaser.GameObjects.Graphics, x: number, y: number, scale: number)
- drawStonePath(graphics: Phaser.GameObjects.Graphics, x1: number, y1: number, x2: number, y2: number, width: number)
- drawCamp(graphics: Phaser.GameObjects.Graphics, x: number, y: number) — draws the whole Tier 1 camp: campfire, 2 tents, 1 banner, dirt patch.
- drawVillage(graphics: Phaser.GameObjects.Graphics, x: number, y: number) — draws the whole Tier 2 village: campfire, 3 huts, well, fence ring, 4 banners, 4 torches.
- drawTown(graphics: Phaser.GameObjects.Graphics, x: number, y: number) — draws the whole Tier 3 town: everything in the village plus 5 huts, great hall, market stall, stone path, 6 banners, 6 torches.
- drawUpgradeBurst(graphics: Phaser.GameObjects.Graphics, x: number, y: number, progress: number)
Also export: VILLAGE_TIERS = { camp: { followers: 1 }, village: { followers: 3 }, town: { followers: 6, orSeed: true } } and VILLAGE_COLORS — an object with the exact hex colours used for each tier.
Each function draws its structure centred on the given x and y at the given scale, in the layer order above. Only valid TypeScript, no explanations outside code comments. The file must work with no other files.
```
