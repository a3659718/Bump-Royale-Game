import { SKILLS } from '../../config/characters.config';
import { ITEMS, ITEM_TUNING } from '../../config/items.config';
import { PHYSICS } from '../../config/physics.config';
import { clampLen } from '../../utils/vec';
import type { Fighter } from '../entities/Fighter';
import type { GameEventMap } from '../events/events';
import type { ArenaManager } from './ArenaManager';

type Emit = <K extends keyof GameEventMap>(type: K, payload: GameEventMap[K]) => void;

export interface ActionContext {
  fighters: readonly Fighter[];
  arena: ArenaManager;
  time: number;
  tick: number;
  emit: Emit;
}

/** Facing/input direction used for dashes and blinks. */
function actionDir(f: Fighter): { x: number; y: number } {
  const l = Math.hypot(f.input.moveX, f.input.moveY);
  if (l > 0.2) return { x: f.input.moveX / l, y: f.input.moveY / l };
  return { x: Math.cos(f.facing), y: Math.sin(f.facing) };
}

/**
 * Dash, character skill and held-item activation. All cooldown checks live here
 * and apply identically to humans and bots.
 */
export class ActionSystem {
  tryDash(f: Fighter, ctx: ActionContext): boolean {
    if (!f.canAct || f.dashCooldown > 0 || f.dashTimer > 0 || f.airborne) return false;
    const dir = actionDir(f);
    let speedMul = PHYSICS.DASH_SPEED_MULTIPLIER * f.def.dashPower;
    let knock = PHYSICS.DASH_KNOCKBACK_MULTIPLIER * f.def.dashPower;
    let empowered = false;
    if (f.def.skill === 'turboCharge' && f.skillActive()) {
      speedMul *= SKILLS.turboCharge.dashSpeedMultiplier;
      knock *= SKILLS.turboCharge.dashKnockMultiplier;
      f.effects.delete('skill');
      empowered = true;
    }
    if (f.has('superDash')) {
      speedMul *= ITEM_TUNING.superDash.dashSpeedMultiplier;
      knock *= ITEM_TUNING.superDash.dashKnockMultiplier;
      f.effects.delete('superDash');
      empowered = true;
    }
    const speed = f.maxSpeed * speedMul;
    f.vel.x = dir.x * speed;
    f.vel.y = dir.y * speed;
    clampLen(f.vel, PHYSICS.MAX_VELOCITY);
    f.dashTimer = PHYSICS.DASH_DURATION;
    f.dashCooldown = PHYSICS.DASH_COOLDOWN;
    f.dashKnock = knock;
    f.facing = Math.atan2(dir.y, dir.x);
    f.dashCount++;
    ctx.emit('PLAYER_DASHED', { id: f.id, x: f.pos.x, y: f.pos.y, dirX: dir.x, dirY: dir.y, empowered });
    return true;
  }

  trySkill(f: Fighter, ctx: ActionContext): boolean {
    if (!f.canAct || f.skillCooldown > 0) return false;
    const def = f.def;
    switch (def.skill) {
      case 'heavy':
      case 'shell':
      case 'grip':
      case 'phase':
      case 'turboCharge':
      case 'magnet':
        f.addEffect('skill', def.skillDuration);
        break;
      case 'blink': {
        const dir = actionDir(f);
        f.pos.x += dir.x * SKILLS.blink.distance;
        f.pos.y += dir.y * SKILLS.blink.distance;
        f.prevPos.x = f.pos.x;
        f.prevPos.y = f.pos.y;
        f.vel.x = dir.x * f.maxSpeed * 0.6;
        f.vel.y = dir.y * f.maxSpeed * 0.6;
        f.intangible = SKILLS.blink.intangible;
        f.hitStun = 0;
        break;
      }
      case 'hop':
        f.addEffect('airborne', def.skillDuration);
        break;
    }
    f.skillCooldown = def.skillCooldown;
    f.skillFlash = 0.35;
    f.skillCount++;
    ctx.emit('SKILL_ACTIVATED', { id: f.id, characterId: def.id, x: f.pos.x, y: f.pos.y });
    return true;
  }

  tryUseItem(f: Fighter, ctx: ActionContext): boolean {
    if (!f.canAct || !f.heldItem) return false;
    const type = f.heldItem;
    f.heldItem = null;
    switch (type) {
      case 'bomb': {
        const { radius, impulse } = ITEM_TUNING.bomb;
        for (const o of ctx.fighters) {
          if (o === f || !o.tangible) continue;
          const dx = o.pos.x - f.pos.x;
          const dy = o.pos.y - f.pos.y;
          const d = Math.hypot(dx, dy);
          if (d > radius) continue;
          const nx = d > 1e-6 ? dx / d : 1;
          const ny = d > 1e-6 ? dy / d : 0;
          const power = (impulse * (1 - (d / radius) * 0.5) * (1 - o.resistance)) / Math.sqrt(o.mass);
          o.vel.x += nx * power;
          o.vel.y += ny * power;
          clampLen(o.vel, PHYSICS.MAX_VELOCITY);
          o.hitStun = PHYSICS.HIT_STUN;
          o.hitFlash = 0.25;
          o.lastHitBy = f.id;
          o.lastHitTick = ctx.tick;
          ctx.emit('PLAYER_HIT', {
            attackerId: f.id,
            targetId: o.id,
            knockback: power,
            x: o.pos.x,
            y: o.pos.y,
          });
        }
        break;
      }
      case 'iceTrap':
        ctx.arena.addIceZone(f.pos.x, f.pos.y, ITEM_TUNING.iceTrap.radius, ctx.time + ITEMS.iceTrap.duration);
        break;
      case 'magnet':
        f.addEffect('magnetPull', ITEMS.magnet.duration);
        break;
      default:
        // Instant items are never held.
        break;
    }
    ctx.emit('ITEM_USED', { type, byId: f.id, x: f.pos.x, y: f.pos.y });
    return true;
  }

  /** Continuous pulls from Robo Cat's skill and the Magnet item. */
  applyMagnets(ctx: ActionContext, dt: number): void {
    for (const src of ctx.fighters) {
      if (!src.canAct) continue;
      const skillMagnet = src.def.skill === 'magnet' && src.skillActive();
      const itemMagnet = src.has('magnetPull');
      if (!skillMagnet && !itemMagnet) continue;
      const radius = itemMagnet ? ITEM_TUNING.magnet.radius : SKILLS.magnet.radius;
      const pull = itemMagnet ? ITEM_TUNING.magnet.pull : SKILLS.magnet.pull;
      for (const o of ctx.fighters) {
        if (o === src || !o.tangible) continue;
        const dx = src.pos.x - o.pos.x;
        const dy = src.pos.y - o.pos.y;
        const d = Math.hypot(dx, dy);
        if (d > radius || d < 1) continue;
        const k = (pull * (1 - o.resistance) * dt) / o.mass;
        o.vel.x += (dx / d) * k;
        o.vel.y += (dy / d) * k;
      }
    }
  }
}
