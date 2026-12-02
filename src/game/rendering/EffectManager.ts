/**
 * Pooled, renderer-agnostic particle system. Particles are plain objects reused
 * from a fixed pool (no per-frame allocation); the renderer draws them.
 */
export type ParticleShape = 'dot' | 'ring' | 'square' | 'star';

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  grow: number;
  color: number;
  alpha: number;
  shape: ParticleShape;
  drag: number;
  gravity: number;
  spin: number;
  angle: number;
}

export class EffectManager {
  readonly pool: Particle[];
  private cursor = 0;
  activeCount = 0;

  constructor(
    public capacity: number,
    private readonly rand: () => number = Math.random,
  ) {
    this.pool = Array.from({ length: capacity }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 1,
      size: 4,
      grow: 0,
      color: 0xffffff,
      alpha: 1,
      shape: 'dot' as ParticleShape,
      drag: 0,
      gravity: 0,
      spin: 0,
      angle: 0,
    }));
  }

  /** Limit live particles (low-quality mode). Extra particles simply are not spawned. */
  budget = Infinity;

  spawn(p: Partial<Particle> & { x: number; y: number }): void {
    if (this.activeCount >= Math.min(this.budget, this.capacity)) return;
    // Find a free slot (round-robin).
    for (let n = 0; n < this.capacity; n++) {
      const i = (this.cursor + n) % this.capacity;
      const slot = this.pool[i] as Particle;
      if (slot.active) continue;
      this.cursor = (i + 1) % this.capacity;
      slot.active = true;
      slot.x = p.x;
      slot.y = p.y;
      slot.vx = p.vx ?? 0;
      slot.vy = p.vy ?? 0;
      slot.maxLife = p.maxLife ?? 0.5;
      slot.life = slot.maxLife;
      slot.size = p.size ?? 4;
      slot.grow = p.grow ?? 0;
      slot.color = p.color ?? 0xffffff;
      slot.alpha = p.alpha ?? 1;
      slot.shape = p.shape ?? 'dot';
      slot.drag = p.drag ?? 2;
      slot.gravity = p.gravity ?? 0;
      slot.spin = p.spin ?? 0;
      slot.angle = p.angle ?? 0;
      this.activeCount++;
      return;
    }
  }

  burst(
    x: number,
    y: number,
    count: number,
    opts: Partial<Particle> & { speed?: number; spread?: number; dirX?: number; dirY?: number },
  ): void {
    const speed = opts.speed ?? 200;
    const spread = opts.spread ?? Math.PI * 2;
    const base = opts.dirX !== undefined && opts.dirY !== undefined ? Math.atan2(opts.dirY, opts.dirX) : 0;
    for (let i = 0; i < count; i++) {
      const a = base + (this.rand() - 0.5) * spread;
      const s = speed * (0.4 + this.rand() * 0.8);
      this.spawn({
        ...opts,
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        maxLife: (opts.maxLife ?? 0.5) * (0.7 + this.rand() * 0.6),
        angle: this.rand() * Math.PI * 2,
      });
    }
  }

  update(dt: number): void {
    let n = 0;
    for (const p of this.pool) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      n++;
      const decay = Math.exp(-p.drag * dt);
      p.vx *= decay;
      p.vy = p.vy * decay + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.size = Math.max(0, p.size + p.grow * dt);
      p.angle += p.spin * dt;
    }
    this.activeCount = n;
  }

  clear(): void {
    for (const p of this.pool) p.active = false;
    this.activeCount = 0;
  }
}

export const hexToNum = (hex: string): number => parseInt(hex.replace('#', ''), 16);
