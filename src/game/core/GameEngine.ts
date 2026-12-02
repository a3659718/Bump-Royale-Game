import { GAME } from '../../config/game.config';
import { FIXED_DT, PHYSICS } from '../../config/physics.config';
import { LocalGameAdapter } from '../../networking/NetworkAdapter';
import type { GameSnapshot, MatchConfig, PlayerState } from '../../networking/protocol';
import type { Settings } from '../../storage/schema';
import type { MatchPhase } from '../../types/game';
import { audio, type MusicTheme } from '../audio/AudioManager';
import type { GameEventMap } from '../events/events';
import { InputManager, type MetaAction } from '../input/InputManager';
import type { MatchResult } from '../systems/ScoreManager';
import type { GameSession } from './GameSession';

export interface FeedEntry {
  id: number;
  kind: 'ko' | 'self' | 'lava';
  a: string | null;
  b: string;
  involvesMe: boolean;
}

export type Banner =
  | { kind: 'shrinkIn'; n: number }
  | { kind: 'shrinking' }
  | { kind: 'suddenDeath' }
  | { kind: 'lowGravity' }
  | { kind: 'beltsReverse' }
  | { kind: 'shipTilt' }
  | { kind: 'go' };

export interface DebugInfo {
  fps: number;
  frameMs: number;
  entities: number;
  bodies: number;
  particles: number;
  collisions: number;
  tick: number;
  botStates: string[];
  memoryMb: number | null;
}

export interface HudState {
  phase: MatchPhase;
  timeLeft: number;
  countdown: number;
  alive: number;
  total: number;
  me: PlayerState | null;
  feed: FeedEntry[];
  banner: Banner | null;
  meOut: boolean;
  myPlacement: number | null;
  paused: boolean;
  debug: DebugInfo | null;
}

export interface EngineCallbacks {
  onHud: (hud: HudState) => void;
  onPhase: (phase: MatchPhase) => void;
  onEnd: (result: MatchResult) => void;
  onMeta: (action: MetaAction) => void;
  onError: (err: unknown) => void;
}

/** Visual effect requests produced from simulation events, consumed by the renderer. */
export type FxEvent =
  | { kind: 'dash'; id: string; x: number; y: number; dirX: number; dirY: number; empowered: boolean }
  | { kind: 'bump'; x: number; y: number; intensity: number }
  | { kind: 'hit'; x: number; y: number; power: number; involvesMe: boolean }
  | { kind: 'fall'; x: number; y: number; cause: 'edge' | 'hole' | 'lava' }
  | { kind: 'skill'; id: string; x: number; y: number }
  | { kind: 'pickup'; x: number; y: number; color: string }
  | { kind: 'bomb'; x: number; y: number }
  | { kind: 'tileDrop'; x: number; y: number }
  | { kind: 'warning'; x: number; y: number; radius: number }
  | { kind: 'victory'; x: number; y: number };

export interface Renderer {
  render(session: GameSession, alpha: number, realDt: number): void;
  fx(e: FxEvent): void;
  stats(): { particles: number; fps: number };
  destroy(): void;
}

const THEME_BY_AMBIENT: Record<string, MusicTheme> = {
  meadow: 'meadow',
  wind: 'wind',
  lava: 'lava',
  space: 'space',
  sky: 'sky',
};

/**
 * Hosts a match: owns the network adapter (local simulation), drives the fixed
 * timestep from the renderer's frame callback, translates simulation events into
 * audio / visual effects / HUD updates, and handles pause, slow motion and
 * end-of-match flow. Contains no drawing code.
 */
export class GameEngine {
  readonly adapter = new LocalGameAdapter();
  readonly input: InputManager;
  readonly humanId: string | null;
  private renderer: Renderer | null = null;
  private accumulator = 0;
  private paused = false;
  private destroyed = false;
  private timeScale = 1;
  private slowMoUntil = 0;
  private clock = 0;
  private hudTimer = 0;
  private feed: FeedEntry[] = [];
  private feedId = 0;
  private banner: Banner | null = null;
  private bannerUntil = 0;
  private endReported = false;
  private endAt: number | null = null;
  private meOut = false;
  private lastPhase: MatchPhase = 'countdown';
  private unsub: (() => void)[] = [];
  private frameTimes: number[] = [];
  private settings: Settings;

  constructor(
    readonly config: MatchConfig,
    settings: Settings,
    private readonly cb: EngineCallbacks,
  ) {
    this.settings = settings;
    this.input = new InputManager(settings.keys);
    this.input.onMeta = (a) => cb.onMeta(a);
    this.humanId = config.participants.find((p) => p.isHuman)?.id ?? null;
    this.adapter.connect(config);
    this.wireEvents();
  }

  get session(): GameSession {
    return this.adapter.localSession;
  }

  get isPaused(): boolean {
    return this.paused;
  }

  attachRenderer(r: Renderer): void {
    this.renderer = r;
  }

  start(): void {
    this.input.attach(window);
    this.adapter.start();
    audio.startMusic(THEME_BY_AMBIENT[this.session.arena.def.ambient] ?? 'meadow');
    this.emitHud();
  }

  updateSettings(s: Settings): void {
    this.settings = s;
    this.input.setBindings(s.keys);
  }

  private wireEvents(): void {
    const on = <K extends keyof GameEventMap>(t: K, fn: (p: GameEventMap[K]) => void) =>
      this.unsub.push(this.adapter.on(t, fn));
    const nameOf = (id: string | null) => (id ? (this.session.fighter(id)?.name ?? '?') : null);

    on('COUNTDOWN_TICK', (p) => {
      if (p.secondsLeft > 0) audio.play('countdown');
    });
    on('PLAYING_STARTED', () => {
      audio.play('go');
      this.setBanner({ kind: 'go' }, 1);
    });
    on('SUDDEN_DEATH_STARTED', () => {
      audio.play('warning');
      this.setBanner({ kind: 'suddenDeath' }, 2.5);
    });
    on('ARENA_SHRINK_WARNING', (p) => {
      audio.play('warning');
      this.setBanner({ kind: 'shrinkIn', n: Math.ceil(p.startsIn) }, p.startsIn);
    });
    on('ARENA_SHRINK_STARTED', () => this.setBanner({ kind: 'shrinking' }, 1.8));
    on('HAZARD_ACTIVATED', (p) => {
      if (p.kind === 'lowGravity') this.setBanner({ kind: 'lowGravity' }, 2);
      if (p.kind === 'conveyors') this.setBanner({ kind: 'beltsReverse' }, 2);
      if (p.kind === 'tiltWarning') {
        audio.play('warning');
        this.setBanner({ kind: 'shipTilt' }, 2.5);
      }
    });
    on('HAZARD_WARNING', (p) => this.renderer?.fx({ kind: 'warning', x: p.x, y: p.y, radius: p.radius }));
    on('PLAYER_DASHED', (p) => {
      if (p.id === this.humanId || this.nearHuman(p.x, p.y)) audio.play('dash');
      this.renderer?.fx({ kind: 'dash', ...p });
    });
    on('PLAYER_COLLIDED', (p) => {
      if (p.intensity > 120) {
        audio.play('bump', p.intensity / 500);
        this.renderer?.fx({ kind: 'bump', x: p.x, y: p.y, intensity: p.intensity });
      }
    });
    on('PLAYER_HIT', (p) => {
      const involvesMe = p.targetId === this.humanId || p.attackerId === this.humanId;
      this.renderer?.fx({ kind: 'hit', x: p.x, y: p.y, power: p.knockback, involvesMe });
    });
    on('SKILL_ACTIVATED', (p) => {
      if (p.id === this.humanId || this.nearHuman(p.x, p.y)) audio.play('skill');
      this.renderer?.fx({ kind: 'skill', id: p.id, x: p.x, y: p.y });
    });
    on('ITEM_COLLECTED', (p) => {
      if (p.byId === this.humanId) audio.play('pickup');
      this.renderer?.fx({ kind: 'pickup', x: p.x, y: p.y, color: '#ffffff' });
    });
    on('ITEM_USED', (p) => {
      if (p.type === 'bomb') {
        audio.play('bomb');
        this.renderer?.fx({ kind: 'bomb', x: p.x, y: p.y });
      } else if (p.byId === this.humanId) audio.play('skill');
    });
    on('TILE_DROPPED', (p) => this.renderer?.fx({ kind: 'tileDrop', x: p.x, y: p.y }));
    on('PLAYER_FALLING', (p) => this.renderer?.fx({ kind: 'fall', x: p.x, y: p.y, cause: p.cause }));
    on('PLAYER_ELIMINATED', (p) => {
      audio.play('eliminated');
      const kind: FeedEntry['kind'] = p.byId ? 'ko' : p.cause === 'lava' ? 'lava' : 'self';
      this.feed.push({
        id: ++this.feedId,
        kind,
        a: nameOf(p.byId),
        b: nameOf(p.id) ?? '?',
        involvesMe: p.id === this.humanId || p.byId === this.humanId,
      });
      if (this.feed.length > 5) this.feed.shift();
      if (p.id === this.humanId) this.meOut = true;
      // Slow motion on the final elimination (skipped with reduced motion).
      if (p.remaining <= 1 && !this.settings.reducedMotion) this.slowMoUntil = this.clock + 1.1;
      this.emitHud();
    });
    on('GAME_ENDED', (p) => {
      this.endAt = this.clock + (this.settings.reducedMotion ? 1.2 : 2.2);
      const won = this.humanId !== null && p.winnerIds.includes(this.humanId);
      audio.play(won ? 'victory' : 'defeat');
      for (const id of p.winnerIds) {
        const f = this.session.fighter(id);
        if (f) this.renderer?.fx({ kind: 'victory', x: f.pos.x, y: f.pos.y });
      }
    });
  }

  private nearHuman(x: number, y: number): boolean {
    if (!this.humanId) return true;
    const me = this.session.fighter(this.humanId);
    if (!me || !me.alive) return true;
    return Math.hypot(me.pos.x - x, me.pos.y - y) < 320;
  }

  private setBanner(b: Banner, seconds: number): void {
    this.banner = b;
    this.bannerUntil = this.clock + seconds;
  }

  /**
   * Called once per rendered frame with the real elapsed time. Runs as many fixed
   * simulation steps as needed – frame rate never changes simulation speed.
   */
  frame(realDtMs: number): void {
    if (this.destroyed) return;
    try {
      const realDt = Math.min(0.25, Math.max(0, realDtMs / 1000));
      this.frameTimes.push(realDtMs);
      if (this.frameTimes.length > 60) this.frameTimes.shift();
      this.clock += realDt;

      if (!this.paused) {
        this.timeScale = this.clock < this.slowMoUntil ? 0.35 : 1;
        this.accumulator += realDt * this.timeScale;
        let steps = 0;
        while (this.accumulator >= FIXED_DT && steps < PHYSICS.MAX_STEPS_PER_FRAME) {
          if (this.humanId && !this.session.ended) this.adapter.sendInput(this.humanId, this.input.sample());
          this.adapter.advance(1);
          this.accumulator -= FIXED_DT;
          steps++;
        }
        if (steps === PHYSICS.MAX_STEPS_PER_FRAME) this.accumulator = Math.min(this.accumulator, FIXED_DT);
        this.input.enabled = !this.session.ended && this.session.phase !== 'countdown';
      }

      const phase = this.session.phase;
      if (phase !== this.lastPhase) {
        this.lastPhase = phase;
        this.cb.onPhase(phase);
      }

      this.renderer?.render(this.session, this.paused ? 1 : this.accumulator / FIXED_DT, realDt);

      this.hudTimer += realDt;
      if (this.hudTimer >= 1 / GAME.HUD_UPDATE_HZ) {
        this.hudTimer = 0;
        this.emitHud();
      }

      if (this.endAt !== null && this.clock >= this.endAt) this.reportEnd();
    } catch (err) {
      this.cb.onError(err);
    }
  }

  private reportEnd(): void {
    if (this.endReported) return; // never settle the same match twice
    const result = this.adapter.result();
    if (!result) return;
    this.endReported = true;
    this.input.enabled = false;
    this.cb.onEnd(result);
  }

  /** After the human is knocked out: simulate the rest instantly and show results. */
  skipToResults(): void {
    if (this.endReported) return;
    const result = this.adapter.fastForward();
    this.endReported = true;
    this.input.enabled = false;
    this.cb.onPhase('ended');
    this.cb.onEnd(result);
  }

  /**
   * The page is being hidden or closed. If the human is already knocked out their result is final,
   * so settle the match now (instantly simulating the rest) — otherwise closing the tab while
   * spectating would throw away the XP, coins and stats of that match. Returns true if it settled.
   */
  settleIfHumanOut(): boolean {
    if (this.endReported || !this.meOut || this.session.ended) return false;
    this.skipToResults();
    return true;
  }

  pause(): void {
    if (this.paused || this.session.ended) return;
    this.paused = true;
    this.input.clear(); // the simulation simply stops stepping while paused
    this.session.emit('GAME_PAUSED', { tick: this.session.tick });
    this.emitHud();
  }

  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.accumulator = 0;
    this.session.emit('GAME_RESUMED', { tick: this.session.tick });
    this.emitHud();
  }

  private emitHud(): void {
    if (this.destroyed) return;
    const snap: GameSnapshot = this.adapter.snapshot();
    const me = snap.players.find((p) => p.id === this.humanId) ?? null;
    if (this.clock > this.bannerUntil) this.banner = null;
    if (this.banner === null && snap.match.lowGravity && this.session.phase !== 'ended') {
      this.banner = { kind: 'lowGravity' };
      this.bannerUntil = this.clock + 0.3;
    }
    let debug: DebugInfo | null = null;
    if (this.settings.debug) {
      const avg = this.frameTimes.reduce((a, b) => a + b, 0) / Math.max(1, this.frameTimes.length);
      const perf = performance as Performance & { memory?: { usedJSHeapSize: number } };
      const rs = this.renderer?.stats();
      debug = {
        fps: rs?.fps ?? (avg > 0 ? 1000 / avg : 0),
        frameMs: avg,
        entities:
          snap.players.length +
          snap.items.length +
          this.session.arena.obstacles.length +
          this.session.arena.platforms.length,
        bodies: snap.players.filter((p) => p.alive).length + this.session.arena.obstacles.length,
        particles: rs?.particles ?? 0,
        collisions: this.session.lastCollisionCount,
        tick: snap.match.tick,
        botStates: snap.players
          .filter((p) => !p.isHuman && p.alive)
          .map((p) => `${p.name}:${p.botState ?? '-'}`),
        memoryMb: perf.memory ? perf.memory.usedJSHeapSize / 1048576 : null,
      };
    }
    this.cb.onHud({
      phase: snap.match.phase,
      timeLeft: snap.match.timeLeft,
      countdown: snap.match.countdown,
      alive: snap.match.aliveCount,
      total: snap.players.length,
      me,
      feed: [...this.feed],
      banner: this.banner,
      meOut: this.meOut,
      myPlacement: me?.placement ?? null,
      paused: this.paused,
      debug,
    });
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const u of this.unsub) u();
    this.unsub = [];
    this.input.detach();
    this.input.onMeta = null;
    this.renderer?.destroy();
    this.renderer = null;
    this.adapter.disconnect();
    audio.startMusic('menu');
  }
}
