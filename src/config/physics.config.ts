/**
 * Physics tuning. All values are in world units (1 unit ≈ 1 px at zoom 1) and seconds.
 * The simulation runs at a fixed step (FIXED_DT) regardless of render frame rate.
 */
export const PHYSICS = {
  /** Simulation tick rate (Hz). */
  TICK_RATE: 60,
  /** Max simulation steps per rendered frame (prevents the spiral of death). */
  MAX_STEPS_PER_FRAME: 5,

  BASE_RADIUS: 26,
  /** Ground linear damping per second (exponential decay of velocity when coasting). */
  GROUND_DAMPING: 3.0,
  /** Damping on ice surfaces. */
  ICE_DAMPING: 1.8,
  /** Acceleration multiplier on ice (less traction). */
  ICE_ACCEL_FACTOR: 0.5,
  /** Extra damping applied to speed above the fighter's max running speed. */
  OVERSPEED_DAMPING: 2.2,

  /** Absolute cap on any body's speed – guarantees no tunnelling (cap * dt < radius). */
  MAX_VELOCITY: 1000,
  /** Cap on the velocity change a single collision can add. */
  MAX_KNOCKBACK: 900,

  /** Coefficient of restitution between fighters. */
  RESTITUTION: 0.5,
  /** Bonus knockback = KNOCKBACK_BONUS * attacker approach speed * modifiers. */
  KNOCKBACK_BONUS: 0.28,
  /** Ignore bonus knockback for approach speeds below this (gentle touches). */
  MIN_BONK_SPEED: 60,
  /** A pair of fighters cannot receive bonus knockback twice within this window. */
  PAIR_HIT_COOLDOWN: 0.18,
  /** Positional correction slop (units) to avoid jitter. */
  OVERLAP_SLOP: 0.5,
  /** Collision solver iterations per tick. */
  SOLVER_ITERATIONS: 2,

  /** After being hit, movement control is reduced for this long. */
  HIT_STUN: 0.3,
  HIT_STUN_CONTROL: 0.25,

  /** Knock-out credit window: an elimination counts for the last hitter within this time. */
  KO_CREDIT_WINDOW: 4,
  /** Time between leaving the ground and elimination (falling animation). */
  FALL_TIME: 0.6,

  DASH_DURATION: 0.18,
  DASH_COOLDOWN: 2.0,
  DASH_SPEED_MULTIPLIER: 2.5,
  DASH_KNOCKBACK_MULTIPLIER: 1.8,

  BUMPER_RESTITUTION: 0.8,
  BUMPER_KICK: 260,

  LOW_GRAVITY_DAMPING_FACTOR: 0.6,
  LOW_GRAVITY_ACCEL_FACTOR: 0.6,
  LOW_GRAVITY_KNOCKBACK_FACTOR: 1.1,
} as const;

export const FIXED_DT = 1 / PHYSICS.TICK_RATE;
