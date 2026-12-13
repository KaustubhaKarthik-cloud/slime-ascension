# Slime Ascension

**Team T1 · Game Jam Hyderabad 2026 · Theme: SMALL BEGINNINGS**

**Play it now: https://slime-ascension.hiyash04.workers.dev** (runs in the browser, nothing to install)

You start as the weakest monster alive: a tiny slime in a sealed cave. Gulp monsters to steal their powers, wake the Old Dragon, name wild goblins who join you, grow a campfire into a town, and defend it from a human army as a True Demon Lord. It all starts with one herb.

> **1 herb → first power → first name → a village → a Demon Lord**

![Gameplay: gulping a frog, the Old Dragon, flight, a boss fight and the awakening](docs/media/gameplay.webp)

[Watch the same clip as an MP4](docs/media/gameplay.mp4)

## Screenshots

| | |
|---|---|
| ![The Old Dragon asleep on its pillar](docs/screenshots/3d-cave-dragon.png) | ![Gulping a weakened cave frog](docs/screenshots/3d-gulp.png) |
| The Old Dragon asleep beyond the barrier | A weakened cave frog, ready to gulp |
| ![The mountain over the Sealed Cave](docs/screenshots/3d-world-mountain.png) | ![The Demon Lord in flight](docs/screenshots/3d-demonlord.png) |
| The mountain that stands over the cave | The Demon Lord takes wing |
| ![A boss attack warned on the ground](docs/screenshots/3d-boss.png) | ![Dusk over the village](docs/screenshots/3d-dusk.png) |
| Boss attacks are warned: step out of the circle | Dusk: the army arrives at Dewdrop |

![The awakening](docs/screenshots/3d-awakening.png)

## Play it

You need [Node.js](https://nodejs.org).

```bash
git clone https://github.com/KaustubhaKarthik-cloud/slime-ascension.git
cd slime-ascension/slime3d
npm install
npm run dev
```

Open the address it prints in Chrome or Edge, and click the game to capture the mouse. A dedicated graphics card is recommended.

## Controls

| Input | Action |
|---|---|
| WASD | Move (Shift to sprint) |
| Mouse / arrow keys | Look |
| Mouse wheel | Zoom in / out |
| Left click / J | Attack: body bump, a selected power, or a punch combo |
| Right click / E / K | Gulp a weakened monster or an item |
| Q / L | Name a creature |
| Space | Jump. Double-tap to fly (Demon Lord forms); Space / Ctrl to rise and fall |
| 1 to 4 | Select a power |
| R | Big Gulp (finale) |
| V | First or third person |
| Esc / P | Pause |

## What is in it

- **Three chapters**, each playable from Chapter Select: The Sealed Cave, The World Above, and Demon Lord at Dusk.
- **Four forms**, from a sleepy slime to a winged Demon Lord.
- **Steal powers** by gulping: Water Blade, Chain Snare, Fire Breath and Lightning Strike.
- **One seamless island** with a cave under a mountain, forest, highlands, a lake and a village that builds itself.

Built with Three.js, TypeScript and Vite. No game engine.

## Credits and AI disclosure

Character, creature and nature models are by [Quaternius](https://quaternius.com) and [Kay Lousberg](https://kaylousberg.itch.io); the frog, the wolves, the slime and the world are built in our own code. The sleeping Old Dragon model was generated with Tripo, an AI 3D generator. We used Claude (Anthropic) through Claude Code as a coding assistant.

Full asset list, licences and design notes: [docs/BRIEF.md](docs/BRIEF.md).

---

The game is in [`slime3d/`](slime3d). The files at the repository root are our earlier 2D prototype.
