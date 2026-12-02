import { GAME } from '../../config/game.config';
import { GRID_SIZE, TILE_SIZE, type HazardConfig, type MapDef } from '../../config/maps.config';
import type { RuleModifiers, ShrinkSpeed } from '../../types/game';
import type { Rng } from '../../utils/rng';
import type { Vec2 } from '../../utils/vec';
import type { GameEventMap } from '../events/events';
import { buildTileGrid, tileCenter, tileCoord, tileIndex, type TileGrid } from '../maps/MapFactory';

export const HoleKind = { None: 0, Hole: 1, Lava: 2 } as const;
export type HoleKind = (typeof HoleKind)[keyof typeof HoleKind];

export interface Platform {
  /** Centre position. */
  x: number;
  y: number;
  /** Movement this tick (fighters standing on it are carried). */
  dx: number;
  dy: number;
  w: number;
  h: number;
  angle0: number;
}

export interface Obstacle {
  kind: 'bumper' | 'block';
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

export interface IceZone {
  x: number;
  y: number;
  r: number;
  until: number;
}

export interface WindZone {
  x: number;
  y: number;
  w: number;
  h: number;
  fx: number;
  fy: number;
}

export interface Belt {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Unit direction of travel (before reversals). */
  dx: number;
  dy: number;
}

export type GroundInfo =
  | { solid: true; ice: boolean; platform: Platform | null }
  | { solid: false; cause: 'edge' | 'hole' | 'lava' };

type Emit = <K extends keyof GameEventMap>(type: K, payload: GameEventMap[K]) => void;

/**
 * Owns the battlefield: tile grid, shrinking safe radius, hazards, moving
 * platforms and obstacles. Every "is there ground here?" question is answered
 * here so that gameplay and rendering always agree.
 */
type PlatformHazard = Extract<MapDef['hazards'][number], { kind: 'movingPlatforms' }>;

/** Centre of platform `i` at time `t` (pure, so bots can ask where it will be). */
function platformCentre(
  h: PlatformHazard,
  i: number,
  angle0: number,
  t: number,
  safeR: number,
): { x: number; y: number } {
  const a = angle0 + h.angularSpeed * t;
  // Platforms drift inward as the safe zone shrinks, squeezing everyone together.
  const maxOrbit = Math.max(0, safeR - Math.hypot(h.width, h.height) * 0.38);
  const orbit = Math.min(h.orbitRadius + h.wobble * Math.sin(t * 0.9 + i * 1.7), maxOrbit);
  return { x: Math.cos(a) * orbit, y: Math.sin(a) * orbit };
}

/** Whether a platform centred at (cx, cy) has a tile under (x, y) inside the safe radius. */
function platformCovers(
  x: number,
  y: number,
  cx: number,
  cy: number,
  w: number,
  h: number,
  safeR: number,
): boolean {
  const lx = x - cx;
  const ly = y - cy;
  if (Math.abs(lx) > w / 2 || Math.abs(ly) > h / 2) return false;
  // Platforms are made of tiles too: the tile under the point must be inside the safe radius.
  const tx = cx + (Math.floor((lx + w / 2) / TILE_SIZE) + 0.5) * TILE_SIZE - w / 2;
  const ty = cy + (Math.floor((ly + h / 2) / TILE_SIZE) + 0.5) * TILE_SIZE - h / 2;
  return Math.hypot(tx, ty) <= safeR;
}

export class ArenaManager {
  readonly def: MapDef;
  readonly grid: TileGrid;
  /** Permanently dropped tiles (cracked ice / falling platforms). */
  readonly dropped: Uint8Array;
  /** Time at which a pending hazard on this tile triggers (0 = none). */
  readonly warnAt: Float32Array;
  /** Hole kind to apply when the warning ends. */
  readonly pendingKind: Uint8Array;
  /** Pending: duration of the temporary hole (0 = permanent drop). */
  readonly pendingDuration: Float32Array;
  readonly holeKind: Uint8Array;
  readonly holeUntil: Float32Array;

  readonly fullRadius: number;
  readonly duration: number;
  readonly platforms: Platform[] = [];
  readonly obstacles: Obstacle[] = [];
  readonly iceZones: IceZone[] = [];
  windZones: WindZone[] = [];
  /** Conveyor belts (Candy Factory). Direction = belt.d * conveyorSign. */
  readonly belts: Belt[] = [];
  conveyorSpeed = 0;
  conveyorSign: 1 | -1 = 1;
  /** True during the warning before the belts reverse. */
  conveyorWarning = false;
  /** Ring maps (Donut): radius of the central hole, 0 elsewhere. */
  readonly innerRadius: number;
  windActive = false;
  windWarning = false;
  /** Tilting deck (Pirate Ship): active / warning, which way (+1 = +y side goes down) and how hard. */
  tiltActive = false;
  tiltWarning = false;
  tiltDir: 1 | -1 = 1;
  tiltStrength = 0;
  lowGravity = false;
  lowGravityWarning = false;

  /** Bumped whenever the static tile layer changes – renderer redraws on change. */
  tileVersion = 0;
  private readonly shrinkFactor: number;
  private readonly allIce: boolean;
  private readonly lowGravityAlways: boolean;
  private hazardTimers = new Map<HazardConfig, number>();
  private announcedPhase = 0;
  private startedPhase = 0;

  constructor(
    def: MapDef,
    duration: number,
    shrinkSpeed: ShrinkSpeed,
    modifiers: RuleModifiers,
    private readonly rng: Rng,
  ) {
    this.def = def;
    this.duration = duration;
    this.grid = buildTileGrid(def);
    const n = GRID_SIZE * GRID_SIZE;
    this.dropped = new Uint8Array(n);
    this.warnAt = new Float32Array(n);
    this.pendingKind = new Uint8Array(n);
    this.pendingDuration = new Float32Array(n);
    this.holeKind = new Uint8Array(n);
    this.holeUntil = new Float32Array(n);
    this.shrinkFactor = def.shrink.enabled ? GAME.SHRINK_SPEED_FACTOR[shrinkSpeed] * def.shrink.speed : 0;
    this.allIce = def.friction === 'ice' || modifiers.allIce;
    this.lowGravityAlways = modifiers.lowGravityAlways;

    for (const h of def.hazards) {
      if ('start' in h) this.hazardTimers.set(h, h.start);
      if (h.kind === 'movingPlatforms') {
        for (let i = 0; i < h.count; i++) {
          this.platforms.push({
            x: 0,
            y: 0,
            dx: 0,
            dy: 0,
            w: h.width,
            h: h.height,
            angle0: (i / h.count) * Math.PI * 2 + Math.PI / 4,
          });
        }
      }
      if (h.kind === 'bumpers') {
        for (let i = 0; i < h.count; i++) {
          this.obstacles.push({ kind: 'bumper', x: 0, y: 0, vx: 0, vy: 0, r: h.radius });
        }
      }
      if (h.kind === 'conveyors') {
        for (const b of h.belts) this.belts.push({ ...b });
        this.conveyorSpeed = h.speed;
      }
      if (h.kind === 'movingObstacles') {
        for (const o of h.obstacles)
          this.obstacles.push({ kind: 'block', x: o.ax, y: o.ay, vx: 0, vy: 0, r: o.radius });
      }
    }

    // Full radius = furthest ground (tile corners or platform extents).
    let maxR = 0;
    for (let i = 0; i < this.grid.base.length; i++) {
      if (this.grid.base[i]) maxR = Math.max(maxR, (this.grid.centerDist[i] as number) + TILE_SIZE * 0.71);
    }
    const mp = def.hazards.find((h) => h.kind === 'movingPlatforms');
    if (mp && mp.kind === 'movingPlatforms') {
      maxR = Math.max(maxR, mp.orbitRadius + mp.wobble + Math.hypot(mp.width, mp.height) / 2);
    }
    this.fullRadius = maxR;
    for (let i = 0; i < this.grid.base.length; i++) if (this.grid.base[i]) this.tilesByDistance.push(i);
    this.tilesByDistance.sort(
      (a, b) => (this.grid.centerDist[b] as number) - (this.grid.centerDist[a] as number) || a - b,
    );
    this.innerRadius = def.terrain.kind === 'ring' ? def.terrain.inner : 0;
    this.updateMovers(0, 0);
  }

  /** Conveyor velocity (px/s) of the ground at (x, y), or null when not on a belt. */
  conveyorAt(x: number, y: number): Vec2 | null {
    for (const b of this.belts) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        const v = this.conveyorSpeed * this.conveyorSign;
        return { x: b.dx * v, y: b.dy * v };
      }
    }
    return null;
  }

  /**
   * A point on solid ground to fall back to when in trouble: the middle of the map,
   * or on ring maps (no middle) the middle of the ring at the given angle.
   */
  restPoint(t: number, x: number, y: number): Vec2 {
    if (this.innerRadius <= 0) return { x: 0, y: 0 };
    const outer = Math.min(this.safeRadiusAt(t), this.fullRadius);
    const r = (this.innerRadius + Math.max(this.innerRadius, outer)) / 2;
    const d = Math.hypot(x, y);
    const ux = d > 1 ? x / d : 1;
    const uy = d > 1 ? y / d : 0;
    return { x: ux * r, y: uy * r };
  }

  // ---------------------------------------------------------------- shrink

  /** Safe radius at match time t (seconds since PLAYING started). */
  safeRadiusAt(t: number): number {
    // Tiny memo: bots and systems ask for the same handful of times every tick.
    for (let k = 0; k < 4; k++) if (this.memoT[k] === t) return this.memoR[k] as number;
    const r = this.computeSafeRadius(t);
    this.memoI = (this.memoI + 1) & 3;
    this.memoT[this.memoI] = t;
    this.memoR[this.memoI] = r;
    return r;
  }

  private memoT = new Float64Array([NaN, NaN, NaN, NaN]);
  private memoR = new Float64Array(4);
  private memoI = 0;

  private computeSafeRadius(t: number): number {
    const full = this.fullRadius;
    if (this.shrinkFactor <= 0 && t < this.duration) return full;
    const minF = this.def.shrink.minFraction;
    let fraction: number;
    if (t >= this.duration) {
      // Sudden death: from the last scheduled fraction to zero.
      const last = this.scheduledFraction(this.duration);
      const k = Math.min(1, (t - this.duration) / GAME.SUDDEN_DEATH_DURATION);
      fraction = last * (1 - k);
    } else {
      fraction = Math.max(minF, this.scheduledFraction(t));
    }
    return full * fraction;
  }

  private scheduledFraction(t: number): number {
    const p = t / this.duration;
    const f = this.shrinkFactor;
    const adj = (v: number) => Math.max(this.def.shrink.minFraction, 1 - (1 - v) * f);
    for (const s of GAME.SHRINK_SCHEDULE) {
      if (p <= s.end) {
        if (p < s.start) return adj(s.from);
        const k = s.end > s.start ? (p - s.start) / (s.end - s.start) : 1;
        return adj(s.from + (s.to - s.from) * k);
      }
    }
    const last = GAME.SHRINK_SCHEDULE[GAME.SHRINK_SCHEDULE.length - 1];
    return adj(last ? last.to : 1);
  }

  /** Start time (seconds) of each shrinking phase. */
  shrinkPhaseStarts(): number[] {
    if (this.shrinkFactor <= 0) return [];
    return GAME.SHRINK_SCHEDULE.filter((s) => s.to < s.from).map((s) => s.start * this.duration);
  }

  // ---------------------------------------------------------------- queries

  /** Static tile solid at index (ignores platforms). */
  tileSolid(i: number, safeR: number): boolean {
    return (
      this.grid.base[i] === 1 &&
      this.dropped[i] === 0 &&
      this.holeKind[i] === HoleKind.None &&
      (this.grid.centerDist[i] as number) <= safeR
    );
  }

  platformAt(x: number, y: number, safeR: number): Platform | null {
    for (const p of this.platforms) {
      if (platformCovers(x, y, p.x, p.y, p.w, p.h, safeR)) return p;
    }
    return null;
  }

  /**
   * Like isThreatened, but with moving platforms where they will be at time `at`.
   * Bots use it to plan dashes: a platform that is under a point now may have
   * moved away by the time they arrive (and vice versa).
   */
  isThreatenedAt(x: number, y: number, t: number, lookahead: number, at: number): boolean {
    const ix = tileCoord(x);
    const iy = tileCoord(y);
    const safeR = this.safeRadiusAt(t + lookahead);
    if (ix >= 0 && iy >= 0) {
      const i = tileIndex(ix, iy);
      if ((this.warnAt[i] as number) > 0) return true;
      if (this.tileSolid(i, safeR)) return false;
    }
    if (this.platforms.length === 0) return true;
    const atR = this.safeRadiusAt(at);
    let pi = 0;
    for (const h of this.def.hazards) {
      if (h.kind !== 'movingPlatforms') continue;
      for (let k = 0; k < h.count; k++) {
        const p = this.platforms[pi++] as Platform;
        const c = platformCentre(h, k, p.angle0, at, atR);
        if (platformCovers(x, y, c.x, c.y, p.w, p.h, safeR)) return false;
      }
    }
    return true;
  }

  groundAt(x: number, y: number, safeR: number): GroundInfo {
    const ix = tileCoord(x);
    const iy = tileCoord(y);
    if (ix >= 0 && iy >= 0) {
      const i = tileIndex(ix, iy);
      if (this.tileSolid(i, safeR)) return { solid: true, ice: this.isIce(x, y), platform: null };
      const p = this.platformAt(x, y, safeR);
      if (p) return { solid: true, ice: this.isIce(x, y), platform: p };
      if (this.holeKind[i] === HoleKind.Lava) return { solid: false, cause: 'lava' };
      if (this.grid.base[i] === 1 && (this.holeKind[i] !== HoleKind.None || this.dropped[i])) {
        return { solid: false, cause: 'hole' };
      }
    } else {
      const p = this.platformAt(x, y, safeR);
      if (p) return { solid: true, ice: this.isIce(x, y), platform: p };
    }
    return { solid: false, cause: this.def.id === 'lava' ? 'lava' : 'edge' };
  }

  isSolid(x: number, y: number, safeR: number): boolean {
    return this.groundAt(x, y, safeR).solid;
  }

  isIce(x: number, y: number): boolean {
    if (this.allIce) return true;
    for (const z of this.iceZones) {
      if ((x - z.x) ** 2 + (y - z.y) ** 2 <= z.r * z.r) return true;
    }
    return false;
  }

  /** True when the tile under (x,y) has a pending hazard or will be swallowed by the shrink soon. */
  isThreatened(x: number, y: number, t: number, lookahead: number): boolean {
    const ix = tileCoord(x);
    const iy = tileCoord(y);
    if (ix < 0 || iy < 0) return !this.platformAt(x, y, this.safeRadiusAt(t + lookahead));
    const i = tileIndex(ix, iy);
    if ((this.warnAt[i] as number) > 0) return true;
    if (this.platformAt(x, y, this.safeRadiusAt(t + lookahead))) return false;
    return !this.tileSolid(i, this.safeRadiusAt(t + lookahead));
  }

  /** Push on everyone standing on the deck while it is tilted, else null. */
  tiltForce(): Vec2 | null {
    return this.tiltActive ? { x: 0, y: this.tiltDir * this.tiltStrength } : null;
  }

  windForceAt(x: number, y: number): Vec2 | null {
    if (!this.windActive) return null;
    for (const z of this.windZones) {
      if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) return { x: z.fx, y: z.fy };
    }
    return null;
  }

  /** Random point on solid static ground that stays safe for a while (for item spawns). */
  randomSafePoint(t: number, maxRadius: number, lookahead: number): Vec2 | null {
    const safeR = Math.min(maxRadius, this.safeRadiusAt(t + lookahead) - TILE_SIZE);
    if (safeR <= TILE_SIZE) return null;
    for (let attempt = 0; attempt < 40; attempt++) {
      const a = this.rng.next() * Math.PI * 2;
      const r = Math.sqrt(this.rng.next()) * safeR;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      const ix = tileCoord(x);
      const iy = tileCoord(y);
      if (ix < 0 || iy < 0) continue;
      const i = tileIndex(ix, iy);
      if (!this.tileSolid(i, safeR)) continue;
      if ((this.warnAt[i] as number) > 0) continue;
      return { x: tileCenter(ix), y: tileCenter(iy) };
    }
    return null;
  }

  // ---------------------------------------------------------------- update

  update(t: number, dt: number, emit: Emit): void {
    this.updateMovers(t, dt);
    this.updateShrinkAnnouncements(t, emit);
    this.updatePendingTiles(t, emit);
    this.updateHazards(t, emit);

    for (let i = this.iceZones.length - 1; i >= 0; i--) {
      if ((this.iceZones[i] as IceZone).until <= t) this.iceZones.splice(i, 1);
    }

    // Track tile-layer changes caused by the shrinking radius. Ground tiles are kept
    // sorted by distance (furthest first) so each tick only looks at the tiles the
    // safe radius just crossed. The radius never grows during a match.
    const safeR = this.safeRadiusAt(t);
    let changed = false;
    while (this.shrinkCursor < this.tilesByDistance.length) {
      const i = this.tilesByDistance[this.shrinkCursor] as number;
      if ((this.grid.centerDist[i] as number) <= safeR) break;
      this.shrinkCursor++;
      changed = true;
      if (!this.dropped[i] && this.holeKind[i] === HoleKind.None) {
        emit('TILE_DROPPED', { x: tileCenter(i % GRID_SIZE), y: tileCenter(Math.floor(i / GRID_SIZE)) });
      }
    }
    if (changed) this.tileVersion++;
  }

  /** Ground tile indices sorted by descending centre distance. */
  private readonly tilesByDistance: number[] = [];
  private shrinkCursor = 0;
  /** Tiles that currently have a pending warning or a temporary hole. */
  private readonly activeTiles = new Set<number>();

  private updateMovers(t: number, dt: number): void {
    const safeR = this.safeRadiusAt(t);
    let pi = 0;
    let oi = 0;
    for (const h of this.def.hazards) {
      if (h.kind === 'movingPlatforms') {
        for (let i = 0; i < h.count; i++) {
          const p = this.platforms[pi++] as Platform;
          const { x: nx, y: ny } = platformCentre(h, i, p.angle0, t, safeR);
          p.dx = dt > 0 ? nx - p.x : 0;
          p.dy = dt > 0 ? ny - p.y : 0;
          p.x = nx;
          p.y = ny;
        }
      } else if (h.kind === 'bumpers') {
        for (let i = 0; i < h.count; i++) {
          const o = this.obstacles[oi++] as Obstacle;
          const a = (i / h.count) * Math.PI * 2 + h.angularSpeed * t;
          const orbit = Math.min(h.orbitRadius, Math.max(0, safeR - 60));
          const nx = Math.cos(a) * orbit;
          const ny = Math.sin(a) * orbit;
          o.vx = dt > 0 ? (nx - o.x) / dt : 0;
          o.vy = dt > 0 ? (ny - o.y) / dt : 0;
          o.x = nx;
          o.y = ny;
        }
      } else if (h.kind === 'movingObstacles') {
        for (const cfg of h.obstacles) {
          const o = this.obstacles[oi++] as Obstacle;
          const k = 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / cfg.period);
          const nx = cfg.ax + (cfg.bx - cfg.ax) * k;
          const ny = cfg.ay + (cfg.by - cfg.ay) * k;
          o.vx = dt > 0 ? (nx - o.x) / dt : 0;
          o.vy = dt > 0 ? (ny - o.y) / dt : 0;
          o.x = nx;
          o.y = ny;
        }
      }
    }
  }

  private updateShrinkAnnouncements(t: number, emit: Emit): void {
    const starts = this.shrinkPhaseStarts();
    for (let k = 0; k < starts.length; k++) {
      const s = starts[k] as number;
      const phase = k + 1;
      if (this.announcedPhase < phase && t >= s - GAME.SHRINK_ANNOUNCE_TIME && t < s) {
        this.announcedPhase = phase;
        emit('ARENA_SHRINK_WARNING', { phase, startsIn: s - t });
      }
      if (this.startedPhase < phase && t >= s) {
        this.startedPhase = phase;
        this.announcedPhase = Math.max(this.announcedPhase, phase);
        const end = GAME.SHRINK_SCHEDULE.filter((x) => x.to < x.from)[k];
        emit('ARENA_SHRINK_STARTED', {
          phase,
          targetRadius: this.safeRadiusAt(end ? end.end * this.duration : t),
        });
      }
    }
  }

  /** Seconds until the next shrink phase begins, or null. */
  nextShrinkIn(t: number): number | null {
    for (const s of this.shrinkPhaseStarts()) if (s > t) return s - t;
    return null;
  }

  private updatePendingTiles(t: number, emit: Emit): void {
    let changed = false;
    if (this.activeTiles.size === 0) return;
    for (const i of [...this.activeTiles]) {
      const w = this.warnAt[i] as number;
      if (w > 0 && t >= w) {
        this.warnAt[i] = 0;
        const dur = this.pendingDuration[i] as number;
        const kind = this.pendingKind[i] as HoleKind;
        if (dur <= 0) {
          this.dropped[i] = 1;
          emit('TILE_DROPPED', { x: tileCenter(i % GRID_SIZE), y: tileCenter(Math.floor(i / GRID_SIZE)) });
        } else {
          this.holeKind[i] = kind;
          this.holeUntil[i] = t + dur;
        }
        changed = true;
      }
      const hu = this.holeUntil[i] as number;
      if (hu > 0 && t >= hu) {
        this.holeUntil[i] = 0;
        this.holeKind[i] = HoleKind.None;
        changed = true;
      }
      if (!(this.warnAt[i] as number) && !(this.holeUntil[i] as number)) this.activeTiles.delete(i);
    }
    if (changed) this.tileVersion++;
  }

  private updateHazards(t: number, emit: Emit): void {
    for (const h of this.def.hazards) {
      switch (h.kind) {
        case 'crackingTiles': {
          if (this.due(h, t, h.interval)) this.crackCluster(t, h.clusterSize, h.warn, emit);
          break;
        }
        case 'lavaBursts':
        case 'tempHoles': {
          if (this.due(h, t, h.interval)) {
            const kind = h.kind === 'lavaBursts' ? HoleKind.Lava : HoleKind.Hole;
            this.holeZone(t, h.radius, h.warn, h.active, kind, h.kind, emit);
          }
          break;
        }
        case 'lowGravity': {
          if (this.lowGravityAlways) {
            this.lowGravity = true;
            break;
          }
          const local = t - h.start;
          if (local < -h.warn) {
            this.lowGravity = false;
            this.lowGravityWarning = false;
            break;
          }
          const cyc = ((local % h.interval) + h.interval) % h.interval;
          const wasOn = this.lowGravity;
          this.lowGravity = local >= 0 && cyc < h.duration;
          this.lowGravityWarning = !this.lowGravity && cyc >= h.interval - h.warn;
          if (this.lowGravity && !wasOn)
            emit('HAZARD_ACTIVATED', { kind: 'lowGravity', x: 0, y: 0, radius: 0 });
          break;
        }
        case 'conveyors': {
          if (h.flipEvery <= 0) break;
          const n = Math.floor(t / h.flipEvery);
          const sign: 1 | -1 = n % 2 === 0 ? 1 : -1;
          if (sign !== this.conveyorSign) {
            this.conveyorSign = sign;
            emit('HAZARD_ACTIVATED', { kind: 'conveyors', x: 0, y: 0, radius: 0 });
          }
          this.conveyorWarning = t % h.flipEvery >= h.flipEvery - h.warn;
          break;
        }
        case 'tilt': {
          const local = t - h.start;
          const n = Math.floor(local / h.interval);
          const cyc = local - n * h.interval;
          const wasOn = this.tiltActive;
          const wasWarning = this.tiltWarning;
          this.tiltStrength = h.force;
          this.tiltActive = local >= 0 && cyc < h.on;
          this.tiltWarning = !this.tiltActive && (local < 0 ? local >= -h.warn : cyc >= h.interval - h.warn);
          // During a tilt: that tilt's side. During the warning: the side of the coming tilt.
          const k = this.tiltActive ? n : local < 0 ? 0 : n + 1;
          this.tiltDir = k % 2 === 0 ? 1 : -1;
          if (this.tiltActive && !wasOn) emit('HAZARD_ACTIVATED', { kind: 'tilt', x: 0, y: 0, radius: 0 });
          if (this.tiltWarning && !wasWarning) {
            emit('HAZARD_ACTIVATED', { kind: 'tiltWarning', x: 0, y: this.tiltDir, radius: 0 });
          }
          break;
        }
        case 'wind': {
          const local = t - h.start;
          const period = h.on + h.off;
          const cyc = ((local % period) + period) % period;
          const wasOn = this.windActive;
          this.windZones = h.zones;
          this.windActive = local >= 0 && cyc < h.on;
          this.windWarning = !this.windActive && local >= -h.warn && cyc >= period - h.warn;
          if (this.windActive && !wasOn) {
            const z = h.zones[0];
            if (z)
              emit('HAZARD_ACTIVATED', { kind: 'wind', x: z.x + z.w / 2, y: z.y + z.h / 2, radius: z.w / 2 });
          }
          break;
        }
        default:
          break;
      }
    }
    if (this.lowGravityAlways) this.lowGravity = true;
  }

  private due(h: HazardConfig, t: number, interval: number): boolean {
    const next = this.hazardTimers.get(h);
    if (next === undefined || t < next) return false;
    this.hazardTimers.set(h, next + interval);
    return true;
  }

  private crackCluster(t: number, size: number, warn: number, emit: Emit): void {
    const safeR = this.safeRadiusAt(t + warn + 2);
    const candidates: number[] = [];
    for (let i = 0; i < this.grid.base.length; i++) {
      if (this.tileSolid(i, safeR) && !(this.warnAt[i] as number)) candidates.push(i);
    }
    if (candidates.length < 12) return;
    const start = this.rng.pick(candidates);
    const cluster = [start];
    let cur = start;
    for (let k = 1; k < size; k++) {
      const ix = cur % GRID_SIZE;
      const iy = Math.floor(cur / GRID_SIZE);
      const dirs = this.rng.shuffle([
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]);
      for (const [dx, dy] of dirs) {
        const nx = ix + (dx as number);
        const ny = iy + (dy as number);
        if (nx < 0 || ny < 0 || nx >= GRID_SIZE || ny >= GRID_SIZE) continue;
        const ni = tileIndex(nx, ny);
        if (this.tileSolid(ni, safeR) && !cluster.includes(ni)) {
          cluster.push(ni);
          cur = ni;
          break;
        }
      }
    }
    for (const i of cluster) {
      this.warnAt[i] = t + warn;
      this.activeTiles.add(i);
      this.pendingDuration[i] = 0;
      this.pendingKind[i] = HoleKind.Hole;
    }
    const c = cluster[0] as number;
    emit('HAZARD_WARNING', {
      kind: 'crack',
      x: tileCenter(c % GRID_SIZE),
      y: tileCenter(Math.floor(c / GRID_SIZE)),
      radius: TILE_SIZE,
      inSeconds: warn,
    });
    this.tileVersion++;
  }

  private holeZone(
    t: number,
    radius: number,
    warn: number,
    active: number,
    kind: HoleKind,
    label: string,
    emit: Emit,
  ): void {
    const p = this.randomSafePoint(t, this.fullRadius, warn + active);
    if (!p) return;
    const safeR = this.safeRadiusAt(t);
    for (let i = 0; i < this.grid.base.length; i++) {
      const x = tileCenter(i % GRID_SIZE);
      const y = tileCenter(Math.floor(i / GRID_SIZE));
      if ((x - p.x) ** 2 + (y - p.y) ** 2 <= radius * radius && this.tileSolid(i, safeR)) {
        if ((this.warnAt[i] as number) > 0) continue;
        this.warnAt[i] = t + warn;
        this.activeTiles.add(i);
        this.activeTiles.add(i);
        this.pendingKind[i] = kind;
        this.pendingDuration[i] = active;
      }
    }
    emit('HAZARD_WARNING', { kind: label, x: p.x, y: p.y, radius, inSeconds: warn });
    this.tileVersion++;
  }

  addIceZone(x: number, y: number, r: number, until: number): void {
    this.iceZones.push({ x, y, r, until });
    if (this.iceZones.length > 6) this.iceZones.shift();
  }
}
