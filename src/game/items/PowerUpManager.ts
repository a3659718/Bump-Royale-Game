import { GAME } from '../../config/game.config';
import { ITEMS, ITEM_TYPES } from '../../config/items.config';
import type { ItemType } from '../../types/game';
import type { Rng } from '../../utils/rng';
import type { Fighter } from '../entities/Fighter';
import type { GameEventMap } from '../events/events';
import type { ArenaManager } from '../systems/ArenaManager';

const INSTANT_EFFECTS = ['speed', 'giant', 'shrink', 'shield', 'superDash', 'spring'] as const;
type InstantEffect = (typeof INSTANT_EFFECTS)[number];
const isInstantEffect = (t: ItemType): t is InstantEffect =>
  (INSTANT_EFFECTS as readonly string[]).includes(t);

type Emit = <K extends keyof GameEventMap>(type: K, payload: GameEventMap[K]) => void;

export interface FieldItem {
  id: number;
  type: ItemType;
  x: number;
  y: number;
  expiresAt: number;
}

/**
 * Spawns, expires and hands out power-ups. Items only spawn on solid, static,
 * non-threatened ground inside the (future) safe zone, and are removed if the
 * ground under them disappears.
 */
export class PowerUpManager {
  readonly items: FieldItem[] = [];
  private nextId = 1;
  private nextSpawnAt: number;
  private readonly interval: number;

  constructor(
    private readonly rng: Rng,
    private readonly enabled: boolean,
    spawnMultiplier = 1,
  ) {
    this.interval = GAME.ITEM_SPAWN_INTERVAL / Math.max(0.25, spawnMultiplier);
    this.nextSpawnAt = GAME.ITEM_FIRST_SPAWN;
  }

  update(t: number, arena: ArenaManager, fighters: readonly Fighter[], emit: Emit): void {
    if (!this.enabled) return;
    const safeR = arena.safeRadiusAt(t);

    // Expire items whose time is up or whose ground vanished.
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i] as FieldItem;
      if (t >= it.expiresAt || !arena.isSolid(it.x, it.y, safeR)) {
        this.items.splice(i, 1);
        emit('ITEM_EXPIRED', { itemId: it.id });
      }
    }

    if (t >= this.nextSpawnAt) {
      this.nextSpawnAt = t + this.interval;
      if (this.items.length < GAME.ITEM_MAX_ON_FIELD) this.spawn(t, arena, emit);
    }

    // Pickups.
    for (const f of fighters) {
      if (!f.canAct || f.airborne) continue;
      for (let i = this.items.length - 1; i >= 0; i--) {
        const it = this.items[i] as FieldItem;
        const r = f.radius + GAME.ITEM_PICKUP_RADIUS * 0.5;
        if ((f.pos.x - it.x) ** 2 + (f.pos.y - it.y) ** 2 > r * r) continue;
        this.items.splice(i, 1);
        this.give(f, it.type);
        emit('ITEM_COLLECTED', { itemId: it.id, type: it.type, byId: f.id, x: it.x, y: it.y });
      }
    }
  }

  spawn(t: number, arena: ArenaManager, emit: Emit, forcedType?: ItemType): FieldItem | null {
    const p = arena.randomSafePoint(t, arena.def.itemSpawnRadius, 4);
    if (!p) return null;
    if (this.items.some((it) => (it.x - p.x) ** 2 + (it.y - p.y) ** 2 < 60 * 60)) return null;
    const type = forcedType ?? this.rng.weighted(ITEM_TYPES, (k) => ITEMS[k].weight);
    const item: FieldItem = { id: this.nextId++, type, x: p.x, y: p.y, expiresAt: t + GAME.ITEM_LIFETIME };
    this.items.push(item);
    emit('ITEM_SPAWNED', { itemId: item.id, type, x: p.x, y: p.y });
    return item;
  }

  /** Instant items apply immediately (refreshing, never stacking); manual items go to the slot. */
  give(f: Fighter, type: ItemType): void {
    f.itemsCollected++;
    const def = ITEMS[type];
    if (def.activation === 'instant' && isInstantEffect(type)) {
      f.addEffect(type, def.duration);
    } else {
      f.heldItem = type; // replaces any previously held item
    }
  }
}
