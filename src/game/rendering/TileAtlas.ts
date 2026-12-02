import type Phaser from 'phaser';
import { TILE_SIZE, type MapTheme } from '../../config/maps.config';

/**
 * Builds one canvas texture atlas per match containing every tile variant,
 * decoration, particle and background sprite. Drawing is done once with the
 * Canvas 2D API; at runtime everything is rendered as textured quads (Blitter /
 * Image batching), which is far cheaper than re-tessellating vector Graphics
 * every frame.
 *
 * Frames are drawn at world size (ATLAS_SCALE = 1): the Blitter that draws tiles
 * ignores scaling on both WebGL and Canvas, so the atlas must not be supersampled.
 */
export const ATLAS_SCALE = 1;
const CELL_BASE = 64;
const COLS = 8;

export type AtlasFrame =
  | 'top0'
  | 'top1'
  | 'edge'
  | 'lava'
  | 'ice'
  | 'warn'
  | 'warnPending'
  | 'warnLava'
  | 'decoGrass'
  | 'decoFlower'
  | 'decoIce'
  | 'decoRock'
  | 'decoMetal'
  | 'decoWood'
  | 'decoSand'
  | 'decoCloud'
  | 'decoCandy'
  | 'belt'
  | 'pDot'
  | 'pRing'
  | 'pSquare'
  | 'pStar'
  | 'cloud'
  | 'star'
  | 'ember'
  | 'ripple';

const FRAMES: AtlasFrame[] = [
  'top0',
  'top1',
  'edge',
  'lava',
  'ice',
  'warn',
  'warnPending',
  'warnLava',
  'decoGrass',
  'decoFlower',
  'decoIce',
  'decoRock',
  'decoMetal',
  'decoWood',
  'decoSand',
  'decoCloud',
  'decoCandy',
  'belt',
  'pDot',
  'pRing',
  'pSquare',
  'pStar',
  'cloud',
  'star',
  'ember',
  'ripple',
];

/** Frames drawn at tile size (the rest are sprites authored in 2x pixel units). */
const TILE_FRAMES = new Set<AtlasFrame>([
  'top0',
  'top1',
  'edge',
  'lava',
  'ice',
  'warn',
  'warnPending',
  'warnLava',
  'decoGrass',
  'decoFlower',
  'decoIce',
  'decoRock',
  'decoMetal',
  'decoWood',
  'decoSand',
  'decoCloud',
  'decoCandy',
  'belt',
]);

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * @param S supersampling factor (2 for WebGL; 1 for the Canvas renderer, whose Blitter
 *          ignores scaling).
 */
export function buildAtlas(scene: Phaser.Scene, key: string, theme: MapTheme, S: number): void {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const CELL = CELL_BASE * S;
  const rows = Math.ceil(FRAMES.length / COLS);
  const tex = scene.textures.createCanvas(key, CELL * COLS, CELL * rows);
  if (!tex) throw new Error('Could not create atlas texture');
  const ctx = tex.getContext();
  const T = TILE_SIZE * S;

  FRAMES.forEach((name, i) => {
    const ox = (i % COLS) * CELL;
    const oy = Math.floor(i / COLS) * CELL;
    ctx.save();
    ctx.translate(ox, oy);
    let w = T;
    let h = T;
    // Non-tile sprites below are authored in 2x pixel units.
    const k = S / 2;
    const isTile = TILE_FRAMES.has(name);
    if (!isTile) ctx.scale(k, k);
    switch (name) {
      case 'top0':
      case 'top1':
        ctx.fillStyle = name === 'top0' ? theme.ground : theme.groundAlt;
        roundRect(ctx, 1 * S, 1 * S, T - 2 * S, T - 2 * S, 6 * S);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        roundRect(ctx, 3 * S, 3 * S, T - 6 * S, 6 * S, 3 * S);
        ctx.fill();
        break;
      case 'edge':
        ctx.fillStyle = theme.groundEdge;
        roundRect(ctx, 0, 0, T, T, 6 * S);
        ctx.fill();
        break;
      case 'lava': {
        const g = ctx.createRadialGradient(T / 2, T / 2, 2, T / 2, T / 2, T / 2);
        g.addColorStop(0, '#ffd166');
        g.addColorStop(0.6, '#ff7b00');
        g.addColorStop(1, '#e8400c');
        ctx.fillStyle = g;
        roundRect(ctx, 1 * S, 1 * S, T - 2 * S, T - 2 * S, 6 * S);
        ctx.fill();
        break;
      }
      case 'ice':
        ctx.fillStyle = 'rgba(191,246,255,0.55)';
        roundRect(ctx, 1 * S, 1 * S, T - 2 * S, T - 2 * S, 6 * S);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 2 * S;
        ctx.beginPath();
        ctx.moveTo(8 * S, 22 * S);
        ctx.lineTo(22 * S, 8 * S);
        ctx.stroke();
        break;
      case 'warn':
      case 'warnPending':
      case 'warnLava':
        ctx.fillStyle = name === 'warnLava' ? '#ff7b00' : '#ff2d55';
        roundRect(ctx, 1 * S, 1 * S, T - 2 * S, T - 2 * S, 6 * S);
        ctx.fill();
        // Hatching: warnings never rely on colour alone.
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 2.5 * S;
        ctx.beginPath();
        ctx.moveTo(6 * S, 26 * S);
        ctx.lineTo(26 * S, 6 * S);
        if (name !== 'warn') {
          ctx.moveTo(6 * S, 6 * S);
          ctx.lineTo(26 * S, 26 * S);
        }
        ctx.stroke();
        break;
      case 'decoGrass':
        ctx.strokeStyle = '#4f9f3f';
        ctx.lineWidth = 2 * S;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(14 * S, 22 * S);
        ctx.lineTo(11 * S, 13 * S);
        ctx.moveTo(14 * S, 22 * S);
        ctx.lineTo(18 * S, 14 * S);
        ctx.moveTo(20 * S, 24 * S);
        ctx.lineTo(21 * S, 16 * S);
        ctx.stroke();
        break;
      case 'decoFlower':
        ctx.fillStyle = '#fff3a3';
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(16 * S + Math.cos(a) * 3.5 * S, 16 * S + Math.sin(a) * 3.5 * S, 2.6 * S, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#ff9f1c';
        ctx.beginPath();
        ctx.arc(16 * S, 16 * S, 2 * S, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'decoIce':
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 2 * S;
        ctx.beginPath();
        ctx.moveTo(8 * S, 22 * S);
        ctx.lineTo(22 * S, 8 * S);
        ctx.moveTo(14 * S, 24 * S);
        ctx.lineTo(24 * S, 14 * S);
        ctx.stroke();
        break;
      case 'decoRock':
        ctx.fillStyle = 'rgba(93,64,55,0.4)';
        for (const [x, y, r] of [
          [10, 12, 2.5],
          [21, 19, 3],
          [14, 24, 2],
        ] as const) {
          ctx.beginPath();
          ctx.arc(x * S, y * S, r * S, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      case 'decoMetal':
        ctx.fillStyle = 'rgba(80,94,115,0.8)';
        for (const [x, y] of [
          [6, 6],
          [26, 6],
          [6, 26],
          [26, 26],
        ] as const) {
          ctx.beginPath();
          ctx.arc(x * S, y * S, 1.8 * S, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      case 'decoWood':
        ctx.strokeStyle = 'rgba(138,90,50,0.55)';
        ctx.lineWidth = 1.5 * S;
        ctx.beginPath();
        ctx.moveTo(3 * S, 11 * S);
        ctx.lineTo(29 * S, 11 * S);
        ctx.moveTo(3 * S, 22 * S);
        ctx.lineTo(29 * S, 22 * S);
        ctx.stroke();
        break;
      case 'decoSand':
        // Little wind-swept dune ripples.
        ctx.strokeStyle = 'rgba(185,132,74,0.45)';
        ctx.lineWidth = 1.6 * S;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(6 * S, 14 * S);
        ctx.quadraticCurveTo(12 * S, 10 * S, 18 * S, 14 * S);
        ctx.moveTo(14 * S, 23 * S);
        ctx.quadraticCurveTo(20 * S, 19 * S, 26 * S, 23 * S);
        ctx.stroke();
        break;
      case 'decoCloud':
        ctx.fillStyle = 'rgba(184,205,234,0.35)';
        for (const [x, y, r] of [
          [12, 18, 5],
          [18, 15, 6],
          [23, 19, 4.5],
        ] as const) {
          ctx.beginPath();
          ctx.arc(x * S, y * S, r * S, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      case 'decoCandy': {
        // Sprinkles.
        const cols = ['#ff5fa2', '#5bc0eb', '#ffd23f', '#7bd389'];
        ctx.lineWidth = 2.2 * S;
        ctx.lineCap = 'round';
        for (const [x, y, a, c] of [
          [9, 10, 0.6, 0],
          [22, 9, -0.4, 1],
          [14, 22, 1.2, 2],
          [24, 22, 0.1, 3],
        ] as const) {
          ctx.strokeStyle = cols[c] as string;
          ctx.beginPath();
          ctx.moveTo((x - Math.cos(a) * 2.5) * S, (y - Math.sin(a) * 2.5) * S);
          ctx.lineTo((x + Math.cos(a) * 2.5) * S, (y + Math.sin(a) * 2.5) * S);
          ctx.stroke();
        }
        break;
      }
      case 'belt':
        ctx.fillStyle = '#6c5b7b';
        roundRect(ctx, 1 * S, 1 * S, T - 2 * S, T - 2 * S, 4 * S);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(1 * S, 4 * S, T - 2 * S, 3 * S);
        ctx.fillRect(1 * S, T - 7 * S, T - 2 * S, 3 * S);
        break;
      case 'pDot':
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(32, 32, 30, 0, Math.PI * 2);
        ctx.fill();
        w = h = 64 * k;
        break;
      case 'pRing':
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(64, 64, 58, 0, Math.PI * 2);
        ctx.stroke();
        w = h = 128 * k;
        break;
      case 'pSquare':
        ctx.fillStyle = '#fff';
        roundRect(ctx, 4, 4, 56, 56, 10);
        ctx.fill();
        w = h = 64 * k;
        break;
      case 'pStar': {
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        for (let k = 0; k < 10; k++) {
          const r = k % 2 === 0 ? 30 : 13;
          const a = (k / 10) * Math.PI * 2 - Math.PI / 2;
          const x = 32 + Math.cos(a) * r;
          const y = 32 + Math.sin(a) * r;
          if (k === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
        w = h = 64 * k;
        break;
      }
      case 'cloud':
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        for (const [x, y, rx, ry] of [
          [52, 72, 46, 24],
          [80, 58, 32, 22],
          [36, 60, 24, 18],
        ] as const) {
          ctx.beginPath();
          ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        w = h = 128 * k;
        break;
      case 'star':
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(8, 8, 6, 0, Math.PI * 2);
        ctx.fill();
        w = h = 16 * k;
        break;
      case 'ember': {
        const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
        g.addColorStop(0, 'rgba(255,230,140,0.9)');
        g.addColorStop(1, 'rgba(255,120,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 64, 64);
        w = h = 64 * k;
        break;
      }
      case 'ripple':
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(64, 32, 56, 14, 0, 0, Math.PI * 2);
        ctx.stroke();
        w = 128 * k;
        h = 64 * k;
        break;
    }
    ctx.restore();
    tex.add(name, 0, ox, oy, w, h);
  });
  tex.refresh();
}
