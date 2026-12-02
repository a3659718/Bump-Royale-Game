import Phaser from 'phaser';
import { GAME } from '../../config/game.config';
import type { Settings } from '../../storage/schema';
import type { GameEngine } from '../core/GameEngine';
import { ArenaScene, type SceneDeps } from '../scenes/ArenaScene';

/**
 * Software WebGL (SwiftShader / llvmpipe, e.g. GPU blocklisted or disabled) is
 * several times slower than Phaser's Canvas renderer, so we pick Canvas there.
 */
export function chooseRenderer(): number {
  const forced = new URLSearchParams(window.location.search).get('renderer');
  if (forced === 'canvas') return Phaser.CANVAS;
  if (forced === 'webgl') return Phaser.WEBGL;
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl') ?? c.getContext('experimental-webgl')) as WebGLRenderingContext | null;
    if (!gl) return Phaser.CANVAS;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    if (/swiftshader|llvmpipe|software|basic render/i.test(name)) return Phaser.CANVAS;
  } catch {
    return Phaser.CANVAS;
  }
  return Phaser.AUTO;
}

/**
 * Creates the Phaser game that renders a match. Phaser is only used for drawing
 * (its physics plugins are disabled) and for the frame loop. Canvas resolution is
 * capped by MAX_DEVICE_PIXEL_RATIO; the camera zoom keeps the same world view box
 * visible on every screen.
 */
export class PhaserHost {
  private game: Phaser.Game | null = null;
  private observer: ResizeObserver | null = null;

  constructor(
    private readonly parent: HTMLElement,
    private readonly engine: GameEngine,
    private readonly settings: Settings,
  ) {}

  private dpr(): number {
    const raw = Math.min(window.devicePixelRatio || 1, GAME.MAX_DEVICE_PIXEL_RATIO);
    return this.settings.lowQuality ? Math.max(1, raw * 0.6) : raw;
  }

  start(deps: Omit<SceneDeps, 'engine' | 'settings'>): void {
    const rect = this.parent.getBoundingClientRect();
    const dpr = this.dpr();
    const w = Math.max(320, Math.round(rect.width * dpr));
    const h = Math.max(240, Math.round(rect.height * dpr));
    this.game = new Phaser.Game({
      // ?renderer=canvas|webgl overrides the automatic choice.
      type: chooseRenderer(),
      parent: this.parent,
      width: w,
      height: h,
      backgroundColor: '#000000',
      banner: false,
      audio: { noAudio: true },
      input: { keyboard: false, mouse: false, touch: false, gamepad: false },
      scale: { mode: Phaser.Scale.NONE },
      render: { antialias: true, powerPreference: 'high-performance' },
      fps: { target: 60, smoothStep: true },
      scene: [],
    });
    const canvasStyle = () => {
      const c = this.game?.canvas;
      if (c) {
        c.style.width = '100%';
        c.style.height = '100%';
        c.style.display = 'block';
        c.setAttribute('aria-label', 'Bump Royale arena');
      }
    };
    this.game.events.once(Phaser.Core.Events.READY, () => {
      canvasStyle();
      this.game?.scene.add('arena', ArenaScene, true, {
        ...deps,
        engine: this.engine,
        settings: this.settings,
      } satisfies SceneDeps);
    });

    this.observer = new ResizeObserver(() => {
      if (!this.game) return;
      const r = this.parent.getBoundingClientRect();
      const d = this.dpr();
      this.game.scale.resize(Math.max(320, Math.round(r.width * d)), Math.max(240, Math.round(r.height * d)));
      canvasStyle();
    });
    this.observer.observe(this.parent);
  }

  destroy(): void {
    this.observer?.disconnect();
    this.observer = null;
    if (this.game) {
      this.game.destroy(true);
      this.game = null;
    }
  }
}
