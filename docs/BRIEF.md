# Slime to Demon Lord

**Team T1 · Game Jam Hyderabad 2026 · Theme: SMALL BEGINNINGS**

> Start as nothing. Eat to grow. End as a legend.

A third-person 3D action game in the browser. You start as the weakest creature alive, a tiny slime in a sealed cave. You eat monsters to steal their powers, name creatures to build an army and a village, and evolve into a winged Demon Lord who swallows a whole army. A full run takes about 8 minutes; the Chapter Select jumps straight to any chapter.

![The Old Dragon in the Sealed Cave](screenshots/3d-cave-dragon.png)

## Team and roles

| Name | Role |
|---|---|
| _(fill in)_ | Design, direction, playtesting |
| _(fill in)_ | Development (TypeScript / Three.js) |
| _(fill in)_ | Art direction, presentation |

## Overview

- **Genre:** third-person action with growth and evolution, in one seamless open world.
- **Platform:** desktop browser (Chrome or Edge), keyboard and mouse.
- **Core loop:** move → weaken → **gulp** → gain a power → grow. Then **name** → **evolve** → **defend**.
- **Why play it:**
  - You can see your power grow minute by minute.
  - Every monster is a power you can steal.
  - Your followers and village grow because of you.
  - The slime that ate one herb ends the game flying over the world as a Demon Lord.

## The theme: small beginnings

Each big thing in the game grows from a small one, and you play that growth instead of reading it:

> **1 herb → first stolen power → first named follower → a village → Demon Lord**

- **The opening is deliberately tiny:**
  - A palm-sized slime in a pitch-dark cave.
  - One glowing herb.
  - One line from The Voice.
- **Everything grows from that start:**
  - Your body, through four evolutions.
  - The camera, which pulls back as you grow.
  - Your followers.
  - The village: campfire, then camp, then village, then town.
  - The size of your fights: one frog at the start, an army at the end.
- **Leaving the cave is the turning point:** the dragon names you, the rock gate crumbles, and you walk out of the dark. The camera rises over the whole world above.
- **The ending replays your own chain:** your first power, your first name and your total mana.

| Stage | How you reach it | How it feels |
|---|---|---|
| Slime | The start | Tiny and fragile. A lizard is a threat. |
| Named Slime | The Old Dragon names you | Chosen. Double jump. |
| Demon Lord Seed | 800 lifetime mana | A young figure with pale blue hair, a black and gold coat, one arm of slime, and wings. Flight. |
| True Demon Lord | 30 souls from the army | Fur collar, longer coat, great wings. Big Gulp. |

## Gameplay and controls

| Input | Action |
|---|---|
| WASD | Move (Shift to sprint) |
| Mouse | Look (click the game to capture the mouse) |
| Mouse wheel | Zoom in / out |
| Left click / J | Attack: body bump, a selected skill, or a punch combo in the evolved forms |
| Right click / E / K | Gulp a weakened monster or an item |
| Q / L | Name a creature (goblin 50 mana, ogre 200) |
| Space | Jump (double jump once named). Double-tap Space to fly (Demon Lord forms); Space / Ctrl to rise and fall |
| 1 to 4 | Select a skill |
| R | Big Gulp (finale) |
| V | Switch between first and third person |
| Esc / P | Pause menu: settings, controls, quit |

- **Gulping:** a monster at 30% HP or less is weakened and can be gulped.
  - The first gulp of a species steals its power. Later gulps give mana and heal you.
  - Any monster can also simply be killed for mana.
- **Stolen powers:**

  | Power | Taken from |
  |---|---|
  | Water Blade | Cave frog |
  | Chain Snare | Cave imp |
  | Fire Breath | Flame wolf |
  | Lightning Strike | Storm wisp |

- **Followers:** each named creature follows you and fights. Every name grows the village.
- **Bosses:** the flame wolf alpha, the storm wisp and the army's captain each have a big attack that is warned on the ground first. Step out of the circle to avoid it.
- **Finding your way:** a column of golden light marks the current objective, alongside the compass.
- **Death:** there is no game over. You reform at the village and lose 10% of your mana.
- **Chapters:**
  1. **The Sealed Cave:** eat three items, steal Water Blade, wake the Old Dragon.
  2. **The World Above:** gulp the flame wolf alpha, name goblins, found the village, take the highlands' storm power, reach the Seed form.
  3. **Demon Lord at Dusk:** the human army marches on your village under a blood-red sky. Survive, awaken, and Big Gulp the final wave.

## Development

- **Stack:** Three.js (WebGL 2), TypeScript (strict) and Vite. No game engine.
- **World:** one seamless heightfield, 7,500 × 7,500 world units, generated from seeded noise. It holds:
  - the crater cave with a real rock roof and stalactites, under a snow-capped mountain you can fly over
  - forest, highlands, a lake and the village
- **Rendering:**
  - Sky-based image lighting and a soft-shadowed sun that follows the player.
  - Lighting that blends from daylight to cave darkness, where the slime's own glow is the key light.
  - HDR bloom, then a dark-fantasy colour grade and vignette.
  - Chunked GPU instancing for thousands of trees, rocks and grass.
  - Quality setting with an automatic low-quality fallback.
- **Characters:**
  - The slime, the cave frog and the flame wolves are built entirely in our own code.
  - The Demon Lord, goblins, ogre, imps and soldiers are rigged models on one shared skeleton, recoloured and dressed in-engine, sharing one animation library.
  - The Old Dragon is an AI-generated model; its breathing, eyes and head movement are added in code.
  - Flying and landing poses are authored in code on top of the animations.
- **Game feel:**
  - Trauma camera shake and hit-stop.
  - Damage numbers and particle bursts.
  - Slow motion and a shockwave when you steal a new power.
- **Audio:** every sound and the adaptive music are synthesised at runtime with WebAudio.
- **Structure:**
  - Systems talk through one event bus.
  - Content lives in data tables (enemies, zones, Voice lines, tuning).

**Run:** `cd slime3d`, `npm install`, `npm run dev`.
**Build:** `npm run build`, which outputs to `slime3d/dist/`; serve that folder with any web server.

## External resources

Most third-party assets are CC0 (public domain); the exceptions are marked. We credit all of them, here and in the in-game Credits:

| Asset | Author | Used for | Licence |
|---|---|---|---|
| Ultimate Monsters | Quaternius (quaternius.com) | Storm wisp (fallback models for the rest); the cave frog and flame wolves are built in our own code | CC0 |
| Sleeping dragon model | Generated by the team with Tripo, an AI 3D generator | The Old Dragon (mesh reduced and texture resized by us) | Tripo's terms for the team's plan |
| Ultimate Stylized Nature | Quaternius | Forest trees, dead trees, bushes | CC0 |
| Universal Base Characters (free) | Quaternius | Demon Lord body, hair (restyled: light-blue hair, cyan eyes, jelly arm) | CC0 |
| Universal Animation Library (free) | Quaternius | Demon Lord animations (idle, jog, sprint, punches, spell, jump, flight) | CC0 |
| Modular Character Outfits – Fantasy (free) | Quaternius | Demon Lord outfit (Ranger parts, recoloured black and gold); soldier, captain and ogre gear (recoloured) | CC0 |
| Bestiary – Dungeon Monsters Kit (free) | Quaternius | Imp (cave imp, soldiers' mace) and Puglin (goblins) | Quaternius Asset License (QAL) v1.0: free in games, no credit required; not redistributable as standalone assets |
| Characters – Fantasy Races Kit (free) | Quaternius | Orc (the ogre) | Quaternius Asset License (QAL) v1.0: free in games, no credit required; not redistributable as standalone assets |
| KayKit Adventurers 2.0 (free) | Kay Lousberg (kaylousberg.itch.io) | Fallback Demon Lord body, shared character animations | CC0 |
| KayKit Skeletons 1.1 (free) | Kay Lousberg | Fallback soldiers and captain | CC0 |
| Three.js | three.js authors | Rendering library | MIT |

Everything else is made in code: the slime, terrain, cave, sky, effects, UI, sounds and music.

## AI disclosure

We used **Claude (Anthropic), through Claude Code**, as a coding assistant. It helped with:
- implementation, refactoring and debugging of the TypeScript and Three.js code
- shader snippets
- headless test scripts
- drafting this document

The game concept, design decisions, art direction and asset choices were made by the team, and we reviewed and playtested every change. One 3D model is AI-generated: the sleeping Old Dragon, made with Tripo. No AI-generated images, music or voice are used.

## Build status

- **Complete and playable** from the main menu to the ending, with Chapter Select.
- **Tested:** strict TypeScript build passes; scripted headless playthroughs check every chapter.
- **Best experience:** a desktop browser with a dedicated GPU, using the High quality setting. The Low setting turns off shadows and post effects for integrated graphics.
- **Known limitations:**
  - Keyboard and mouse only; no gamepad.
  - The first load fetches about 30 MB of models.

## Screenshots

![The Old Dragon sleeping beyond the barrier](screenshots/3d-cave-dragon.png)
![Gulping a weakened cave frog](screenshots/3d-gulp.png)
![The World Above and the mountain over the cave](screenshots/3d-world-mountain.png)
![The Demon Lord in flight](screenshots/3d-demonlord.png)
![A boss attack, warned on the ground](screenshots/3d-boss.png)
![Dusk: defending Dewdrop](screenshots/3d-dusk.png)
![The awakening](screenshots/3d-awakening.png)
