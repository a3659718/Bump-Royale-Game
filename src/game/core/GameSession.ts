import { GAME } from '../../config/game.config';
import { FIXED_DT, PHYSICS } from '../../config/physics.config';
import {
  EMPTY_INPUT,
  type GameSnapshot,
  type MatchConfig,
  type PlayerInput,
  type PlayerState,
} from '../../networking/protocol';
import type { MatchPhase } from '../../types/game';
import { Rng } from '../../utils/rng';
import { BotController } from '../ai/BotController';
import { createFighter, type Fighter } from '../entities/Fighter';
import { EventBus } from '../events/EventBus';
import type { GameEventMap } from '../events/events';
import { PowerUpManager } from '../items/PowerUpManager';
import { getMap, spawnPoints } from '../maps/MapFactory';
import { CollisionSystem } from '../physics/CollisionSystem';
import { PhysicsSystem } from '../physics/PhysicsSystem';
import { ActionSystem } from '../systems/ActionSystem';
import { ArenaManager } from '../systems/ArenaManager';
import { ScoreManager, type MatchResult } from '../systems/ScoreManager';

/**
 * Authoritative, deterministic match simulation. No DOM, no Phaser, no wall
 * clock: call `step()` at a fixed rate and read `snapshot()`. Given the same
 * MatchConfig and the same inputs it always produces the same match – which is
 * what makes unit tests, Daily Challenge seeds and a future authoritative server
 * possible.
 */
export class GameSession {
  readonly config: MatchConfig;
  readonly bus = new EventBus<GameEventMap>();
  readonly fighters: Fighter[] = [];
  readonly arena: ArenaManager;
  readonly powerUps: PowerUpManager;
  readonly bots = new Map<string, BotController>();

  phase: MatchPhase = 'countdown';
  tick = 0;
  /** Seconds since PLAYING started (match clock). */
  time = 0;
  countdownLeft: number = GAME.COUNTDOWN_SECONDS;
  lastCollisionCount = 0;

  private readonly rng: Rng;
  private readonly physics = new PhysicsSystem();
  private readonly collisions = new CollisionSystem();
  private readonly actions = new ActionSystem();
  private readonly pendingInputs = new Map<string, PlayerInput>();
  private result: MatchResult | null = null;
  private lastCountdownSecond = GAME.COUNTDOWN_SECONDS + 1;
  private endedInSuddenDeath = false;
  private shrinkWarning: number | null = null;
  private shrinkWarningUntil = 0;

  constructor(config: MatchConfig) {
    validateConfig(config);
    this.config = config;
    this.rng = new Rng(config.seed);
    const mapDef = getMap(config.mapId);
    this.arena = new ArenaManager(
      mapDef,
      config.duration,
      config.shrinkSpeed,
      config.modifiers,
      this.rng.fork('arena'),
    );
    this.powerUps = new PowerUpManager(
      this.rng.fork('items'),
      config.itemsEnabled,
      config.modifiers.itemSpawnMultiplier,
    );

    const spawns = spawnPoints(
      mapDef,
      config.participants.length,
      this.rng.fork('spawns'),
      this.arena.platforms.map((p) => ({ x: p.x, y: p.y })),
    );
    config.participants.forEach((p, i) => {
      const f = createFighter(p, spawns[i] ?? { x: 0, y: 0 });
      this.fighters.push(f);
      if (!p.isHuman) this.bots.set(f.id, new BotController(f, this.rng.fork(`bot:${p.id}`)));
    });
  }

  /** Emit start/spawn events. Separate from the constructor so listeners can attach first. */
  start(): void {
    this.emit('GAME_STARTED', {
      matchId: this.config.matchId,
      mapId: this.config.mapId,
      seed: this.config.seed,
      fighterCount: this.fighters.length,
    });
    for (const f of this.fighters) {
      this.emit('PLAYER_SPAWNED', {
        id: f.id,
        characterId: f.def.id,
        x: f.pos.x,
        y: f.pos.y,
        isHuman: f.isHuman,
      });
    }
  }

  readonly emit = <K extends keyof GameEventMap>(type: K, payload: GameEventMap[K]): void => {
    this.bus.emit(type, payload);
  };

  get ended(): boolean {
    return this.phase === 'ended';
  }

  /**
   * Queue input for a fighter. Movement is level-triggered (latest wins); buttons are
   * latched until the next tick consumes them, so a quick tap is never lost.
   */
  setInput(id: string, input: PlayerInput): void {
    const prev = this.pendingInputs.get(id);
    this.pendingInputs.set(id, {
      seq: input.seq,
      moveX: Number.isFinite(input.moveX) ? Math.max(-1, Math.min(1, input.moveX)) : 0,
      moveY: Number.isFinite(input.moveY) ? Math.max(-1, Math.min(1, input.moveY)) : 0,
      dash: input.dash || (prev?.dash ?? false),
      skill: input.skill || (prev?.skill ?? false),
      item: input.item || (prev?.item ?? false),
    });
  }

  fighter(id: string): Fighter | undefined {
    return this.fighters.find((f) => f.id === id);
  }

  /** Advance the simulation by exactly one fixed step. */
  step(): void {
    const dt = FIXED_DT;
    this.tick++;

    if (this.phase === 'countdown') {
      this.countdownLeft = Math.max(0, this.countdownLeft - dt);
      const sec = Math.ceil(this.countdownLeft);
      if (sec < this.lastCountdownSecond) {
        this.lastCountdownSecond = sec;
        this.emit('COUNTDOWN_TICK', { secondsLeft: sec });
      }
      for (const f of this.fighters) {
        f.prevPos.x = f.pos.x;
        f.prevPos.y = f.pos.y;
      }
      this.pendingInputs.clear();
      if (this.countdownLeft <= 0) {
        this.phase = 'playing';
        this.emit('PLAYING_STARTED', { tick: this.tick });
      }
      return;
    }

    if (this.phase === 'ended') {
      // Post-match: let bodies coast for the finishing animation, no rules applied.
      for (const f of this.fighters) {
        f.input = { ...EMPTY_INPUT };
        f.tickTimers(dt);
        this.physics.integrate(f, dt, { arena: this.arena, safeRadius: this.arena.safeRadiusAt(this.time) });
        if (f.falling) f.fallTimer += dt;
      }
      return;
    }

    this.time += dt;
    if (this.phase === 'playing' && this.time >= this.config.duration) {
      this.phase = 'suddenDeath';
      this.emit('SUDDEN_DEATH_STARTED', { tick: this.tick });
    }

    this.arena.update(this.time, dt, this.emit);
    const safeR = this.arena.safeRadiusAt(this.time);
    this.updateShrinkWarning();

    // ---- inputs (humans from the queue, bots from their controllers) ----
    const world = {
      fighters: this.fighters,
      arena: this.arena,
      items: this.powerUps.items,
      time: this.time,
      phase: this.phase,
      duration: this.config.duration,
    };
    for (const f of this.fighters) {
      if (!f.canAct) {
        f.input = { ...EMPTY_INPUT };
        continue;
      }
      const bot = this.bots.get(f.id);
      f.input = bot ? bot.update(world) : (this.pendingInputs.get(f.id) ?? { ...EMPTY_INPUT });
    }
    this.pendingInputs.clear();

    // ---- actions ----
    const ctx = {
      fighters: this.fighters,
      arena: this.arena,
      time: this.time,
      tick: this.tick,
      emit: this.emit,
    };
    for (const f of this.fighters) {
      f.tickTimers(dt);
      if (!f.canAct) continue;
      if (f.input.skill) this.actions.trySkill(f, ctx);
      if (f.input.dash) this.actions.tryDash(f, ctx);
      if (f.input.item) this.actions.tryUseItem(f, ctx);
    }
    this.actions.applyMagnets(ctx, dt);

    // ---- physics ----
    for (const f of this.fighters) this.physics.integrate(f, dt, { arena: this.arena, safeRadius: safeR });

    const opts = {
      tick: this.tick,
      knockbackMultiplier: this.config.modifiers.knockbackMultiplier,
      lowGravity: this.arena.lowGravity,
    };
    const { contacts, hits } = this.collisions.resolveFighters(this.fighters, opts);
    this.lastCollisionCount = this.collisions.collisionCount;
    for (const c of contacts) {
      this.emit('PLAYER_COLLIDED', { aId: c.a.id, bId: c.b.id, x: c.x, y: c.y, intensity: c.intensity });
    }
    for (const h of hits) {
      h.target.hitStun = PHYSICS.HIT_STUN;
      h.target.hitFlash = 0.25;
      h.target.lastHitBy = h.attacker.id;
      h.target.lastHitTick = this.tick;
      if (h.attacker.has('spring')) h.attacker.effects.delete('spring');
      if (h.attacker.dashTimer > 0) h.attacker.dashTimer = 0;
      this.emit('PLAYER_HIT', {
        attackerId: h.attacker.id,
        targetId: h.target.id,
        knockback: h.knockback,
        x: h.x,
        y: h.y,
      });
    }
    this.collisions.resolveObstacles(this.fighters, this.arena.obstacles);

    // ---- ground check → elimination ----
    const batch: Fighter[] = [];
    for (const f of this.fighters) {
      if (f.falling) {
        f.fallTimer += dt;
        continue;
      }
      if (!f.alive || f.airborne) continue;
      const g = this.arena.groundAt(f.pos.x, f.pos.y, safeR);
      if (!g.solid) {
        f.falling = true;
        f.fallTimer = 0;
        f.fallCause = g.cause;
        f.heldItem = null;
        f.effects.clear();
        batch.push(f);
        this.emit('PLAYER_FALLING', { id: f.id, x: f.pos.x, y: f.pos.y, cause: g.cause });
      }
    }
    if (batch.length > 0) {
      const elims = ScoreManager.eliminate(this.fighters, batch, this.tick, this.time);
      const remaining = this.fighters.filter((f) => f.alive).length;
      for (const e of elims) {
        this.emit('PLAYER_ELIMINATED', {
          id: e.fighter.id,
          byId: e.byId,
          placement: e.placement,
          tick: this.tick,
          cause: e.fighter.fallCause,
          remaining,
        });
        if (e.byId) {
          const k = this.fighter(e.byId);
          if (k) this.emit('SCORE_UPDATED', { id: k.id, knockouts: k.knockouts });
        }
      }
    }

    // ---- items ----
    this.powerUps.update(this.time, this.arena, this.fighters, this.emit);

    // ---- end check ----
    const alive = this.fighters.filter((f) => f.alive);
    if (alive.length <= 1) this.finish();
  }

  private updateShrinkWarning(): void {
    const next = this.arena.nextShrinkIn(this.time);
    if (next !== null && next <= GAME.SHRINK_ANNOUNCE_TIME) {
      this.shrinkWarning = next;
      this.shrinkWarningUntil = this.time + next + 1.5;
    } else if (this.time > this.shrinkWarningUntil) {
      this.shrinkWarning = null;
    } else {
      this.shrinkWarning = 0;
    }
  }

  private finish(): void {
    if (this.phase === 'ended') return; // never settle twice
    this.endedInSuddenDeath = this.phase === 'suddenDeath';
    this.phase = 'ended';
    for (const f of this.fighters) {
      if (f.alive) {
        f.victory = true;
        f.survivalTime = this.time;
      }
    }
    this.result = ScoreManager.buildResult(
      this.config.matchId,
      this.fighters,
      this.time,
      this.endedInSuddenDeath,
    );
    this.emit('GAME_ENDED', {
      matchId: this.config.matchId,
      winnerIds: this.result.winnerIds,
      draw: this.result.draw,
      tick: this.tick,
    });
  }

  getResult(): MatchResult | null {
    return this.result;
  }

  /** Run the simulation to completion without rendering (e.g. after the human is out). */
  fastForward(maxTicks: number = GAME.RESULT_FAST_FORWARD_MAX_TICKS): MatchResult {
    let n = 0;
    while (!this.ended && n < maxTicks) {
      this.step();
      n++;
    }
    if (!this.result) {
      // Safety net – cannot normally happen because sudden death always empties the arena.
      this.finish();
    }
    return this.result as MatchResult;
  }

  snapshot(): GameSnapshot {
    const alive = this.fighters.filter((f) => f.alive).length;
    const players: PlayerState[] = this.fighters.map((f) => ({
      id: f.id,
      name: f.name,
      characterId: f.def.id,
      skin: f.skin,
      isHuman: f.isHuman,
      x: f.pos.x,
      y: f.pos.y,
      vx: f.vel.x,
      vy: f.vel.y,
      radius: f.radius,
      facing: f.facing,
      alive: f.alive,
      anim: f.anim,
      fall: Math.min(1, f.fallTimer / PHYSICS.FALL_TIME),
      airborne: f.airborne,
      dashCooldown: f.dashCooldown,
      dashCooldownMax: PHYSICS.DASH_COOLDOWN,
      skillCooldown: f.skillCooldown,
      skillCooldownMax: f.def.skillCooldown,
      heldItem: f.heldItem,
      effects: [...f.effects].map(([kind, e]) => ({ kind, remaining: e.remaining, total: e.total })),
      knockouts: f.knockouts,
      placement: f.placement,
      botState: f.botState,
    }));
    return {
      match: {
        phase: this.phase,
        tick: this.tick,
        timeLeft: Math.max(0, this.config.duration - this.time),
        countdown: this.countdownLeft,
        aliveCount: alive,
        safeRadius: this.arena.safeRadiusAt(this.time),
        nextSafeRadius: this.arena.safeRadiusAt(this.time + GAME.TILE_WARNING_TIME),
        lowGravity: this.arena.lowGravity,
        shrinkWarning: this.shrinkWarning,
      },
      players,
      items: this.powerUps.items.map((it) => ({
        id: it.id,
        type: it.type,
        x: it.x,
        y: it.y,
        remaining: it.expiresAt - this.time,
      })),
    };
  }

  /** Release all listeners and references. */
  destroy(): void {
    this.bus.clear();
    this.pendingInputs.clear();
    this.bots.clear();
    this.collisions.reset();
  }
}

export function validateConfig(config: MatchConfig): void {
  if (config.participants.length < 2) throw new Error('A match needs at least 2 participants');
  if (config.participants.length > GAME.MAX_BOTS + 1) throw new Error('Too many participants');
  const ids = new Set(config.participants.map((p) => p.id));
  if (ids.size !== config.participants.length) throw new Error('Participant ids must be unique');
  if (!(config.duration >= 15 && config.duration <= 300)) throw new Error('Invalid duration');
  if (config.participants.filter((p) => p.isHuman).length > 1) {
    throw new Error('Local matches support a single human player');
  }
}
