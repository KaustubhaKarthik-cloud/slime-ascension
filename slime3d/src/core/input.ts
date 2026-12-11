/** Keyboard + mouse. Held keys for movement, press handlers for actions, pointer-lock mouse look. */
export class Input {
  private down = new Set<string>();
  private handlers = new Map<string, () => void>();
  /** Accumulated mouse movement since the last take(). */
  private mdx = 0;
  private mdy = 0;
  /** Only route game keys while true (menus open = false). */
  enabled = true;
  onLockChange: (locked: boolean) => void = () => undefined;
  private lastTap = new Map<string, number>();
  onDoubleTap: (code: string) => void = () => undefined;

  constructor(private canvas: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Tab' || e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
      if (e.repeat) return;
      this.down.add(e.code);
      const now = performance.now();
      if (now - (this.lastTap.get(e.code) ?? 0) < 300 && this.enabled) this.onDoubleTap(e.code);
      this.lastTap.set(e.code, now);
      const h = this.handlers.get(e.code);
      if (h && (this.enabled || e.code === 'Escape')) { e.preventDefault(); h(); }
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => this.down.clear());
    window.addEventListener('mousedown', (e) => {
      if (!this.locked) return;
      const code = e.button === 0 ? 'Mouse0' : e.button === 2 ? 'Mouse2' : 'Mouse1';
      this.down.add(code);
      this.handlers.get(code)?.();
    });
    window.addEventListener('mouseup', (e) => this.down.delete(e.button === 0 ? 'Mouse0' : e.button === 2 ? 'Mouse2' : 'Mouse1'));
    window.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.mdx += e.movementX;
      this.mdy += e.movementY;
    });
    document.addEventListener('pointerlockchange', () => this.onLockChange(this.locked));
  }

  get locked(): boolean { return document.pointerLockElement === this.canvas; }

  lock(): void {
    if (this.locked) return;
    try {
      const p = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      p?.catch?.(() => undefined);
    } catch { /* headless / unsupported: keyboard still works */ }
  }

  unlock(): void { if (this.locked) document.exitPointerLock(); }

  /** Bind key codes (e.g. 'Space', 'KeyJ', 'Mouse0') to an action. Rebinding replaces. */
  on(codes: string[], fn: () => void): void {
    for (const c of codes) this.handlers.set(c, fn);
  }

  isDown(...codes: string[]): boolean {
    if (!this.enabled) return false;
    for (const c of codes) if (this.down.has(c)) return true;
    return false;
  }

  /** Mouse delta since last call. Reuses one object. */
  private md = { x: 0, y: 0 };
  takeMouse(): { x: number; y: number } {
    this.md.x = this.mdx;
    this.md.y = this.mdy;
    this.mdx = 0;
    this.mdy = 0;
    return this.md;
  }

  private ax = { x: 0, y: 0 };
  /** x = strafe right, y = forward. */
  axis(): { x: number; y: number } {
    this.ax.x = (this.isDown('KeyD', 'ArrowRight') ? 1 : 0) - (this.isDown('KeyA', 'ArrowLeft') ? 1 : 0);
    this.ax.y = (this.isDown('KeyW', 'ArrowUp') ? 1 : 0) - (this.isDown('KeyS', 'ArrowDown') ? 1 : 0);
    return this.ax;
  }
}
