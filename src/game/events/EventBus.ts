/**
 * Minimal type-safe event bus. Every `on` returns an unsubscribe function; owners
 * (scenes, managers) must call it – or `clear()` – when they are destroyed.
 */
export type Listener<P> = (payload: P) => void;

export class EventBus<EventMap extends { [K in keyof EventMap]: unknown }> {
  private listeners = new Map<keyof EventMap, Set<Listener<never>>>();

  on<K extends keyof EventMap>(type: K, listener: Listener<EventMap[K]>): () => void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(listener as Listener<never>);
    return () => this.off(type, listener);
  }

  once<K extends keyof EventMap>(type: K, listener: Listener<EventMap[K]>): () => void {
    const off = this.on(type, (p) => {
      off();
      listener(p);
    });
    return off;
  }

  off<K extends keyof EventMap>(type: K, listener: Listener<EventMap[K]>): void {
    const set = this.listeners.get(type);
    if (!set) return;
    set.delete(listener as Listener<never>);
    if (set.size === 0) this.listeners.delete(type);
  }

  emit<K extends keyof EventMap>(type: K, payload: EventMap[K]): void {
    const set = this.listeners.get(type);
    if (!set) return;
    // Copy so listeners may unsubscribe during dispatch.
    for (const l of [...set]) {
      try {
        (l as Listener<EventMap[K]>)(payload);
      } catch (err) {
        console.error(`[EventBus] listener for ${String(type)} threw`, err);
      }
    }
  }

  listenerCount(type?: keyof EventMap): number {
    if (type !== undefined) return this.listeners.get(type)?.size ?? 0;
    let n = 0;
    for (const s of this.listeners.values()) n += s.size;
    return n;
  }

  clear(): void {
    this.listeners.clear();
  }
}
