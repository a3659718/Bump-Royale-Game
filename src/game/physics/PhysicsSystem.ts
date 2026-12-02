import { SKILLS } from '../../config/characters.config';
import { PHYSICS } from '../../config/physics.config';
import { clampLen } from '../../utils/vec';
import type { Fighter } from '../entities/Fighter';
import type { ArenaManager } from '../systems/ArenaManager';

export interface PhysicsEnv {
  arena: ArenaManager;
  safeRadius: number;
}

/**
 * Semi-implicit Euler integration with a fixed timestep. This is the ONLY place
 * fighter positions are integrated (Phaser physics is not used, so there are
 * never two competing integrators).
 */
export class PhysicsSystem {
  /** Integrate one fighter for one fixed step. */
  integrate(f: Fighter, dt: number, env: PhysicsEnv): void {
    f.prevPos.x = f.pos.x;
    f.prevPos.y = f.pos.y;

    if (f.falling || !f.alive) {
      // Keep drifting while falling (purely visual – elimination already committed).
      f.pos.x += f.vel.x * dt;
      f.pos.y += f.vel.y * dt;
      f.vel.x *= 0.92;
      f.vel.y *= 0.92;
      return;
    }

    const ground = env.arena.groundAt(f.pos.x, f.pos.y, env.safeRadius);
    const airborne = f.airborne;
    const gripping = f.def.skill === 'grip' && f.skillActive();
    const iceFactor = !airborne && ground.solid && ground.ice && !gripping ? f.def.iceSensitivity : 0;

    let damping = PHYSICS.GROUND_DAMPING + (PHYSICS.ICE_DAMPING - PHYSICS.GROUND_DAMPING) * iceFactor;
    let accelFactor = 1 + (PHYSICS.ICE_ACCEL_FACTOR - 1) * iceFactor;
    if (gripping) damping += SKILLS.grip.dampingBonus;
    if (airborne) {
      damping = 0.8;
      accelFactor = 0.5;
    }
    if (env.arena.lowGravity) {
      damping *= PHYSICS.LOW_GRAVITY_DAMPING_FACTOR;
      accelFactor *= PHYSICS.LOW_GRAVITY_ACCEL_FACTOR;
    }

    const dashing = f.dashTimer > 0;
    const maxSpeed = f.maxSpeed;

    // Player-driven acceleration, capped so input can never exceed max running speed
    // (knockback/dash may exceed it and then decays).
    const mx = f.input.moveX;
    const my = f.input.moveY;
    const mLen = Math.hypot(mx, my);
    if (!dashing && mLen > 0.01) {
      const nx = mx / mLen;
      const ny = my / mLen;
      const control = f.hitStun > 0 ? PHYSICS.HIT_STUN_CONTROL : 1;
      const wish = maxSpeed * Math.min(1, mLen);
      const current = f.vel.x * nx + f.vel.y * ny;
      const add = wish - current;
      if (add > 0) {
        const a = Math.min(f.acceleration * accelFactor * control * dt, add);
        f.vel.x += nx * a;
        f.vel.y += ny * a;
      }
      f.facing = Math.atan2(ny, nx);
    }

    // Environmental forces.
    if (!airborne) {
      const wind = env.arena.windForceAt(f.pos.x, f.pos.y);
      if (wind) {
        f.vel.x += wind.x * dt;
        f.vel.y += wind.y * dt;
      }
      const tilt = env.arena.tiltForce();
      if (tilt) {
        f.vel.x += tilt.x * dt;
        f.vel.y += tilt.y * dt;
      }
    }

    if (!dashing) {
      const decay = Math.exp(-damping * dt);
      f.vel.x *= decay;
      f.vel.y *= decay;
      const speed = Math.hypot(f.vel.x, f.vel.y);
      if (speed > maxSpeed) {
        const target = maxSpeed + (speed - maxSpeed) * Math.exp(-PHYSICS.OVERSPEED_DAMPING * dt);
        const k = target / speed;
        f.vel.x *= k;
        f.vel.y *= k;
      }
    }

    clampLen(f.vel, PHYSICS.MAX_VELOCITY);

    f.pos.x += f.vel.x * dt;
    f.pos.y += f.vel.y * dt;

    // Moving platforms carry whoever stands on them.
    if (!airborne && ground.solid && ground.platform) {
      f.pos.x += ground.platform.dx;
      f.pos.y += ground.platform.dy;
    }
    // Conveyor belts carry whoever stands on them (Candy Factory).
    if (!airborne && ground.solid && !ground.platform && env.arena.belts.length > 0) {
      const belt = env.arena.conveyorAt(f.pos.x, f.pos.y);
      if (belt) {
        f.pos.x += belt.x * dt;
        f.pos.y += belt.y * dt;
      }
    }
  }
}
