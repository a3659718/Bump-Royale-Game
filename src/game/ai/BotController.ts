import { DIFFICULTY, GAME, type DifficultyProfile } from '../../config/game.config';
import { PHYSICS } from '../../config/physics.config';
import { EMPTY_INPUT, type PlayerInput } from '../../networking/protocol';
import type { MatchPhase } from '../../types/game';
import type { Rng } from '../../utils/rng';
import type { Fighter } from '../entities/Fighter';
import type { FieldItem } from '../items/PowerUpManager';
import type { ArenaManager } from '../systems/ArenaManager';

export type BotState =
  | 'idle'
  | 'wander'
  | 'chase'
  | 'attack'
  | 'dash'
  | 'evade'
  | 'retreat'
  | 'collect'
  | 'recover'
  | 'avoidHazard'
  | 'survival';

/**
 * Everything a bot may look at. It is exactly what is visible on screen:
 * positions, velocities, visible states (dashing, shields...) and its OWN cooldowns.
 * Bots never read other fighters' cooldowns or future RNG.
 */
export interface BotWorld {
  fighters: readonly Fighter[];
  arena: ArenaManager;
  items: readonly FieldItem[];
  time: number;
  phase: MatchPhase;
  duration: number;
}

/** Spacing of dash-path safety samples. Moving-platform maps need a finer step so
 * narrow gaps between platforms can't slip between two samples. */
const PATH_STEP = 28;
const PATH_STEP_PLATFORMS = 12;

const PROBE_DIRS = Array.from({ length: 12 }, (_, i) => {
  const a = (i / 12) * Math.PI * 2;
  return { x: Math.cos(a), y: Math.sin(a) };
});

export interface BotUtility {
  state: BotState;
  score: number;
}

/**
 * Rule-based bot: utility scoring picks a state (FSM), steering behaviours turn
 * the state into a movement vector, and the bot emits a normal PlayerInput – the
 * same interface a human uses, so all physics/cooldown rules apply equally.
 */
export class BotController {
  readonly profile: DifficultyProfile;
  state: BotState = 'idle';
  private nextDecision: number;
  private desired = { x: 0, y: 0 };
  private targetId: string | null = null;
  private targetPoint: { x: number; y: number } | null = null;
  private pending = { dash: false, skill: false, item: false };
  private mistakeUntil = 0;
  private mistakeDir = { x: 0, y: 0 };
  private seq = 0;
  /** Deliberate dashes (already path-checked) bypass the hard edge guard briefly. */
  private guardOffUntil = 0;
  private dashDir: { x: number; y: number } | null = null;
  private tickCounter: number;
  private avoidCache: { x: number; y: number; danger: number } | null = null;

  constructor(
    readonly fighter: Fighter,
    private readonly rng: Rng,
  ) {
    this.profile = DIFFICULTY[fighter.difficulty];
    // Stagger decision ticks so bots do not all think on the same frame.
    this.nextDecision = rng.next() * this.profile.reaction;
    this.tickCounter = rng.int(0, 2);
  }

  /** Called every simulation tick. Cheap steering each tick, full decisions at reaction intervals. */
  update(world: BotWorld): PlayerInput {
    const me = this.fighter;
    if (!me.canAct || world.phase === 'countdown' || world.phase === 'ended') {
      this.state = 'idle';
      return { ...EMPTY_INPUT };
    }
    if (world.time >= this.nextDecision) {
      this.nextDecision = world.time + this.profile.reaction * (0.8 + this.rng.next() * 0.4);
      this.decide(world);
    }

    let dir = { ...this.desired };
    if (world.time < this.mistakeUntil) dir = { ...this.mistakeDir };
    else if (this.targetPoint) {
      const dx = this.targetPoint.x - me.pos.x;
      const dy = this.targetPoint.y - me.pos.y;
      const l = Math.hypot(dx, dy);
      dir = l > 8 ? { x: dx / l, y: dy / l } : { x: 0, y: 0 };
    }

    // Always blend in edge avoidance (every tick, so bots don't stroll off cliffs).
    // Full probing runs every 3rd tick per bot (staggered); steering in between reuses it.
    if (this.avoidCache === null || this.tickCounter++ % 3 === 0) this.avoidCache = this.edgeRepulsion(world);
    const avoid = this.avoidCache;
    const ax = dir.x + avoid.x * 1.6;
    const ay = dir.y + avoid.y * 1.6;
    const al = Math.hypot(ax, ay);
    const move = al > 0.05 ? { x: ax / al, y: ay / al } : { x: 0, y: 0 };

    // Conveyor belts: walk against the belt's pull so we end up where we meant to go.
    if (world.arena.belts.length > 0 && me.dashTimer <= 0 && !(this.pending.dash && this.dashDir)) {
      const belt = world.arena.conveyorAt(me.pos.x, me.pos.y);
      if (belt) {
        move.x -= belt.x / me.maxSpeed;
        move.y -= belt.y / me.maxSpeed;
        const ml = Math.hypot(move.x, move.y);
        if (ml > 1) {
          move.x /= ml;
          move.y /= ml;
        }
      }
    }

    // Tilting deck: lean uphill against the slide (also while the tilt is announced).
    const arena = world.arena;
    if (
      (arena.tiltActive || arena.tiltWarning) &&
      me.dashTimer <= 0 &&
      !(this.pending.dash && this.dashDir)
    ) {
      move.y -= arena.tiltDir * (arena.tiltActive ? Math.min(0.9, arena.tiltStrength / 400) : 0.35);
      const ml = Math.hypot(move.x, move.y);
      if (ml > 1) {
        move.x /= ml;
        move.y /= ml;
      }
    }

    // A dash whose path was checked in decide() goes exactly that way. On maps with
    // moving platforms the corrections below must not bend it: the bent direction was
    // never checked and often led into a gap. On solid islands the bend points back
    // toward the middle, which measurably saves bots near the edge, so it stays.
    const checkedDash = this.pending.dash && this.dashDir !== null;
    const lockedDash = checkedDash && world.arena.platforms.length > 0;
    if (checkedDash && this.dashDir) {
      move.x = this.dashDir.x;
      move.y = this.dashDir.y;
      this.guardOffUntil = world.time + 0.2;
    }
    this.dashDir = null;
    // Hard guard: never deliberately walk onto unsafe ground right in front of us
    // (gaps between platforms, holes). Mistakes are injected separately.
    if (
      world.time >= this.mistakeUntil &&
      world.time >= this.guardOffUntil &&
      (move.x !== 0 || move.y !== 0)
    ) {
      const ahead = me.radius + 22 + Math.hypot(me.vel.x, me.vel.y) * 0.22;
      if (this.groundAheadUnsafe(world, move, ahead)) {
        move.x = -move.x * 0.5 + avoid.x;
        move.y = -move.y * 0.5 + avoid.y;
        const ml = Math.hypot(move.x, move.y) || 1;
        move.x /= ml;
        move.y /= ml;
      }
    }

    const speed = Math.hypot(me.vel.x, me.vel.y);
    // Counter-steer when sliding toward danger (important on ice).
    if (!lockedDash && speed > 60 && avoid.danger > 0.2) {
      move.x = move.x * 0.4 - (me.vel.x / speed) * 0.6;
      move.y = move.y * 0.4 - (me.vel.y / speed) * 0.6;
      const ml = Math.hypot(move.x, move.y) || 1;
      move.x /= ml;
      move.y /= ml;
    }

    const input: PlayerInput = {
      seq: ++this.seq,
      moveX: move.x,
      moveY: move.y,
      dash: this.pending.dash,
      skill: this.pending.skill,
      item: this.pending.item,
    };
    this.pending.dash = this.pending.skill = this.pending.item = false;
    me.botState = this.state;
    return input;
  }

  /**
   * Whether the ground straight ahead (up to `ahead`) is unsafe. On solid maps the
   * end point is enough. With moving platforms the gap between a platform and the
   * island can be narrower than `ahead`: the end point then lands on solid ground
   * across the gap and the bot walked straight into it, so check the whole stretch.
   */
  private groundAheadUnsafe(world: BotWorld, dir: { x: number; y: number }, ahead: number): boolean {
    const me = this.fighter;
    const arena = world.arena;
    if (arena.isThreatened(me.pos.x + dir.x * ahead, me.pos.y + dir.y * ahead, world.time, 0.6)) return true;
    if (arena.platforms.length === 0) return false;
    for (let d = PATH_STEP_PLATFORMS; d < ahead; d += PATH_STEP_PLATFORMS) {
      if (arena.isThreatened(me.pos.x + dir.x * d, me.pos.y + dir.y * d, world.time, 0.6)) return true;
    }
    return false;
  }

  /** Points around the bot that are (or will soon be) unsafe push the bot away. */
  edgeRepulsion(world: BotWorld): { x: number; y: number; danger: number } {
    const me = this.fighter;
    const arena = world.arena;
    const speed = Math.hypot(me.vel.x, me.vel.y);
    const iceBoost =
      arena.isIce(me.pos.x, me.pos.y) && !(me.def.skill === 'grip' && me.skillActive()) ? 1.8 : 1;
    const caution = this.profile.edgeCaution * iceBoost;
    const lookahead = 1.2;
    let rx = 0;
    let ry = 0;
    let bad = 0;
    for (const d of PROBE_DIRS) {
      // Probe further in the direction we are moving.
      const along = speed > 1 ? Math.max(0, (d.x * me.vel.x + d.y * me.vel.y) / speed) : 0;
      const dist = caution + along * speed * 0.3 * iceBoost;
      for (const k of [0.55, 1]) {
        const px = me.pos.x + d.x * dist * k;
        const py = me.pos.y + d.y * dist * k;
        if (arena.isThreatened(px, py, world.time, lookahead)) {
          const w = k < 1 ? 1.6 : 1;
          rx -= d.x * w;
          ry -= d.y * w;
          bad += w;
          break;
        }
      }
    }
    // Steer clear of bumpers / moving blocks.
    for (const o of arena.obstacles) {
      const dx = me.pos.x - o.x;
      const dy = me.pos.y - o.y;
      const d = Math.hypot(dx, dy);
      const clear = o.r + me.radius + 45;
      if (d < clear && d > 1) {
        const w = (1 - d / clear) * 3;
        rx += (dx / d) * w;
        ry += (dy / d) * w;
        bad += w;
      }
    }
    const l = Math.hypot(rx, ry);
    const danger = Math.min(1, bad / 6);
    if (l < 1e-6) return { x: 0, y: 0, danger };
    return { x: (rx / l) * danger, y: (ry / l) * danger, danger };
  }

  private safeCenter(world: BotWorld): { x: number; y: number } {
    // Head to the centre of mass of nearby safe ground (the map centre works for every map,
    // with platforms map bots happily use whatever is under them).
    const me = this.fighter;
    if (world.arena.platforms.length > 0) {
      const g = world.arena.groundAt(me.pos.x, me.pos.y, world.arena.safeRadiusAt(world.time));
      if (
        g.solid &&
        g.platform &&
        Math.hypot(g.platform.x, g.platform.y) < world.arena.safeRadiusAt(world.time + 3) - 90
      ) {
        return { x: g.platform.x, y: g.platform.y };
      }
    }
    // Ring maps have no middle: head for the middle of the ring instead.
    if (world.arena.innerRadius > 0) return world.arena.restPoint(world.time, me.pos.x, me.pos.y);
    // Tilting deck: the safe spot is on the high side of the ship.
    const a = world.arena;
    if (a.tiltActive || a.tiltWarning)
      return { x: 0, y: -a.tiltDir * Math.min(90, a.safeRadiusAt(world.time) * 0.3) };
    return { x: 0, y: 0 };
  }

  /** Score every option and pick the best (exported for tests via scoreOptions). */
  scoreOptions(world: BotWorld): BotUtility[] {
    const me = this.fighter;
    const p = this.profile;
    const arena = world.arena;
    const out: BotUtility[] = [];
    const futureR = arena.safeRadiusAt(world.time + 2);
    const myDist = Math.hypot(me.pos.x, me.pos.y);
    const edge = this.edgeRepulsion(world);
    const alive = world.fighters.filter((f) => f.canAct);
    const survival = world.phase === 'suddenDeath' || alive.length <= 3;

    const nearHole = arena.innerRadius > 0 && myDist < arena.innerRadius + 70;
    out.push({
      state: 'retreat',
      score: edge.danger * 1.3 + (myDist > futureR - 70 || nearHole ? 0.9 : 0),
    });
    if (arena.isThreatened(me.pos.x, me.pos.y, world.time, 1.5))
      out.push({ state: 'avoidHazard', score: 1.5 });
    if (me.hitStun > 0) out.push({ state: 'recover', score: 0.8 + edge.danger });

    const threat = this.incomingThreat(world);
    if (threat)
      out.push({ state: 'evade', score: 1.1 * (0.5 + p.aggression * 0.3) + (p.smartSkills ? 0.4 : 0) });

    const item = this.bestItem(world);
    if (item) out.push({ state: 'collect', score: item.score });

    const target = this.bestTarget(world);
    if (target) {
      const base = p.aggression * (0.6 + target.score * 0.6);
      out.push({ state: survival ? 'survival' : 'chase', score: survival ? base * 0.8 + 0.2 : base });
      if (target.dist < 190 && me.dashCooldown <= 0) out.push({ state: 'attack', score: base + 0.25 });
    }
    out.push({ state: 'wander', score: 0.15 });
    return out.sort((a, b) => b.score - a.score);
  }

  private decide(world: BotWorld): void {
    const me = this.fighter;
    const p = this.profile;

    // Opening grace period: bots reposition but never attack right after "GO!".
    if (world.time < GAME.BOT_OPENING_GRACE) {
      this.state = 'wander';
      const c = this.safeCenter(world);
      if (world.arena.innerRadius > 0) {
        this.targetPoint = c; // ring maps: settle in the middle of the ring
        return;
      }
      const a = Math.atan2(me.pos.y - c.y, me.pos.x - c.x);
      this.targetPoint = { x: c.x + Math.cos(a) * 150, y: c.y + Math.sin(a) * 150 };
      return;
    }

    if (this.rng.chance(p.mistakeChance)) {
      const a = this.rng.next() * Math.PI * 2;
      this.mistakeDir = { x: Math.cos(a), y: Math.sin(a) };
      this.mistakeUntil = world.time + 0.3 + this.rng.next() * 0.3;
      if (me.difficulty === 'easy' && me.dashCooldown <= 0 && this.rng.chance(0.25)) {
        this.dashDir = { ...this.mistakeDir };
        this.pending.dash = true;
      }
      this.state = 'wander';
      return;
    }

    const options = this.scoreOptions(world);
    const best = options[0] as BotUtility;
    this.state = best.state;
    this.targetPoint = null;
    const center = this.safeCenter(world);

    switch (best.state) {
      case 'retreat':
      case 'recover':
      case 'avoidHazard': {
        this.targetPoint = this.safestNearbyPoint(world, center);
        if (
          best.state === 'avoidHazard' &&
          me.def.skill === 'hop' &&
          me.skillCooldown <= 0 &&
          p.smartSkills
        ) {
          this.pending.skill = true;
        }
        if (best.state === 'avoidHazard' && me.dashCooldown <= 0 && this.rng.chance(0.4)) {
          // dash toward the safe point
          const tp = this.targetPoint;
          const l = Math.hypot(tp.x - me.pos.x, tp.y - me.pos.y);
          const dir = { x: (tp.x - me.pos.x) / (l || 1), y: (tp.y - me.pos.y) / (l || 1) };
          if (l > 60 && this.pathSafe(world, dir, 260)) {
            this.dashDir = dir;
            this.pending.dash = true;
          }
        }
        break;
      }
      case 'evade': {
        const threat = this.incomingThreat(world);
        if (threat) {
          // Sidestep perpendicular to the threat, preferring the side closer to centre.
          const tx = threat.vel.x;
          const ty = threat.vel.y;
          const tl = Math.hypot(tx, ty) || 1;
          let sx = -ty / tl;
          let sy = tx / tl;
          if (sx * (center.x - me.pos.x) + sy * (center.y - me.pos.y) < 0) {
            sx = -sx;
            sy = -sy;
          }
          this.desired = { x: sx, y: sy };
          this.useDefensiveSkill(world);
        }
        break;
      }
      case 'collect': {
        const it = this.bestItem(world);
        if (it) this.targetPoint = { x: it.item.x, y: it.item.y };
        break;
      }
      case 'chase':
      case 'attack':
      case 'survival': {
        const t = this.bestTarget(world);
        if (!t) break;
        this.targetId = t.fighter.id;
        this.planAttack(world, t.fighter, best.state === 'survival');
        break;
      }
      default: {
        const a = this.rng.next() * Math.PI * 2;
        let r = Math.min(120, world.arena.safeRadiusAt(world.time) * 0.3);
        if (world.arena.innerRadius > 0) {
          const outer = Math.min(world.arena.safeRadiusAt(world.time), world.arena.fullRadius);
          r = Math.min(r, Math.max(0, (outer - world.arena.innerRadius) * 0.3));
        }
        this.targetPoint = { x: center.x + Math.cos(a) * r, y: center.y + Math.sin(a) * r };
      }
    }

    // Held items
    if (me.heldItem) this.considerItem(world);
    // Non-smart bots use skills somewhat randomly when enemies are near.
    if (
      !p.smartSkills &&
      me.skillCooldown <= 0 &&
      this.nearestEnemyDist(world) < 150 &&
      this.rng.chance(0.15)
    ) {
      this.pending.skill = true;
    }
  }

  private planAttack(world: BotWorld, target: Fighter, cautious: boolean): void {
    const me = this.fighter;
    const p = this.profile;
    const tp = {
      x: target.pos.x + target.vel.x * p.predict,
      y: target.pos.y + target.vel.y * p.predict,
    };
    // Push the target away from the arena centre (toward its nearest edge). On ring
    // maps "away from the middle of the ring" points at the nearer edge: hole or rim.
    const center =
      world.arena.innerRadius > 0 ? world.arena.restPoint(world.time, tp.x, tp.y) : this.safeCenter(world);
    let pushX = tp.x - center.x;
    let pushY = tp.y - center.y;
    let pl = Math.hypot(pushX, pushY);
    if (pl < 20) {
      pushX = tp.x - me.pos.x;
      pushY = tp.y - me.pos.y;
      pl = Math.hypot(pushX, pushY) || 1;
    }
    pushX /= pl;
    pushY /= pl;
    const behindDist = me.radius + target.radius + 30;
    const behind = { x: tp.x - pushX * behindDist, y: tp.y - pushY * behindDist };

    const toT = { x: tp.x - me.pos.x, y: tp.y - me.pos.y };
    const dT = Math.hypot(toT.x, toT.y) || 1;
    const alignment = (toT.x * pushX + toT.y * pushY) / dT;

    // Only go for the "behind" point if it's safe ground; otherwise approach directly.
    const behindSafe = !world.arena.isThreatened(behind.x, behind.y, world.time, 1);
    this.targetPoint = behindSafe && alignment < 0.6 ? behind : tp;

    const dashRange = me.maxSpeed * PHYSICS.DASH_SPEED_MULTIPLIER * PHYSICS.DASH_DURATION + 90;
    const goodAngle = alignment > 0.55 || dT < me.radius + target.radius + 25;
    if (me.dashCooldown <= 0 && dT < dashRange && goodAngle && target.tangible) {
      // Hard+ bots check the dash will not carry them off the edge.
      const noise = (this.rng.next() - 0.5) * 2 * p.aimNoise;
      const ang = Math.atan2(toT.y, toT.x) + noise;
      // Check the whole dash path, not just the landing spot (gaps between platforms).
      const safeLanding = this.pathSafe(world, { x: Math.cos(ang), y: Math.sin(ang) }, dashRange + 110);
      if (safeLanding || (!cautious && me.difficulty === 'easy')) {
        if (this.rng.chance(0.55 + p.aggression * 0.45)) {
          this.targetPoint = null;
          this.desired = { x: Math.cos(ang), y: Math.sin(ang) };
          this.dashDir = { ...this.desired };
          this.pending.dash = true;
          this.state = 'dash';
          // Bunny charges its dash first; Robo Cat pulls first.
          if (
            p.smartSkills &&
            me.skillCooldown <= 0 &&
            (me.def.skill === 'turboCharge' || me.def.skill === 'magnet')
          ) {
            this.pending.skill = true;
            if (me.def.skill === 'turboCharge') this.pending.dash = false; // dash next decision
          }
        }
      }
    }
  }

  /**
   * Whether every point along a straight dash path is (and stays) solid ground.
   * Sampled finely enough that narrow gaps between platforms can't slip between
   * samples, and moving platforms are checked where they will be when we get there.
   */
  pathSafe(world: BotWorld, dir: { x: number; y: number }, length: number): boolean {
    const me = this.fighter;
    const dashSpeed = me.maxSpeed * PHYSICS.DASH_SPEED_MULTIPLIER;
    const moving = world.arena.platforms.length > 0;
    const step = moving ? PATH_STEP_PLATFORMS : PATH_STEP;
    for (let d = step; d <= length; d += step) {
      const x = me.pos.x + dir.x * d;
      const y = me.pos.y + dir.y * d;
      if (world.arena.isThreatened(x, y, world.time, 0.5)) return false;
      if (moving) {
        // Arrival time: dash speed for the dash itself, slower for the slide after it.
        const eta = d / (d < dashSpeed * PHYSICS.DASH_DURATION ? dashSpeed : me.maxSpeed);
        if (world.arena.isThreatenedAt(x, y, world.time, 0.5, world.time + eta)) return false;
      }
    }
    return true;
  }

  private useDefensiveSkill(world: BotWorld): void {
    const me = this.fighter;
    if (me.skillCooldown > 0) return;
    const smart = this.profile.smartSkills;
    const defensive = ['heavy', 'shell', 'phase', 'hop', 'blink', 'grip'];
    if (!defensive.includes(me.def.skill)) return;
    if (smart || this.rng.chance(0.3)) {
      if (me.def.skill === 'blink') {
        const c = this.safeCenter(world);
        const dx = c.x - me.pos.x;
        const dy = c.y - me.pos.y;
        const l = Math.hypot(dx, dy) || 1;
        this.desired = { x: dx / l, y: dy / l };
      }
      this.pending.skill = true;
    }
    if (me.heldItem === 'bomb' && smart) this.pending.item = true;
  }

  private considerItem(world: BotWorld): void {
    const me = this.fighter;
    const near = this.nearestEnemyDist(world);
    switch (me.heldItem) {
      case 'bomb':
        if (near < 150) this.pending.item = true;
        break;
      case 'iceTrap':
        if (near < 170 && this.rng.chance(0.5)) this.pending.item = true;
        break;
      case 'magnet':
        if (near < 220 && me.dashCooldown <= 0) this.pending.item = true;
        break;
      default:
        break;
    }
  }

  private nearestEnemyDist(world: BotWorld): number {
    let best = Infinity;
    for (const f of world.fighters) {
      if (f === this.fighter || !f.canAct) continue;
      best = Math.min(best, Math.hypot(f.pos.x - this.fighter.pos.x, f.pos.y - this.fighter.pos.y));
    }
    return best;
  }

  /** An opponent dashing (or flying fast) straight at us. */
  incomingThreat(world: BotWorld): Fighter | null {
    const me = this.fighter;
    for (const f of world.fighters) {
      if (f === me || !f.canAct) continue;
      const dx = me.pos.x - f.pos.x;
      const dy = me.pos.y - f.pos.y;
      const d = Math.hypot(dx, dy);
      if (d > 200 || d < 1) continue;
      const sp = Math.hypot(f.vel.x, f.vel.y);
      if (sp < f.maxSpeed * 1.4) continue;
      const toward = (f.vel.x * dx + f.vel.y * dy) / (sp * d);
      if (toward > 0.85) return f;
    }
    return null;
  }

  bestTarget(world: BotWorld): { fighter: Fighter; score: number; dist: number } | null {
    const me = this.fighter;
    const safeR = world.arena.safeRadiusAt(world.time);
    let best: { fighter: Fighter; score: number; dist: number } | null = null;
    for (const f of world.fighters) {
      if (f === me || !f.canAct) continue;
      const d = Math.hypot(f.pos.x - me.pos.x, f.pos.y - me.pos.y);
      // Prefer close targets that are near the edge.
      const fr = Math.hypot(f.pos.x, f.pos.y);
      let edgeness = Math.min(1, fr / Math.max(1, safeR));
      const inner = world.arena.innerRadius;
      if (inner > 0) edgeness = Math.max(edgeness, Math.min(1, Math.max(0, 1 - (fr - inner) / 120)));
      let score = (1 - Math.min(1, d / 600)) * 0.9 + edgeness * 0.7;
      if (f.tangible === false) score -= 0.5; // can't hit ghosts / jumping frogs
      if (this.targetId === f.id) score += 0.12; // a little commitment avoids dithering
      if (me.difficulty === 'expert' && f.knockouts > 0) score += 0.1; // focus the dangerous ones
      if (!best || score > best.score) best = { fighter: f, score, dist: d };
    }
    return best;
  }

  private bestItem(world: BotWorld): { item: FieldItem; score: number } | null {
    const me = this.fighter;
    let best: { item: FieldItem; score: number } | null = null;
    for (const it of world.items) {
      if (world.arena.isThreatened(it.x, it.y, world.time, 1.5)) continue;
      const d = Math.hypot(it.x - me.pos.x, it.y - me.pos.y);
      const score = this.profile.itemInterest * (1 - Math.min(1, d / 450)) * (me.heldItem ? 0.5 : 1);
      if (!best || score > best.score) best = { item: it, score };
    }
    return best;
  }

  private safestNearbyPoint(world: BotWorld, center: { x: number; y: number }): { x: number; y: number } {
    const me = this.fighter;
    // Step from the bot toward the centre until we find unthreatened ground.
    for (let k = 0.3; k <= 1.0001; k += 0.35) {
      const x = me.pos.x + (center.x - me.pos.x) * k;
      const y = me.pos.y + (center.y - me.pos.y) * k;
      if (!world.arena.isThreatened(x, y, world.time, 2)) return { x, y };
    }
    return center;
  }
}
