import Phaser from 'phaser';
import { CHARACTERS } from '../../config/characters.config';
import { GAME } from '../../config/game.config';
import { ITEMS, ITEM_TUNING, ITEM_TYPES } from '../../config/items.config';
import { GRID_SIZE, TILE_SIZE, type MapTheme } from '../../config/maps.config';
import { PHYSICS } from '../../config/physics.config';
import type { Settings } from '../../storage/schema';
import type { FxEvent, GameEngine, Renderer } from '../core/GameEngine';
import type { GameSession } from '../core/GameSession';
import type { Fighter } from '../entities/Fighter';
import { tileCenter } from '../maps/MapFactory';
import {
  BODY_R,
  characterSvg,
  characterTextureKey,
  itemSvg,
  itemTextureKey,
  svgDataUri,
} from '../rendering/art';
import { EffectManager, hexToNum, type Particle } from '../rendering/EffectManager';
import { ATLAS_SCALE, buildAtlas, type AtlasFrame } from '../rendering/TileAtlas';
import { HoleKind } from '../systems/ArenaManager';
import type { CharacterId } from '../../types/game';

const DECO_BY_PATTERN: Record<MapTheme['pattern'], (h: number) => AtlasFrame | null> = {
  grass: (h) => ((h & 3) === 0 ? 'decoGrass' : (h & 15) === 5 ? 'decoFlower' : null),
  ice: (h) => ((h & 3) === 1 ? 'decoIce' : null),
  rock: (h) => ((h & 3) !== 0 ? 'decoRock' : null),
  metal: () => 'decoMetal',
  wood: () => 'decoWood',
  sand: (h) => ((h & 3) === 2 ? 'decoSand' : null),
  cloud: (h) => ((h & 3) === 0 ? 'decoCloud' : null),
  candy: (h) => ((h & 3) === 3 ? 'decoCandy' : null),
};

const TEX_SIZE = 192;
const TEX_BODY_R = (BODY_R / 128) * TEX_SIZE;
const FONT =
  'ui-rounded, "Nunito", "Segoe UI", "Noto Sans TC", "Microsoft JhengHei", "Hiragino Sans", "Yu Gothic UI", ' +
  '"Meiryo", "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif';

interface FighterView {
  container: Phaser.GameObjects.Container;
  shadow: Phaser.GameObjects.Ellipse;
  body: Phaser.GameObjects.Image;
  fx: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  marker: Phaser.GameObjects.Graphics | null;
  victoryT: number;
}

export interface SceneDeps {
  engine: GameEngine;
  settings: Settings;
  youLabel: string;
  onReady: () => void;
  onError: (e: unknown) => void;
}

/** Load SVG strings into Phaser canvas textures without using the XHR loader (keeps CSP strict). */
function loadSvgTexture(scene: Phaser.Scene, key: string, svgText: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (scene.textures.exists(key)) return resolve();
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = TEX_SIZE;
      canvas.height = TEX_SIZE;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('2d context unavailable'));
      ctx.drawImage(img, 0, 0, TEX_SIZE, TEX_SIZE);
      if (!scene.textures.exists(key)) scene.textures.addCanvas(key, canvas);
      resolve();
    };
    img.onerror = () => reject(new Error(`Failed to load texture ${key}`));
    img.src = svgDataUri(svgText);
  });
}

/** Reuses Blitter bobs frame to frame (no per-frame allocation, all drawn as quads). */
class BobPool {
  private bobs: Phaser.GameObjects.Bob[] = [];
  private used = 0;
  constructor(
    private readonly blitter: Phaser.GameObjects.Blitter,
    private readonly scale: number,
  ) {}
  begin(): void {
    this.used = 0;
  }
  /** Position in world units (top-left). */
  put(x: number, y: number, frame: AtlasFrame, alpha = 1): void {
    const bx = x * this.scale;
    const by = y * this.scale;
    let bob = this.bobs[this.used];
    if (!bob) {
      bob = this.blitter.create(bx, by, frame);
      this.bobs.push(bob);
    } else {
      bob.reset(bx, by, frame);
    }
    bob.setAlpha(alpha);
    this.used++;
  }
  end(): void {
    for (let i = this.used; i < this.bobs.length; i++)
      (this.bobs[i] as Phaser.GameObjects.Bob).setVisible(false);
  }
}

const PARTICLE_FRAME: Record<Particle['shape'], { frame: AtlasFrame; radius: number }> = {
  dot: { frame: 'pDot', radius: 30 },
  ring: { frame: 'pRing', radius: 58 },
  square: { frame: 'pSquare', radius: 28 },
  star: { frame: 'pStar', radius: 30 },
};

export class ArenaScene extends Phaser.Scene implements Renderer {
  private deps!: SceneDeps;
  private ready = false;
  private particles!: EffectManager;
  private atlasKey = 'arena-atlas';
  private atlasScale = 1;
  private tilePool!: BobPool;
  private warnPool!: BobPool;
  private platPool!: BobPool;
  private overlayG!: Phaser.GameObjects.Graphics;
  private zoneG!: Phaser.GameObjects.Graphics;
  private obstacleG!: Phaser.GameObjects.Graphics;
  private particleImages: Phaser.GameObjects.Image[] = [];
  private decorImages: { img: Phaser.GameObjects.Image; v: number; phase: number }[] = [];
  private fighterViews = new Map<string, FighterView>();
  private itemViews = new Map<number, Phaser.GameObjects.Image>();
  private drawnTileVersion = -1;
  private t = 0;
  private theme!: MapTheme;
  private fpsSmoothed = 60;

  constructor() {
    super({ key: 'arena' });
  }

  init(deps: SceneDeps): void {
    this.deps = deps;
  }

  create(): void {
    const { engine, settings } = this.deps;
    const session = engine.session;
    this.theme = session.arena.def.theme;
    this.particles = new EffectManager(settings.lowQuality ? 90 : 260);
    if (settings.reducedMotion) this.particles.budget = 120;

    this.cameras.main.setBackgroundColor(this.theme.voidColor);
    // The atlas is drawn at world size: Phaser's Blitter ignores its own scale on BOTH
    // renderers (WebGL bobs use the raw frame size), so a supersampled atlas would draw
    // every tile at 2x and the floor would no longer match the physics.
    const S = ATLAS_SCALE;
    this.atlasScale = S;
    buildAtlas(this, this.atlasKey, this.theme, S);
    const blit = (depth: number) => this.add.blitter(0, 0, this.atlasKey).setDepth(depth);
    this.tilePool = new BobPool(blit(1), S);
    this.warnPool = new BobPool(blit(2), S);
    this.platPool = new BobPool(blit(3), S);
    this.overlayG = this.add.graphics().setDepth(2.5);
    this.zoneG = this.add.graphics().setDepth(4);
    this.obstacleG = this.add.graphics().setDepth(6);
    for (let i = 0; i < this.particles.capacity; i++) {
      this.particleImages.push(this.add.image(0, 0, this.atlasKey, 'pDot').setVisible(false).setDepth(50));
    }

    // Background decoration (sprites, created once).
    const rnd = new Phaser.Math.RandomDataGenerator([String(session.config.seed)]);
    const mapId = session.arena.def.id;
    const decoCount = settings.lowQuality ? 18 : 46;
    const decoFrame: AtlasFrame =
      mapId === 'space'
        ? 'star'
        : mapId === 'lava'
          ? 'ember'
          : mapId === 'frozen' || mapId === 'pirate'
            ? 'ripple'
            : 'cloud';
    for (let i = 0; i < decoCount; i++) {
      const img = this.add
        .image(rnd.between(-950, 950), rnd.between(-750, 750), this.atlasKey, decoFrame)
        .setScale((decoFrame === 'star' ? rnd.realInRange(0.3, 0.9) : rnd.realInRange(0.6, 1.5)) * (2 / S))
        .setDepth(0.5)
        .setAlpha(decoFrame === 'star' ? 0.8 : 1);
      this.decorImages.push({ img, v: rnd.realInRange(4, 18), phase: rnd.realInRange(0, 6.28) });
    }

    this.layout();
    this.scale.on('resize', this.layout, this);

    const keys: Promise<void>[] = [];
    const needed = new Set<string>();
    for (const f of session.fighters) {
      const key = characterTextureKey(f.def.id, f.skin);
      if (!needed.has(key)) {
        needed.add(key);
        keys.push(loadSvgTexture(this, key, characterSvg(f.def.id, f.skin)));
      }
    }
    for (const type of ITEM_TYPES) keys.push(loadSvgTexture(this, itemTextureKey(type), itemSvg(type)));
    Promise.all(keys)
      .then(() => {
        if (!this.sys || !this.sys.isActive()) return;
        for (const f of session.fighters) this.createFighterView(f);
        engine.attachRenderer(this);
        this.ready = true;
        this.deps.onReady();
      })
      .catch((e) => this.deps.onError(e));

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
    this.events.once(Phaser.Scenes.Events.DESTROY, () => this.cleanup());
  }

  /** Fixed logical view box always fits the screen: every device sees the same arena area. */
  layout(): void {
    const cam = this.cameras.main;
    const w = this.scale.width;
    const h = this.scale.height;
    cam.setSize(w, h);
    cam.setZoom(Math.min(w / GAME.VIEW_WIDTH, h / GAME.VIEW_HEIGHT));
    cam.centerOn(0, 0);
  }

  private createFighterView(f: Fighter): void {
    const shadow = this.add.ellipse(
      0,
      f.radius * 0.55,
      PHYSICS.BASE_RADIUS * 1.8,
      PHYSICS.BASE_RADIUS * 0.7,
      0x000000,
      0.22,
    );
    const body = this.add.image(0, 0, characterTextureKey(f.def.id, f.skin));
    const fx = this.add.graphics();
    const label = this.add
      .text(0, -f.radius - 10, f.isHuman ? `${this.deps.youLabel} · ${f.name}` : f.name, {
        fontFamily: FONT,
        fontSize: '15px',
        fontStyle: 'bold',
        color: f.isHuman ? '#fff6a8' : '#ffffff',
        stroke: '#1d1d3b',
        strokeThickness: 4,
      })
      .setOrigin(0.5, 1);
    let marker: Phaser.GameObjects.Graphics | null = null;
    const children: Phaser.GameObjects.GameObject[] = [shadow, fx, body, label];
    if (f.isHuman) {
      marker = this.add.graphics();
      children.push(marker);
    }
    const container = this.add.container(f.pos.x, f.pos.y, children).setDepth(10);
    this.fighterViews.set(f.id, { container, shadow, body, fx, label, marker, victoryT: 0 });
  }

  private lastFrameAt = 0;

  update(): void {
    // Use real elapsed time (Phaser substitutes a nominal delta after slow frames, which
    // would make the game run in slow motion). The engine owns the fixed-step simulation
    // and calls render() back.
    const now = performance.now();
    const delta = this.lastFrameAt === 0 ? 16.67 : now - this.lastFrameAt;
    this.lastFrameAt = now;
    this.deps.engine.frame(delta);
  }

  // ------------------------------------------------------------------ render

  render(session: GameSession, alpha: number, realDt: number): void {
    if (!this.ready) return;
    this.t += realDt;
    const fps = this.game.loop.actualFps;
    if (Number.isFinite(fps) && fps > 0) this.fpsSmoothed = this.fpsSmoothed * 0.9 + fps * 0.1;
    const arena = session.arena;
    const safeR = arena.safeRadiusAt(session.time);
    const nextR = arena.safeRadiusAt(session.time + GAME.TILE_WARNING_TIME);
    const reduced = this.deps.settings.reducedMotion;

    this.drawBackground(realDt, arena.lowGravity);
    if (arena.tileVersion !== this.drawnTileVersion) {
      this.drawnTileVersion = arena.tileVersion;
      this.drawTiles(session, safeR);
    }
    this.drawWarnings(session, safeR, nextR, reduced);
    this.drawPlatforms(session, safeR, nextR);
    this.drawZones(session, reduced);
    this.drawObstacles(session);
    this.drawItems(session, reduced);
    for (const f of session.fighters) this.drawFighter(f, alpha, realDt, session);
    this.particles.update(realDt);
    this.drawParticles();
  }

  private drawBackground(dt: number, lowGravity: boolean): void {
    const reduced = this.deps.settings.reducedMotion;
    const id = this.deps.engine.session.arena.def.id;
    if (!reduced) {
      for (const d of this.decorImages) {
        if (id === 'space') d.img.setAlpha(0.35 + 0.5 * (0.5 + 0.5 * Math.sin(this.t * d.v * 0.3 + d.phase)));
        else if (id === 'lava') d.img.setAlpha(0.5 + 0.4 * Math.sin(this.t * 2 + d.phase));
        else if (id !== 'frozen') {
          d.img.x += d.v * dt;
          if (d.img.x > 1000) d.img.x = -1000;
        }
      }
    }
    const g = this.overlayG;
    g.clear();
    if (lowGravity) {
      g.fillStyle(0x8a7dff, 0.12);
      g.fillRect(-1200, -1000, 2400, 2000);
    }
  }

  private drawTiles(session: GameSession, safeR: number): void {
    const a = session.arena;
    const half = TILE_SIZE / 2;
    const pool = this.tilePool;
    const deco = DECO_BY_PATTERN[this.theme.pattern];
    pool.begin();
    // 1) side faces (floating-island depth), 2) tops, 3) decorations
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < a.grid.base.length; i++) {
        const ix = i % GRID_SIZE;
        const iy = Math.floor(i / GRID_SIZE);
        const x = tileCenter(ix) - half;
        const y = tileCenter(iy) - half;
        const inside = (a.grid.centerDist[i] as number) <= safeR;
        if (a.holeKind[i] === HoleKind.Lava && inside) {
          if (pass === 1) pool.put(x, y, 'lava');
          continue;
        }
        if (!a.tileSolid(i, safeR)) continue;
        const onBelt = a.belts.length > 0 && a.conveyorAt(x + half, y + half) !== null;
        if (pass === 0) pool.put(x, y + 7, 'edge');
        else if (pass === 1) {
          pool.put(x, y, onBelt ? 'belt' : (ix + iy) % 2 === 0 ? 'top0' : 'top1');
          if (this.theme.pattern !== 'ice' && a.isIce(x + half, y + half)) pool.put(x, y, 'ice');
        } else {
          if (onBelt) continue;
          const h = ((ix * 73856093) ^ (iy * 19349663)) >>> 0;
          const frame = deco(h);
          if (frame) pool.put(x, y, frame);
        }
      }
    }
    pool.end();
  }

  private drawWarnings(session: GameSession, safeR: number, nextR: number, reduced: boolean): void {
    const a = session.arena;
    const pool = this.warnPool;
    const pulse = reduced ? 0.6 : 0.4 + 0.4 * (0.5 + 0.5 * Math.sin(this.t * 10));
    const half = TILE_SIZE / 2;
    pool.begin();
    for (let i = 0; i < a.grid.base.length; i++) {
      if (!a.tileSolid(i, safeR)) continue;
      const pending = (a.warnAt[i] as number) > 0;
      const shrinking = (a.grid.centerDist[i] as number) > nextR;
      if (!pending && !shrinking) continue;
      const x = tileCenter(i % GRID_SIZE) - half;
      const y = tileCenter(Math.floor(i / GRID_SIZE)) - half;
      const frame: AtlasFrame = pending
        ? a.pendingKind[i] === HoleKind.Lava
          ? 'warnLava'
          : 'warnPending'
        : 'warn';
      pool.put(x, y, frame, pulse);
    }
    pool.end();
    // Upcoming safe-zone boundary (dashed circle).
    if (nextR < safeR - 1) {
      const g = this.overlayG;
      g.lineStyle(4, 0xff2d55, 0.85);
      const segs = 64;
      const rot = reduced ? 0 : this.t * 0.2;
      for (let k = 0; k < segs; k += 2) {
        const a0 = (k / segs) * Math.PI * 2 + rot;
        const a1 = ((k + 1) / segs) * Math.PI * 2 + rot;
        g.lineBetween(Math.cos(a0) * nextR, Math.sin(a0) * nextR, Math.cos(a1) * nextR, Math.sin(a1) * nextR);
      }
    }
  }

  private drawPlatforms(session: GameSession, safeR: number, nextR: number): void {
    const a = session.arena;
    if (a.platforms.length === 0) return;
    const pool = this.platPool;
    const half = TILE_SIZE / 2;
    pool.begin();
    for (let pass = 0; pass < 3; pass++) {
      for (const p of a.platforms) {
        const cols = Math.round(p.w / TILE_SIZE);
        const rows = Math.round(p.h / TILE_SIZE);
        for (let cx = 0; cx < cols; cx++) {
          for (let cy = 0; cy < rows; cy++) {
            const x = p.x - p.w / 2 + (cx + 0.5) * TILE_SIZE;
            const y = p.y - p.h / 2 + (cy + 0.5) * TILE_SIZE;
            const d = Math.hypot(x, y);
            if (d > safeR) continue;
            if (pass === 0) pool.put(x - half, y - half + 7, 'edge');
            else if (pass === 1) pool.put(x - half, y - half, (cx + cy) % 2 ? 'top0' : 'top1');
            else {
              pool.put(x - half, y - half, 'decoWood');
              if (d > nextR) pool.put(x - half, y - half, 'warn', 0.55);
            }
          }
        }
      }
    }
    pool.end();
  }

  private drawZones(session: GameSession, reduced: boolean): void {
    const g = this.zoneG;
    g.clear();
    const a = session.arena;
    for (const z of a.iceZones) {
      g.fillStyle(0x9eeaff, 0.45);
      g.fillCircle(z.x, z.y, z.r);
      g.lineStyle(3, 0xffffff, 0.8);
      g.strokeCircle(z.x, z.y, z.r);
    }
    this.drawBelts(session, reduced);
    this.drawTilt(session, reduced);
    if (a.windActive || a.windWarning) {
      for (const z of a.windZones) {
        g.fillStyle(0xffffff, a.windActive ? 0.18 : 0.06);
        g.fillRect(z.x, z.y, z.w, z.h);
        g.lineStyle(3, 0xffffff, a.windActive ? 0.7 : 0.9);
        g.strokeRect(z.x, z.y, z.w, z.h);
        if (a.windActive) {
          const len = Math.hypot(z.fx, z.fy) || 1;
          const dx = z.fx / len;
          const dy = z.fy / len;
          const off = reduced ? 0 : (this.t * 120) % 40;
          for (let i = 0; i < 6; i++) {
            const bx = z.x + ((i * 47) % z.w);
            const by = z.y + z.h / 2 + ((i * 29) % z.h) - z.h / 2;
            const sx = bx + dx * off;
            const sy = by + dy * off;
            g.lineStyle(3, 0xffffff, 0.8);
            g.lineBetween(sx, sy, sx + dx * 18, sy + dy * 18);
            g.fillStyle(0xffffff, 0.8);
            g.fillTriangle(
              sx + dx * 24,
              sy + dy * 24,
              sx + dx * 14 - dy * 6,
              sy + dy * 14 + dx * 6,
              sx + dx * 14 + dy * 6,
              sy + dy * 14 - dx * 6,
            );
          }
        }
      }
    }
  }

  /**
   * Tilting deck: the low side of the ship darkens and big arrows slide toward it. During the warning
   * the arrows blink red so players can get to the high side in time.
   */
  private drawTilt(session: GameSession, reduced: boolean): void {
    const a = session.arena;
    if (!a.tiltActive && !a.tiltWarning) return;
    const g = this.zoneG;
    const dir = a.tiltDir;
    const R = Math.min(a.safeRadiusAt(session.time), a.fullRadius);
    // The deck's own extent (the shading must not spill over the sea).
    const terr = a.def.terrain;
    const halfW = Math.min(R, terr.kind === 'superellipse' ? terr.rx : R);
    const halfH = Math.min(R, terr.kind === 'superellipse' ? terr.ry : R);
    if (a.tiltActive) {
      // Shade the floor tiles on the low half (the side dipping toward the sea), darker toward the edge.
      const safeR = a.safeRadiusAt(session.time);
      const half = TILE_SIZE / 2;
      for (let band = 0; band < 4; band++) {
        g.fillStyle(0x0b3d66, 0.07 + band * 0.05);
        for (let k = 0; k < a.grid.base.length; k++) {
          const y = tileCenter(Math.floor(k / GRID_SIZE));
          if (y * dir <= 0 || Math.min(3, Math.floor((4 * Math.abs(y)) / halfH)) !== band) continue;
          if (!a.tileSolid(k, safeR)) continue;
          g.fillRect(tileCenter(k % GRID_SIZE) - half, y - half, TILE_SIZE, TILE_SIZE);
        }
      }
    }
    const blink = a.tiltWarning && (reduced || Math.floor(this.t * 5) % 2 === 0);
    const color = a.tiltActive ? 0xffffff : blink ? 0xff2d55 : 0xffffff;
    const alpha = a.tiltActive ? 0.55 : 0.85;
    const off = reduced || !a.tiltActive ? 0 : (this.t * 60) % 60;
    g.fillStyle(color, alpha);
    for (let x = -halfW + 70; x <= halfW - 70; x += 140) {
      for (const base of [-90, 30]) {
        const y = (base + off) * dir;
        // Chevron pointing toward +dir·y.
        g.fillTriangle(x, y + dir * 26, x - 22, y - dir * 6, x + 22, y - dir * 6);
      }
    }
  }

  /** Chevrons scrolling along each conveyor; they flash red before the belts reverse. */
  private drawBelts(session: GameSession, reduced: boolean): void {
    const a = session.arena;
    if (a.belts.length === 0) return;
    const g = this.zoneG;
    const safeR = a.safeRadiusAt(session.time);
    const warn = a.conveyorWarning;
    const blink = warn && (reduced || Math.floor(this.t * 6) % 2 === 0);
    const color = blink ? 0xff2d55 : 0xffffff;
    const spacing = 32;
    const off = reduced ? 0 : (this.t * a.conveyorSpeed) % spacing;
    for (const b of a.belts) {
      const dx = b.dx * a.conveyorSign;
      const dy = b.dy * a.conveyorSign;
      const horizontal = b.dx !== 0;
      const len = horizontal ? b.w : b.h;
      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;
      for (let s = -len / 2 + off; s < len / 2; s += spacing) {
        const px = horizontal ? cx + s * Math.sign(dx || 1) : cx;
        const py = horizontal ? cy : cy + s * Math.sign(dy || 1);
        if (Math.hypot(px, py) > safeR) continue;
        g.fillStyle(color, warn ? 0.95 : 0.75);
        g.fillTriangle(
          px + dx * 9,
          py + dy * 9,
          px - dx * 5 - dy * 9,
          py - dy * 5 + dx * 9,
          px - dx * 5 + dy * 9,
          py - dy * 5 - dx * 9,
        );
      }
    }
  }

  private drawObstacles(session: GameSession): void {
    const g = this.obstacleG;
    g.clear();
    for (const o of session.arena.obstacles) {
      if (o.kind === 'bumper') {
        g.fillStyle(0x000000, 0.2);
        g.fillEllipse(o.x, o.y + o.r * 0.6, o.r * 2, o.r * 0.8);
        g.fillStyle(0xff4fa3, 1);
        g.fillCircle(o.x, o.y, o.r);
        g.lineStyle(5, 0xffffff, 1);
        g.strokeCircle(o.x, o.y, o.r - 4);
        const rot = this.deps.settings.reducedMotion ? 0 : this.t * 3;
        g.fillStyle(0xffffff, 1);
        for (let k = 0; k < 5; k++) {
          const a0 = rot + (k / 5) * Math.PI * 2;
          g.fillTriangle(
            o.x + Math.cos(a0) * o.r * 0.55,
            o.y + Math.sin(a0) * o.r * 0.55,
            o.x + Math.cos(a0 + 0.5) * o.r * 0.2,
            o.y + Math.sin(a0 + 0.5) * o.r * 0.2,
            o.x + Math.cos(a0 - 0.5) * o.r * 0.2,
            o.y + Math.sin(a0 - 0.5) * o.r * 0.2,
          );
        }
      } else {
        g.fillStyle(0x000000, 0.2);
        g.fillEllipse(o.x, o.y + o.r * 0.6, o.r * 2, o.r * 0.8);
        g.fillStyle(0x8d5524, 1);
        g.fillCircle(o.x, o.y, o.r);
        g.lineStyle(4, 0x5d3a1a, 1);
        g.strokeCircle(o.x, o.y, o.r);
        g.strokeCircle(o.x, o.y, o.r * 0.55);
      }
    }
  }

  private drawItems(session: GameSession, reduced: boolean): void {
    const seen = new Set<number>();
    const g = this.zoneG;
    for (const it of session.powerUps.items) {
      seen.add(it.id);
      let img = this.itemViews.get(it.id);
      if (!img) {
        img = this.add.image(it.x, it.y, itemTextureKey(it.type)).setDepth(5);
        img.setDisplaySize(GAME.ITEM_PICKUP_RADIUS * 1.6, GAME.ITEM_PICKUP_RADIUS * 1.6);
        this.itemViews.set(it.id, img);
      }
      const remaining = it.expiresAt - session.time;
      const bob = reduced ? 0 : Math.sin(this.t * 4 + it.id) * 4;
      img.setPosition(it.x, it.y - 6 + bob);
      const blink = remaining < 2 ? (reduced ? 0.5 : Math.sin(this.t * 18) > 0 ? 1 : 0.35) : 1;
      img.setAlpha(blink);
      // Glow ring (activation type shown by ring style: solid = instant, dashed = manual).
      const color = hexToNum(ITEMS[it.type].color);
      const pulse = reduced ? 0.5 : 0.35 + 0.25 * Math.sin(this.t * 5 + it.id);
      g.fillStyle(color, pulse * 0.6);
      g.fillCircle(it.x, it.y + 4, GAME.ITEM_PICKUP_RADIUS);
      if (ITEMS[it.type].activation === 'manual') {
        g.lineStyle(3, 0xffffff, 0.9);
        for (let s = 0; s < 12; s += 2) {
          const a0 = (s / 12) * Math.PI * 2;
          const a1 = ((s + 1) / 12) * Math.PI * 2;
          const r = GAME.ITEM_PICKUP_RADIUS + 4;
          g.lineBetween(
            it.x + Math.cos(a0) * r,
            it.y + 4 + Math.sin(a0) * r,
            it.x + Math.cos(a1) * r,
            it.y + 4 + Math.sin(a1) * r,
          );
        }
      }
      if (this.deps.settings.colorblind) {
        g.fillStyle(0x000000, 0.7);
        g.fillCircle(it.x + 16, it.y - 18, 9);
      }
    }
    for (const [id, img] of this.itemViews) {
      if (!seen.has(id)) {
        img.destroy();
        this.itemViews.delete(id);
      }
    }
  }

  private drawFighter(f: Fighter, alpha: number, dt: number, session: GameSession): void {
    const v = this.fighterViews.get(f.id);
    if (!v) return;
    const reduced = this.deps.settings.reducedMotion;
    const x = f.prevPos.x + (f.pos.x - f.prevPos.x) * alpha;
    const y = f.prevPos.y + (f.pos.y - f.prevPos.y) * alpha;
    const c = v.container;
    c.setPosition(x, y);
    c.setDepth(10 + (y + 1000) / 2000);

    const fall = Math.min(1, f.fallTimer / PHYSICS.FALL_TIME);
    if (f.falling && fall >= 1) {
      c.setVisible(false);
      return;
    }
    c.setVisible(true);

    const r = f.radius;
    const baseScale = r / TEX_BODY_R;
    const anim = CHARACTERS[f.def.id].animation;
    let sx = baseScale;
    let sy = baseScale;
    let bodyY = 0;
    let rot = 0;
    let a = 1;
    const speed = Math.hypot(f.vel.x, f.vel.y);

    if (f.falling) {
      const k = 1 - fall * 0.75;
      sx *= k;
      sy *= k;
      a = 1 - fall;
      rot = reduced ? 0 : fall * 4;
      bodyY = fall * 10;
    } else if (f.victory) {
      v.victoryT += dt;
      bodyY = reduced ? 0 : -Math.abs(Math.sin(v.victoryT * 6)) * 14;
    } else {
      if (!reduced) {
        const bob = Math.sin(this.t * anim.idleBobSpeed * 2 + f.id.length) * anim.idleBobAmount;
        sy *= 1 + bob;
        sx *= 1 - bob * 0.5;
      }
      if (f.dashTimer > 0 && !reduced) {
        const k = anim.squash * 1.6;
        const ax = Math.abs(f.vel.x) / (speed || 1);
        sx *= 1 + k * ax - k * (1 - ax) * 0.5;
        sy *= 1 + k * (1 - ax) - k * ax * 0.5;
      } else if (speed > 30 && !reduced) {
        const k = Math.min(1, speed / 300) * anim.squash * 0.5;
        sy *= 1 - k * 0.5;
        sx *= 1 + k * 0.3;
      }
      if (f.airborne) {
        const e = f.effects.get('airborne');
        const p = e ? 1 - e.remaining / e.total : 0;
        const hgt = Math.sin(p * Math.PI);
        bodyY = -hgt * 26;
        sx *= 1 + hgt * 0.2;
        sy *= 1 + hgt * 0.2;
      }
      if (f.def.skill === 'phase' && f.skillActive()) a = 0.45;
      if (f.intangible > 0) a = 0.5;
    }

    v.body.setScale(sx, sy);
    v.body.setY(bodyY);
    v.body.setRotation(rot);
    v.body.setAlpha(a);
    if (f.hitFlash > 0 && !f.falling) v.body.setTintFill(0xffffff);
    else v.body.clearTint();

    v.shadow.setVisible(!f.falling);
    const shadowScale = (r / PHYSICS.BASE_RADIUS) * (f.airborne ? 0.7 : 1);
    if (v.shadow.scaleX !== shadowScale) v.shadow.setScale(shadowScale);
    v.shadow.setPosition(0, r * 0.62);
    v.label.setY(-r - 10 + bodyY * 0.5);
    v.label.setAlpha(f.falling ? 1 - fall : 1);

    // Effect rings
    const g = v.fx;
    g.clear();
    if (!f.falling) {
      if (f.has('shield') || (f.def.skill === 'shell' && f.skillActive())) {
        g.fillStyle(0x4dabf7, 0.22);
        g.fillCircle(0, bodyY, r + 9);
        g.lineStyle(3, 0x9bd4ff, 0.95);
        g.strokeCircle(0, bodyY, r + 9);
      }
      if (f.def.skill === 'heavy' && f.skillActive()) {
        g.lineStyle(6, 0x8d6e63, 0.9);
        g.strokeCircle(0, bodyY, r + 5);
      }
      if (f.def.skill === 'grip' && f.skillActive()) {
        g.lineStyle(3, 0x7cf0ff, 0.9);
        for (let k = 0; k < 8; k++) {
          const an = (k / 8) * Math.PI * 2;
          g.lineBetween(
            Math.cos(an) * (r + 2),
            Math.sin(an) * (r + 2),
            Math.cos(an) * (r + 9),
            Math.sin(an) * (r + 9),
          );
        }
      }
      if ((f.def.skill === 'magnet' && f.skillActive()) || f.has('magnetPull')) {
        const rad = f.has('magnetPull') ? ITEM_TUNING.magnet.radius : 240;
        const ph = reduced ? 0.5 : (this.t * 1.5) % 1;
        g.lineStyle(3, 0x9775fa, 0.6 * (1 - ph));
        g.strokeCircle(0, 0, rad * (1 - ph));
        g.lineStyle(2, 0x9775fa, 0.35);
        g.strokeCircle(0, 0, rad);
      }
      if (f.def.skill === 'turboCharge' && f.skillActive()) {
        g.lineStyle(4, 0xff7aa2, 0.9);
        g.strokeCircle(0, bodyY, r + 6);
      }
      if (f.has('superDash')) {
        g.lineStyle(4, 0xf783ac, 0.9);
        g.strokeCircle(0, bodyY, r + 4);
      }
      if (f.has('spring')) {
        g.lineStyle(4, 0xffa94d, 0.95);
        g.strokeCircle(0, bodyY, r + 2);
      }
      if (f.has('speed') && speed > 80 && !reduced) {
        g.lineStyle(2, 0xffd23f, 0.8);
        const nx = -f.vel.x / speed;
        const ny = -f.vel.y / speed;
        for (let k = -1; k <= 1; k++) {
          const ox = -ny * k * 10;
          const oy = nx * k * 10;
          g.lineBetween(nx * r + ox, ny * r + oy, nx * (r + 18) + ox, ny * (r + 18) + oy);
        }
      }
      // Facing tick (direction indicator)
      const fxp = Math.cos(f.facing);
      const fyp = Math.sin(f.facing);
      g.fillStyle(0xffffff, 0.9);
      g.fillTriangle(
        fxp * (r + 10),
        fyp * (r + 10) + bodyY,
        fxp * (r + 2) - fyp * 6,
        fyp * (r + 2) + fxp * 6 + bodyY,
        fxp * (r + 2) + fyp * 6,
        fyp * (r + 2) - fxp * 6 + bodyY,
      );
    }

    // Human marker: dash direction hint + cooldown ring
    if (v.marker) {
      const m = v.marker;
      m.clear();
      if (!f.falling && f.alive && session.phase !== 'ended') {
        const ready = f.dashCooldown <= 0;
        const fxp = Math.cos(f.facing);
        const fyp = Math.sin(f.facing);
        m.lineStyle(4, 0xfff6a8, ready ? 0.9 : 0.25);
        m.lineBetween(fxp * (r + 14), fyp * (r + 14), fxp * (r + 40), fyp * (r + 40));
        m.fillStyle(0xfff6a8, ready ? 0.95 : 0.3);
        m.fillTriangle(
          fxp * (r + 52),
          fyp * (r + 52),
          fxp * (r + 38) - fyp * 9,
          fyp * (r + 38) + fxp * 9,
          fxp * (r + 38) + fyp * 9,
          fyp * (r + 38) - fxp * 9,
        );
        // dash cooldown arc under the player
        const k = 1 - f.dashCooldown / PHYSICS.DASH_COOLDOWN;
        m.lineStyle(4, 0xffffff, 0.25);
        m.strokeCircle(0, 0, r + 14);
        if (k < 1) {
          m.lineStyle(4, 0xfff6a8, 0.9);
          m.beginPath();
          m.arc(0, 0, r + 14, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2, false);
          m.strokePath();
        }
      }
    }

    // Dash trail particles
    if (f.dashTimer > 0 && !this.deps.settings.lowQuality) {
      this.particles.spawn({
        x: x + (Math.random() - 0.5) * r,
        y: y + (Math.random() - 0.5) * r,
        size: r * 0.5,
        grow: -60,
        maxLife: 0.25,
        color: hexToNum(CHARACTERS[f.def.id as CharacterId].colors.main),
        alpha: 0.7,
        drag: 4,
      });
    }
  }

  private drawParticles(): void {
    const pool = this.particles.pool;
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i] as Particle;
      const img = this.particleImages[i];
      if (!img) continue;
      if (!p.active) {
        if (img.visible) img.setVisible(false);
        continue;
      }
      const f = PARTICLE_FRAME[p.shape];
      if (img.frame.name !== f.frame) img.setFrame(f.frame);
      img.setVisible(true);
      img.setPosition(p.x, p.y);
      img.setScale(Math.max(0.01, p.size / (f.radius * (this.atlasScale / 2))));
      img.setRotation(p.angle);
      img.setTint(p.color);
      img.setAlpha(p.alpha * Math.min(1, p.life / p.maxLife + 0.1));
    }
  }

  // ------------------------------------------------------------------ effects

  fx(e: FxEvent): void {
    if (!this.ready) return;
    const s = this.deps.settings;
    const shakeOk = s.screenShake && !s.reducedMotion;
    const P = this.particles;
    switch (e.kind) {
      case 'dash':
        P.burst(e.x, e.y, e.empowered ? 14 : 8, {
          speed: 160,
          spread: 1.2,
          dirX: -e.dirX,
          dirY: -e.dirY,
          size: e.empowered ? 6 : 4,
          color: e.empowered ? 0xff7aa2 : 0xffffff,
          shape: e.empowered ? 'star' : 'dot',
          maxLife: 0.35,
        });
        break;
      case 'bump':
        P.spawn({
          x: e.x,
          y: e.y,
          size: 6,
          grow: 90,
          maxLife: 0.25,
          color: 0xffffff,
          shape: 'ring',
          alpha: 0.9,
          drag: 0,
        });
        P.burst(e.x, e.y, 4, { speed: 120, size: 3, color: 0xffffff, maxLife: 0.25 });
        break;
      case 'hit': {
        const n = Math.min(14, 4 + Math.floor(e.power / 60));
        P.burst(e.x, e.y, n, {
          speed: 180 + e.power * 0.3,
          size: 6,
          color: 0xffd23f,
          shape: 'star',
          spin: 8,
          maxLife: 0.45,
        });
        P.spawn({
          x: e.x,
          y: e.y,
          size: 10,
          grow: 160,
          maxLife: 0.3,
          color: 0xffffff,
          shape: 'ring',
          drag: 0,
        });
        if (shakeOk && e.involvesMe) this.cameras.main.shake(140, Math.min(0.012, 0.003 + e.power / 80000));
        break;
      }
      case 'fall': {
        const color = e.cause === 'lava' ? 0xff7b00 : this.theme.pattern === 'metal' ? 0x9d8cff : 0x5bc0eb;
        P.spawn({
          x: e.x,
          y: e.y,
          size: 12,
          grow: 140,
          maxLife: 0.6,
          color,
          shape: 'ring',
          drag: 0,
          alpha: 0.9,
        });
        P.burst(e.x, e.y, 12, { speed: 160, size: 5, color, maxLife: 0.6, gravity: 200 });
        break;
      }
      case 'skill':
        P.spawn({
          x: e.x,
          y: e.y,
          size: 20,
          grow: 220,
          maxLife: 0.35,
          color: 0x7cf0ff,
          shape: 'ring',
          drag: 0,
        });
        break;
      case 'pickup':
        P.burst(e.x, e.y, 10, { speed: 140, size: 4, color: 0xfff3a3, shape: 'star', maxLife: 0.5 });
        break;
      case 'bomb':
        P.spawn({
          x: e.x,
          y: e.y,
          size: 20,
          grow: 600,
          maxLife: 0.35,
          color: 0xffa94d,
          shape: 'ring',
          drag: 0,
        });
        P.burst(e.x, e.y, 24, { speed: 420, size: 7, color: 0xff6b6b, maxLife: 0.5 });
        if (shakeOk) this.cameras.main.shake(220, 0.01);
        break;
      case 'tileDrop':
        P.spawn({
          x: e.x,
          y: e.y,
          size: TILE_SIZE - 4,
          grow: -50,
          maxLife: 0.5,
          color: hexToNum(this.theme.groundEdge),
          shape: 'square',
          drag: 0,
          gravity: 120,
        });
        break;
      case 'warning':
        P.spawn({
          x: e.x,
          y: e.y,
          size: e.radius,
          grow: 30,
          maxLife: 0.8,
          color: 0xff2d55,
          shape: 'ring',
          drag: 0,
          alpha: 0.9,
        });
        break;
      case 'victory': {
        const colors = [0xff6b6b, 0xffd23f, 0x69db7c, 0x4dabf7, 0xf783ac, 0x9775fa];
        const n = s.reducedMotion ? 12 : s.lowQuality ? 30 : 70;
        for (let i = 0; i < n; i++) {
          P.burst(e.x, e.y - 10, 1, {
            speed: 380,
            spread: Math.PI * 2,
            size: 6,
            color: colors[i % colors.length] as number,
            shape: 'square',
            gravity: 380,
            drag: 1.2,
            spin: 6,
            maxLife: 1.6,
          });
        }
        break;
      }
    }
  }

  stats(): { particles: number; fps: number } {
    return { particles: this.particles?.activeCount ?? 0, fps: this.fpsSmoothed };
  }

  private cleanup(): void {
    if (!this.ready && this.fighterViews.size === 0 && this.itemViews.size === 0) return; // already cleaned
    this.ready = false;
    this.scale?.off('resize', this.layout, this);
    for (const v of this.fighterViews.values()) v.container.destroy(true);
    this.fighterViews.clear();
    for (const img of this.itemViews.values()) img.destroy();
    this.itemViews.clear();
    this.particles?.clear();
    this.particleImages = [];
    this.decorImages = [];
  }

  destroy(): void {
    this.cleanup();
  }
}
