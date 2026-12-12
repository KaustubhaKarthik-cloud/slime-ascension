/**
 * Each boss has one big attack that is warned on the ground first, so it can be dodged:
 * the alpha wolf bursts into flame, the storm wisp calls lightning onto you, the captain
 * slams the earth. Regular swings are unchanged (game/enemies.ts).
 */
import * as THREE from 'three';
import { ENEMIES } from '../config';
import { ground } from '../world/terrain';
import { sfx } from '../systems/audio';
import type { Species } from '../data/enemies';
import type { Enemy } from './enemies';
import type { Vfx } from './vfx';
import type { Ctx } from './ctx';

interface Move { radius: number; windup: number; every: number; range: number; color: number; onPlayer: boolean }

const MOVES: Partial<Record<Species, Move>> = {
  packLeader: { radius: 140, windup: 1100, every: 6000, range: 330, color: 0xff6a18, onPlayer: false },
  stormEagle: { radius: 65, windup: 950, every: 4500, range: 460, color: 0xfff06a, onPlayer: true },
  captain: { radius: 120, windup: 1000, every: 5500, range: 300, color: 0xff3048, onPlayer: false },
};

interface Cast { e: Enemy; move: Move; t: number; x: number; y: number; mark: THREE.Group; fill: THREE.Mesh }

const RING = new THREE.RingGeometry(0.92, 1, 56).rotateX(-Math.PI / 2);
const DISC = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);

export class Specials {
  readonly group = new THREE.Group();
  private readonly wait = new WeakMap<Enemy, number>();
  private casts: Cast[] = [];

  constructor(private c: Ctx, private vfx: Vfx) {}

  update(dt: number): void {
    const { player, enemies } = this.c;
    for (const e of enemies.list) {
      const move = MOVES[e.species];
      if (!move || !e.active || e.captured || e.dying > 0) continue;
      const near = !player.dead && Math.hypot(player.x - e.x, player.y - e.y) < move.range;
      if (!near) continue;
      const left = (this.wait.get(e) ?? 2200) - dt;
      this.wait.set(e, left);
      if (left > 0) continue;
      this.wait.set(e, move.every);
      this.start(e, move);
    }
    for (let i = this.casts.length - 1; i >= 0; i--) {
      const k = this.casts[i];
      // Killed or gulped mid-cast: the attack fizzles.
      const gone = !k.e.active || k.e.captured || k.e.dying > 0;
      k.t += dt;
      const p = Math.min(1, k.t / k.move.windup);
      k.fill.scale.setScalar(Math.max(0.01, k.move.radius * p));
      (k.fill.material as THREE.MeshBasicMaterial).opacity = 0.08 + 0.2 * p;
      if (!gone && p < 1) continue;
      if (!gone) this.strike(k);
      this.group.remove(k.mark);
      k.mark.traverse((o) => { if ((o as THREE.Mesh).isMesh) ((o as THREE.Mesh).material as THREE.Material).dispose(); });
      this.casts.splice(i, 1);
    }
  }

  private start(e: Enemy, move: Move): void {
    const { player } = this.c;
    const x = move.onPlayer ? player.x : e.x;
    const y = move.onPlayer ? player.y : e.y;
    const paint = (opacity: number): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({
      color: new THREE.Color(move.color).multiplyScalar(0.9), transparent: true, opacity, depthWrite: false,
      toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4,
    });
    const mark = new THREE.Group();
    const ring = new THREE.Mesh(RING, paint(0.75));
    ring.scale.setScalar(move.radius);
    const fill = new THREE.Mesh(DISC, paint(0.08));
    mark.add(ring, fill);
    mark.position.set(x, ground(x, y) + 7, y);
    this.group.add(mark);
    this.casts.push({ e, move, t: 0, x, y, mark, fill });
    // The body telegraphs too.
    e.cooldown = Math.max(e.cooldown, move.windup + 500);
    e.rig.model?.play('attack', 0.8);
    e.rig.act?.('attack');
    sfx.windup();
  }

  private strike(k: Cast): void {
    const { player, fx } = this.c;
    const { x, y, move } = k;
    fx.ring(x, y, move.color, move.radius * 1.25, 420, 2.4);
    fx.shake(0.5);
    if (k.e.species === 'stormEagle') {
      this.vfx.lightning(x, y);
      fx.flash('#fff6c0', 110, 0.3);
      sfx.lightning();
    } else {
      const flame = k.e.species === 'packLeader';
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        fx.burst(x + Math.cos(a) * move.radius * 0.65, y + Math.sin(a) * move.radius * 0.65,
          flame ? 0xff7a1e : 0xc9b08a, 5, flame ? 90 : 160, 600, flame ? 4 : 3, 6, flame ? 2.2 : 1.1, flame ? -0.05 : 0.25);
      }
      sfx.bigGulpBoom();
    }
    const onGround = Math.abs(player.h - ground(player.x, player.y)) < 60;
    if (!player.dead && onGround && Math.hypot(player.x - x, player.y - y) < move.radius + player.radius * 0.5) {
      player.hurt(Math.round(ENEMIES[k.e.species].damage * 1.3), k.e.species);
    }
  }
}
