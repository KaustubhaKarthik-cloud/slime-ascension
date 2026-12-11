/** Minimal event bus. Systems only talk to each other through this. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Fn = (...args: any[]) => void;

export class Bus {
  private map = new Map<string, Fn[]>();

  on(ev: string, fn: Fn): void {
    const l = this.map.get(ev);
    if (l) l.push(fn);
    else this.map.set(ev, [fn]);
  }

  emit(ev: string, ...args: unknown[]): void {
    const l = this.map.get(ev);
    if (l) for (const fn of [...l]) fn(...args);
  }

  clear(): void {
    this.map.clear();
  }
}
