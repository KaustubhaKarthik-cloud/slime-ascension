# Slime to Demon Lord 3D: progress

## Design brief
- **Promise:** you are the smallest thing alive, and you end as the biggest.
- **Feeling:** small and cute, then chosen, then dangerous, then legendary.
- **Primary verb:** gulp. **Secondary verbs:** weaken, name, cast, defend.
- **Repeated every 5–30 s:** weaken a monster, then gulp it, earning mana, a skill or healing.
- **Changes over 1–5 min:** stage, camera height, skill hand, follower count, village tier.
- **Lose, learn, restart:** pop into droplets, The Voice gives advice, reform at the village with −10% mana. There is no game over.
- **Rewarded:** first gulps (skills), names (followers). **Risk:** contact damage, bosses.
- **What a better player does:** weakens at range, slows fast enemies first, saves Big Gulp for a crowd.
- **Next decision:** shown by the objective line (top right), the Voice line, and the gulp and name prompts above targets.
- **Non-goals:** inventory, dialogue trees, crafting, saves, settings menus, new zones.

## Core loop contract
Player **gulps** weakened monsters to **steal their skills and mana** while **contact attacks and bosses** create risk. Success gives a **skill, mana and evolution**, which visibly pull the camera back. Failure **pops the slime**, costs 10% mana and The Voice says what killed you.

## Level plan
- **Cave:** start → herb at 80 px → crystals → lizards (first threat) → dragon barrier (landmark, glowing eye).
- **Forest:** west entrance → goblins near the village clearing → wolves N and S → leader NW → highlands NE (orange, eagle, ogre).
- **Dusk Dewdrop:** waves from N, W, E and S toward the village. Escalation: 8 → 12 + captain → Awakening → 15.

## Decisions
- Three.js + Vite + TS, all procedural (no external assets: jam rule plus team choice). Asset generator skills are skipped.
- The simulation runs on a 2D XZ plane in px units, a straight port of the 2D build's tested logic. No physics engine (circle vs circle).
- HalfFloat HDR composer, bloom threshold 1.05. Trauma shake, hit-stop, 5-beat Big Gulp.

## Status
- [x] B0–B6 all built and playable end to end (headless run, 0 errors), plus synth SFX and generative music
- Next: hand-play on a team laptop (real FPS, feel, audio mix) · rewrite docs/BRIEF.md · new 3D screenshots in README
- Known: headless SwiftShader runs at 10–25 FPS (CPU rendering; not representative). Peak ~365 draw calls in wave 3: if laptop FPS is low, merge enemy outline hulls first.

## Open-world rework (Fri Dec 11, night)
Fallback tag: `v2-3d-topdown` (the top-down 3D build, fully playable).

Done (commit 1475df7 + follow-ups):
- One 6000x6000 world (`world/terrain.ts`, `world/openworld.ts`): crater cave SW with a rock gate, forest, highlands plateau, village clearing, lake, mountain rim, roaming packs. Sky + PMREM IBL, chunked instancing.
- Chapters instead of zone loads (`game/game.ts`, `data/world.ts`).
- Third-person spring-arm camera + pointer lock, V first person (`core/camera.ts`, `core/input.ts`).
- 3D player physics: gravity, jump/double jump, sprint, cliff blocking, flight from stage 3.
- Humanoid jelly form for stages 3-4 (`meshes/humanoid.ts`), transformation cutscene.
- Killable mobs (bosses still need the gulp), damage numbers, faster mobs with lunges and flanking, aimed skills, punch combo, Big Gulp on R.
- Main menu, pause menu, settings in localStorage (`ui/menu.ts`). Crosshair, compass.

Known: headless SwiftShader runs ~10 FPS in the forest; real-GPU FPS must be checked on the team laptop (Low setting = no shadows/bloom).
Next: full playthrough green, model/village refinement pass, wind/flap audio, BRIEF.md + screenshots.
