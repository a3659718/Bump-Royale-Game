import { ITEM_TUNING } from '../../config/items.config';
import { PHYSICS } from '../../config/physics.config';
import { clampLen } from '../../utils/vec';
import type { Fighter } from '../entities/Fighter';
import type { Obstacle } from '../systems/ArenaManager';

export interface HitRecord {
  attacker: Fighter;
  target: Fighter;
  /** Velocity change applied to the target by the bonus knockback. */
  knockback: number;
  x: number;
  y: number;
}

export interface ContactRecord {
  a: Fighter;
  b: Fighter;
  x: number;
  y: number;
  intensity: number;
}

export interface CollisionResult {
  contacts: ContactRecord[];
  hits: HitRecord[];
}

export interface CollisionOptions {
  tick: number;
  knockbackMultiplier: number;
  lowGravity: boolean;
}

/**
 * Circle-vs-circle collision detection and response for fighters plus static /
 * kinematic obstacles.
 *
 * - Overlap is always fully resolved (split by inverse mass) → no permanent sticking.
 * - Velocity response uses a single impulse per contacting pair per tick.
 * - "Bonus knockback" (the fun part) is gated by a per-pair cooldown so a single
 *   bump can never be counted twice across solver iterations or consecutive ticks.
 */
export class CollisionSystem {
  private pairLastHit = new Map<string, number>();
  collisionCount = 0;

  /** Knockback multiplier an attacker currently deals. */
  static attackMultiplier(f: Fighter, opts: CollisionOptions): number {
    let m = f.dashTimer > 0 ? f.dashKnock : 1;
    if (f.has('spring')) m *= ITEM_TUNING.spring.knockMultiplier;
    m *= opts.knockbackMultiplier;
    if (opts.lowGravity) m *= PHYSICS.LOW_GRAVITY_KNOCKBACK_FACTOR;
    return Math.min(m, ITEM_TUNING.maxKnockMultiplier);
  }

  /**
   * Bonus knockback applied to `target` by an `attacker` approaching at `approach` speed.
   * Exported for unit tests.
   */
  static bonusKnockback(
    attacker: Fighter,
    target: Fighter,
    approach: number,
    opts: CollisionOptions,
  ): number {
    if (approach < PHYSICS.MIN_BONK_SPEED) return 0;
    const massRatio = Math.sqrt(attacker.mass / target.mass);
    const massFactor = Math.min(1.6, Math.max(0.6, massRatio));
    const raw =
      PHYSICS.KNOCKBACK_BONUS *
      approach *
      CollisionSystem.attackMultiplier(attacker, opts) *
      massFactor *
      (1 - target.resistance);
    return Math.min(PHYSICS.MAX_KNOCKBACK, Math.max(0, raw));
  }

  resolveFighters(fighters: readonly Fighter[], opts: CollisionOptions): CollisionResult {
    const contacts: ContactRecord[] = [];
    const hits: HitRecord[] = [];
    const responded = new Set<string>();
    const n = fighters.length;
    this.collisionCount = 0;

    for (let iter = 0; iter < PHYSICS.SOLVER_ITERATIONS; iter++) {
      for (let i = 0; i < n; i++) {
        const a = fighters[i] as Fighter;
        if (!a.tangible) continue;
        for (let j = i + 1; j < n; j++) {
          const b = fighters[j] as Fighter;
          if (!b.tangible) continue;
          let dx = b.pos.x - a.pos.x;
          let dy = b.pos.y - a.pos.y;
          const minD = a.radius + b.radius;
          const d2 = dx * dx + dy * dy;
          if (d2 >= minD * minD) continue;
          const realD = Math.sqrt(d2);
          let d = realD;
          if (d < 1e-6) {
            // Perfectly stacked: separate along a deterministic axis.
            dx = i % 2 === 0 ? 1 : -1;
            dy = 0.37;
            d = Math.hypot(dx, dy);
          }
          const nx = dx / d;
          const ny = dy / d;

          // --- positional correction (always, every iteration) ---
          const overlap = minD - realD;
          const invA = 1 / a.mass;
          const invB = 1 / b.mass;
          const sumInv = invA + invB;
          if (overlap > PHYSICS.OVERLAP_SLOP * 0.01) {
            a.pos.x -= nx * overlap * (invA / sumInv);
            a.pos.y -= ny * overlap * (invA / sumInv);
            b.pos.x += nx * overlap * (invB / sumInv);
            b.pos.y += ny * overlap * (invB / sumInv);
          }

          // --- velocity response (once per pair per tick) ---
          const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
          if (responded.has(key)) continue;
          const rvx = b.vel.x - a.vel.x;
          const rvy = b.vel.y - a.vel.y;
          const vn = rvx * nx + rvy * ny;
          if (vn >= 0) continue; // separating
          responded.add(key);
          this.collisionCount++;

          const approachA = Math.max(0, a.vel.x * nx + a.vel.y * ny);
          const approachB = Math.max(0, -(b.vel.x * nx + b.vel.y * ny));

          // Resistance makes a body behave heavier in the elastic exchange.
          const effInvA = invA * (1 - a.resistance * 0.6);
          const effInvB = invB * (1 - b.resistance * 0.6);
          const jImpulse = (-(1 + PHYSICS.RESTITUTION) * vn) / (effInvA + effInvB);
          a.vel.x -= nx * jImpulse * effInvA;
          a.vel.y -= ny * jImpulse * effInvA;
          b.vel.x += nx * jImpulse * effInvB;
          b.vel.y += ny * jImpulse * effInvB;

          const cx = a.pos.x + nx * a.radius;
          const cy = a.pos.y + ny * a.radius;
          contacts.push({ a, b, x: cx, y: cy, intensity: -vn });

          // --- bonus knockback, gated by pair cooldown ---
          const last = this.pairLastHit.get(key);
          const cooldownTicks = Math.round(PHYSICS.PAIR_HIT_COOLDOWN * PHYSICS.TICK_RATE);
          if (last !== undefined && opts.tick - last < cooldownTicks) continue;

          let onB = CollisionSystem.bonusKnockback(a, b, approachA, opts);
          let onA = CollisionSystem.bonusKnockback(b, a, approachB, opts);
          // Shields reflect part of the attacker's push back at them.
          if (b.reflect > 0 && approachA > PHYSICS.MIN_BONK_SPEED) onA += approachA * b.reflect;
          if (a.reflect > 0 && approachB > PHYSICS.MIN_BONK_SPEED) onB += approachB * a.reflect;
          onA = Math.min(onA, PHYSICS.MAX_KNOCKBACK);
          onB = Math.min(onB, PHYSICS.MAX_KNOCKBACK);

          if (onB > 0) {
            b.vel.x += nx * onB;
            b.vel.y += ny * onB;
            hits.push({ attacker: a, target: b, knockback: onB, x: cx, y: cy });
          }
          if (onA > 0) {
            a.vel.x -= nx * onA;
            a.vel.y -= ny * onA;
            hits.push({ attacker: b, target: a, knockback: onA, x: cx, y: cy });
          }
          if (onA > 0 || onB > 0) this.pairLastHit.set(key, opts.tick);

          clampLen(a.vel, PHYSICS.MAX_VELOCITY);
          clampLen(b.vel, PHYSICS.MAX_VELOCITY);
        }
      }
    }
    return { contacts, hits };
  }

  /** Fighters vs bumpers / moving blocks (infinite mass). Returns number of bumper hits. */
  resolveObstacles(
    fighters: readonly Fighter[],
    obstacles: readonly Obstacle[],
  ): { fighter: Fighter; obstacle: Obstacle }[] {
    const bumps: { fighter: Fighter; obstacle: Obstacle }[] = [];
    for (const f of fighters) {
      if (!f.alive || f.falling || f.airborne) continue;
      for (const o of obstacles) {
        const dx = f.pos.x - o.x;
        const dy = f.pos.y - o.y;
        const minD = f.radius + o.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= minD * minD) continue;
        const d = Math.sqrt(d2) || 1;
        const nx = d2 > 0 ? dx / d : 1;
        const ny = d2 > 0 ? dy / d : 0;
        f.pos.x = o.x + nx * minD;
        f.pos.y = o.y + ny * minD;
        const rvx = f.vel.x - o.vx;
        const rvy = f.vel.y - o.vy;
        const vn = rvx * nx + rvy * ny;
        if (vn < 0) {
          const e = o.kind === 'bumper' ? PHYSICS.BUMPER_RESTITUTION : 0.3;
          f.vel.x -= (1 + e) * vn * nx;
          f.vel.y -= (1 + e) * vn * ny;
        }
        if (o.kind === 'bumper') {
          const kick = PHYSICS.BUMPER_KICK * (1 - f.resistance * 0.5);
          f.vel.x += nx * kick;
          f.vel.y += ny * kick;
          f.hitStun = Math.max(f.hitStun, PHYSICS.HIT_STUN * 0.6);
        } else {
          // Moving block shoves along its own motion.
          const push = Math.max(0, o.vx * nx + o.vy * ny);
          f.vel.x += nx * push * 0.8;
          f.vel.y += ny * push * 0.8;
        }
        clampLen(f.vel, PHYSICS.MAX_VELOCITY);
        bumps.push({ fighter: f, obstacle: o });
      }
    }
    return bumps;
  }

  reset(): void {
    this.pairLastHit.clear();
    this.collisionCount = 0;
  }
}
