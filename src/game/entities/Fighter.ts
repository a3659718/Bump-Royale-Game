import { CHARACTERS, SKILLS, type CharacterDef } from '../../config/characters.config';
import { ITEM_TUNING } from '../../config/items.config';
import { PHYSICS } from '../../config/physics.config';
import { EMPTY_INPUT, type ParticipantConfig, type PlayerInput } from '../../networking/protocol';
import type { Difficulty, EffectKind, FighterAnim, ItemType } from '../../types/game';
import type { Vec2 } from '../../utils/vec';

export interface ActiveEffect {
  remaining: number;
  total: number;
}

/**
 * A participant in the match. Pure data + derived stats; behaviour lives in the
 * systems (PhysicsSystem, CollisionSystem, ...). No rendering code here.
 */
export class Fighter {
  readonly id: string;
  readonly name: string;
  readonly def: CharacterDef;
  readonly skin: number;
  readonly isHuman: boolean;
  readonly difficulty: Difficulty;

  pos: Vec2;
  prevPos: Vec2;
  vel: Vec2 = { x: 0, y: 0 };
  /** Facing angle in radians (last movement direction). */
  facing = 0;

  alive = true;
  /** True once the fighter has left the ground (elimination is committed). */
  falling = false;
  fallTimer = 0;
  fallCause: 'edge' | 'hole' | 'lava' = 'edge';
  victory = false;

  dashTimer = 0;
  dashCooldown = 0;
  /** Knockback multiplier of the dash currently in progress. */
  dashKnock = 1;
  skillCooldown = 0;
  hitStun = 0;
  /** Fox blink: brief intangibility. */
  intangible = 0;
  /** Visual-only timers. */
  hitFlash = 0;
  skillFlash = 0;

  heldItem: ItemType | null = null;
  readonly effects = new Map<EffectKind, ActiveEffect>();

  lastHitBy: string | null = null;
  lastHitTick = -Infinity;

  input: PlayerInput = { ...EMPTY_INPUT };

  // Stats for results
  knockouts = 0;
  itemsCollected = 0;
  dashCount = 0;
  skillCount = 0;
  placement: number | null = null;
  eliminatedTick: number | null = null;
  eliminatedBy: string | null = null;
  survivalTime = 0;

  botState: string | null = null;

  constructor(cfg: ParticipantConfig, spawn: Vec2) {
    this.id = cfg.id;
    this.name = cfg.name;
    this.def = CHARACTERS[cfg.characterId];
    this.skin = cfg.skin;
    this.isHuman = cfg.isHuman;
    this.difficulty = cfg.difficulty;
    this.pos = { ...spawn };
    this.prevPos = { ...spawn };
    this.facing = Math.atan2(-spawn.y, -spawn.x);
  }

  has(kind: EffectKind): boolean {
    const e = this.effects.get(kind);
    return !!e && e.remaining > 0;
  }

  /** Apply a timed effect. Re-applying refreshes the timer – effects never stack. */
  addEffect(kind: EffectKind, duration: number): void {
    // Giant and shrink are mutually exclusive.
    if (kind === 'giant') this.effects.delete('shrink');
    if (kind === 'shrink') this.effects.delete('giant');
    this.effects.set(kind, { remaining: duration, total: duration });
  }

  skillActive(): boolean {
    return this.has('skill');
  }

  get radius(): number {
    let r = PHYSICS.BASE_RADIUS;
    if (this.has('giant')) r *= ITEM_TUNING.giant.radiusMultiplier;
    if (this.has('shrink')) r *= ITEM_TUNING.shrink.radiusMultiplier;
    return r;
  }

  get mass(): number {
    let m = this.def.mass;
    if (this.def.skill === 'heavy' && this.skillActive()) m *= SKILLS.heavy.massMultiplier;
    if (this.has('giant')) m *= ITEM_TUNING.giant.massMultiplier;
    if (this.has('shrink')) m *= ITEM_TUNING.shrink.massMultiplier;
    return m;
  }

  get maxSpeed(): number {
    let s = 1;
    if (this.has('speed')) s *= ITEM_TUNING.speed.speedMultiplier;
    if (this.has('giant')) s *= ITEM_TUNING.giant.speedMultiplier;
    if (this.has('shrink')) s *= ITEM_TUNING.shrink.speedMultiplier;
    if (this.skillActive()) {
      if (this.def.skill === 'heavy') s *= SKILLS.heavy.speedMultiplier;
      if (this.def.skill === 'shell') s *= SKILLS.shell.speedMultiplier;
      if (this.def.skill === 'phase') s *= SKILLS.phase.speedMultiplier;
    }
    s = Math.min(s, ITEM_TUNING.maxSpeedMultiplier);
    return this.def.baseSpeed * s;
  }

  get acceleration(): number {
    let a = this.def.acceleration;
    if (this.has('speed')) a *= ITEM_TUNING.speed.accelMultiplier;
    if (this.has('shrink')) a *= ITEM_TUNING.shrink.accelMultiplier;
    if (this.def.skill === 'grip' && this.skillActive()) a *= SKILLS.grip.accelBonus;
    return a;
  }

  /** 0..0.9 fraction of incoming knockback ignored. */
  get resistance(): number {
    let r = this.def.knockbackResistance;
    if (this.skillActive()) {
      if (this.def.skill === 'heavy') r += SKILLS.heavy.resistanceBonus;
      if (this.def.skill === 'shell') r = Math.max(r, SKILLS.shell.resistance);
    }
    if (this.has('shield')) r = Math.max(r, ITEM_TUNING.shield.resistance);
    return Math.min(0.9, Math.max(0, r));
  }

  /** Fraction of an attacker's push reflected back at them. */
  get reflect(): number {
    let r = 0;
    if (this.def.skill === 'shell' && this.skillActive()) r = SKILLS.shell.reflect;
    if (this.has('shield')) r = Math.max(r, ITEM_TUNING.shield.reflect);
    return r;
  }

  get airborne(): boolean {
    return this.has('airborne');
  }

  /** Whether this fighter currently collides with other fighters. */
  get tangible(): boolean {
    if (!this.alive || this.falling) return false;
    if (this.airborne) return false;
    if (this.intangible > 0) return false;
    if (this.def.skill === 'phase' && this.skillActive()) return false;
    return true;
  }

  /** Whether the fighter can act (move, dash, use skills/items). */
  get canAct(): boolean {
    return this.alive && !this.falling;
  }

  get anim(): FighterAnim {
    if (this.victory) return 'victory';
    if (this.falling) return this.fallTimer >= PHYSICS.FALL_TIME ? 'eliminated' : 'falling';
    if (!this.alive) return 'eliminated';
    if (this.hitFlash > 0) return 'hit';
    if (this.dashTimer > 0) return 'dashing';
    if (this.skillFlash > 0) return 'skill';
    if (Math.hypot(this.vel.x, this.vel.y) > 25) return 'moving';
    return 'idle';
  }

  tickTimers(dt: number): void {
    if (this.dashTimer > 0) this.dashTimer = Math.max(0, this.dashTimer - dt);
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if (this.skillCooldown > 0) this.skillCooldown = Math.max(0, this.skillCooldown - dt);
    if (this.hitStun > 0) this.hitStun = Math.max(0, this.hitStun - dt);
    if (this.intangible > 0) this.intangible = Math.max(0, this.intangible - dt);
    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt);
    if (this.skillFlash > 0) this.skillFlash = Math.max(0, this.skillFlash - dt);
    for (const [k, e] of this.effects) {
      e.remaining -= dt;
      if (e.remaining <= 0) this.effects.delete(k);
    }
  }
}

export function createFighter(cfg: ParticipantConfig, spawn: Vec2): Fighter {
  if (!CHARACTERS[cfg.characterId]) throw new Error(`Unknown character ${cfg.characterId}`);
  return new Fighter(cfg, spawn);
}
