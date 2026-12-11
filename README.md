# Slime to Demon Lord

**Team T1 · Game Jam Hyderabad 2026 · Theme: SMALL BEGINNINGS**

You start as the weakest monster alive: a tiny slime in a sealed cave. Gulp monsters to steal their skills, spend mana to name wild goblins who join you, grow a campfire into a town, defend it from a human army, and awaken as a True Demon Lord. It all starts with one herb.

> **1 herb → first skill → first named goblin → village → Demon Lord**

![Start](docs/screenshots/01-start.png)
![The village grows](docs/screenshots/09-village.png)
![Big Gulp](docs/screenshots/18-biggulp.png)
![The small beginning chain](docs/screenshots/19-end.png)

## Controls

| Key | Action |
|---|---|
| WASD / Arrows | Move |
| Space / J | Attack with the selected skill (body bump before your first skill) |
| E / K | Gulp a weakened monster or an item |
| Q / L | Name a wild monster |
| 1 to 4 | Select skill |
| P / Esc | Pause |
| R | Play again (ending screen) |

## Run

```bash
npm install
npm run dev      # play at the URL Vite prints
npm run build    # static build in dist/, runs from any folder
```

Phaser 3 + TypeScript + Vite. No external assets: all art is drawn in code and all sound is synthesized with WebAudio. See [docs/BRIEF.md](docs/BRIEF.md).
