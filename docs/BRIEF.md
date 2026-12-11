# Slime to Demon Lord

**Team T1 · Game Jam Hyderabad 2026 · Theme: SMALL BEGINNINGS**

A top-down 2D action game for the browser. You start as the weakest monster alive, a tiny slime in a sealed cave, and you leave as a True Demon Lord. A full run takes 6 to 8 minutes.

![Start screen](screenshots/01-start.png)

## What the game is

Your first meal is one glowing herb, and The Voice says *"A small beginning."* From there you gulp weakened monsters to steal their skills. You spend mana to give wild goblins names, and each name turns one into a loyal follower. Your village grows from a campfire into a town, and when a human army attacks at dusk, the slime that once ate a herb swallows the whole army in one Big Gulp.

The core loop is **move, weaken, gulp, grow**, and then **name, evolve, defend**.

The game has four evolutions, and each one changes how the slime feels to play:

| Stage | How you get it | How it should feel |
|---|---|---|
| Slime | The start | Tiny, cute, harmless. You feel small. |
| Named Slime | The Old Dragon names you | A leaf sprout appears. You feel chosen. |
| Demon Lord Seed | 800 lifetime mana | Bigger, with a dark aura and 15% more speed. You feel dangerous. |
| True Demon Lord | 30 souls from the army | Wings, a crown, gold light and Big Gulp. You feel like a legend. |

![Named Slime](screenshots/07-named.png)

## How to play

| Key | Action |
|---|---|
| WASD / Arrow keys | Move |
| Space / J | Attack with the selected skill. Before you own any skill, this is a body bump. |
| E / K | Gulp a weakened monster or an item |
| Q / L | Name a wild monster (goblin 50 mana, ogre 200) |
| 1 to 4 | Select a skill |
| P / Esc | Pause |
| R | Play again (on the ending screen) |

**Gulping.** A monster at 30% HP or less is weakened: it flashes white and moves at half speed. Gulpable monsters never drop below 1 HP, so you can't lose a skill by hitting too hard. Gulping a species for the first time grants its skill. Gulping it again gives mana and heals 8 HP. Herbs and crystals can be gulped at any time for mana.

**Skills.** Each skill comes from gulping one monster:

| Skill | Gulp this | What it does |
|---|---|---|
| Water Blade | Cave lizard | A fast blade that flies straight ahead |
| Sticky Thread | Cave spider | A cone that slows enemies by 45% |
| Fire Breath | Flame wolf | A short cone of heavy damage |
| Lightning Strike | Storm eagle | Hits the nearest enemy, with a long cooldown |
| Big Gulp | (the finale) | Unlocked at the Awakening. Swallows everything on screen. |

**Followers.** Each named monster follows you and shoots the nearest enemy. You can lead up to 5. Your village grows with every name: a camp, then a village, then a town.

**Death.** There is no game over. The slime pops into droplets and reforms at the village (or at the cave entrance in Zone 1), losing 10% of its current mana. Followers, souls and wave progress are kept.

**The zones:**
1. **The Sealed Cave** (under 2 minutes). Gulp 3 items, gulp a cave lizard for Water Blade, then wake the Old Dragon behind the barrier to receive your name.
2. **The Goblin Forest** (3 to 4 minutes). Gulp the wolf pack leader and name 3 goblins to found the village. Then go to the orange highlands corner, gulp the storm eagle, name the ogre and reach 800 lifetime mana.
3. **The Defence of Dewdrop** (about 2 minutes). Survive two waves of soldiers and a captain, which gives you 30 souls. That triggers the Awakening, and wave 3 is yours to delete with Big Gulp.

![The village grows](screenshots/09-village.png)

## The theme: small beginnings

Each big thing in the game starts from a small one:

> **1 herb → first skill → first named goblin → village → Demon Lord**

The ending screen shows this chain from your own run: the skill you gulped first, the goblin you named first, and the total mana you gathered. The opening is deliberately small: a 14-pixel slime in a dark cave, one herb, one line from The Voice. The slime's size, its colours, the village and The Voice's tone all grow from that start, so by the finale the slime that ate a herb is standing in a town it built.

![The Awakening](screenshots/17-wave3.png)
![Big Gulp](screenshots/18-biggulp.png)
![The ending chain](screenshots/19-end.png)

## How it is made

- Built with Phaser 3, TypeScript and Vite, using arcade physics at 960x640.
- **No external assets.** Every slime, monster, tree, hut and effect is drawn in code with Phaser Graphics and baked into textures once at boot. Every sound is a WebAudio synth bleep.
- Content lives in data tables: enemies, zones, Voice lines and the frozen tuning in `src/config.ts`. Systems talk to each other through one event bus.

**Run:** `npm install`, then `npm run dev`. **Build:** `npm run build`, which outputs to `dist/` and runs from any folder.
