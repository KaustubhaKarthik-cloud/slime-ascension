/** Keyboard: held keys for movement, press handlers for actions. */
export class Input {
  private down = new Set<string>();
  private handlers = new Map<string, () => void>();

  constructor() {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.down.add(e.code);
      const h = this.handlers.get(e.code);
      if (h) { e.preventDefault(); h(); }
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => this.down.clear());
  }

  /** Bind one or more key codes (e.g. 'Space', 'KeyJ') to an action. Rebinding replaces. */
  on(codes: string[], fn: () => void): void {
    for (const c of codes) this.handlers.set(c, fn);
  }

  isDown(...codes: string[]): boolean {
    for (const c of codes) if (this.down.has(c)) return true;
    return false;
  }

  private ax = { x: 0, y: 0 };

  /** Movement axis. Reuses one object: no per-frame allocation. */
  axis(): { x: number; y: number } {
    this.ax.x = (this.isDown('KeyD', 'ArrowRight') ? 1 : 0) - (this.isDown('KeyA', 'ArrowLeft') ? 1 : 0);
    this.ax.y = (this.isDown('KeyS', 'ArrowDown') ? 1 : 0) - (this.isDown('KeyW', 'ArrowUp') ? 1 : 0);
    return this.ax;
  }
}
