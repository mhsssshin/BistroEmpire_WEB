// Typed one-way pub/sub (ARCHITECTURE §1): the sim emits, ui/app/audio listen. Listeners are called synchronously in
// subscription order; a throwing listener is reported and does not stop the others.
export class EventBus<Events extends { [K in keyof Events]: unknown }> {
  private map = new Map<keyof Events, Set<(p: never) => void>>();

  on<K extends keyof Events>(type: K, fn: (payload: Events[K]) => void): () => void {
    let set = this.map.get(type);
    if (!set) this.map.set(type, (set = new Set()));
    set.add(fn as (p: never) => void);
    return () => { set?.delete(fn as (p: never) => void); };
  }

  emit<K extends keyof Events>(type: K, payload: Events[K]): void {
    const set = this.map.get(type);
    if (!set) return;
    for (const fn of [...set]) {
      try { (fn as (p: Events[K]) => void)(payload); } catch (e) { console.error('EventBus listener failed', String(type), e); }
    }
  }

  clear(): void { this.map.clear(); }
}
