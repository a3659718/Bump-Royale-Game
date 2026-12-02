import type { MapId } from '../types/game';

/** Ground shape rasterised onto the tile grid. */
export type TerrainShape =
  | { kind: 'circle'; radius: number }
  | { kind: 'superellipse'; rx: number; ry: number; n: number }
  | { kind: 'octagon'; halfWidth: number; halfHeight: number; cut: number };

export type HazardConfig =
  /** Falling platforms: clusters of tiles crack (with warning) and drop permanently. */
  | { kind: 'crackingTiles'; start: number; interval: number; clusterSize: number; warn: number }
  /** Lava zones: a circle of tiles turns to lava (temporary hole) after a warning. */
  | { kind: 'lavaBursts'; start: number; interval: number; radius: number; warn: number; active: number }
  /** Temporary holes that close again. */
  | { kind: 'tempHoles'; start: number; interval: number; radius: number; warn: number; active: number }
  /** Global low gravity windows. */
  | { kind: 'lowGravity'; start: number; interval: number; duration: number; warn: number }
  /** Rotating bumpers orbiting the centre. */
  | { kind: 'bumpers'; count: number; orbitRadius: number; angularSpeed: number; radius: number }
  /** Rectangular wind zones that toggle on/off. */
  | {
      kind: 'wind';
      zones: { x: number; y: number; w: number; h: number; fx: number; fy: number }[];
      start: number;
      on: number;
      off: number;
      warn: number;
    }
  /** Platforms orbiting the centre that carry fighters standing on them. */
  | {
      kind: 'movingPlatforms';
      count: number;
      width: number;
      height: number;
      orbitRadius: number;
      angularSpeed: number;
      wobble: number;
    }
  /** Heavy obstacles sliding back and forth along a line. */
  | {
      kind: 'movingObstacles';
      obstacles: { ax: number; ay: number; bx: number; by: number; radius: number; period: number }[];
    };

export interface MapTheme {
  background: string;
  voidColor: string;
  ground: string;
  groundAlt: string;
  groundEdge: string;
  accent: string;
  /** Decorative pattern drawn on tiles. */
  pattern: 'grass' | 'ice' | 'rock' | 'metal' | 'wood';
}

export interface MapDef {
  id: MapId;
  terrain: TerrainShape;
  /** Ground friction modifier (1 = normal ground). */
  friction: 'normal' | 'ice';
  /** Spawn points are placed on a ring of this radius. */
  spawnRadius: number;
  hazards: HazardConfig[];
  theme: MapTheme;
  ambient: 'meadow' | 'wind' | 'lava' | 'space' | 'sky';
  shrink: { enabled: boolean; speed: number; minFraction: number };
  /** Items spawn on solid ground within this radius of the centre. */
  itemSpawnRadius: number;
}

export const TILE_SIZE = 32;
export const GRID_SIZE = 30; // 30 x 30 tiles → world spans [-480, 480]
export const GRID_ORIGIN = -(TILE_SIZE * GRID_SIZE) / 2;

export const MAPS: Record<MapId, MapDef> = {
  grass: {
    id: 'grass',
    terrain: { kind: 'circle', radius: 352 },
    friction: 'normal',
    spawnRadius: 240,
    hazards: [],
    theme: {
      background: '#9ad7ff',
      voidColor: '#6fb7e8',
      ground: '#7ccf6a',
      groundAlt: '#6fc25d',
      groundEdge: '#4f8f3f',
      accent: '#ffe066',
      pattern: 'grass',
    },
    ambient: 'meadow',
    shrink: { enabled: true, speed: 1, minFraction: 0.12 },
    itemSpawnRadius: 300,
  },
  frozen: {
    id: 'frozen',
    terrain: { kind: 'superellipse', rx: 400, ry: 345, n: 3 },
    friction: 'ice',
    spawnRadius: 250,
    hazards: [{ kind: 'crackingTiles', start: 15, interval: 5, clusterSize: 3, warn: 2.5 }],
    theme: {
      background: '#cdeeff',
      voidColor: '#2c5d8a',
      ground: '#e8f7ff',
      groundAlt: '#d3efff',
      groundEdge: '#8cc7e8',
      accent: '#5bc0eb',
      pattern: 'ice',
    },
    ambient: 'wind',
    shrink: { enabled: true, speed: 1, minFraction: 0.12 },
    itemSpawnRadius: 300,
  },
  lava: {
    id: 'lava',
    terrain: { kind: 'circle', radius: 340 },
    friction: 'normal',
    spawnRadius: 235,
    hazards: [{ kind: 'lavaBursts', start: 10, interval: 5, radius: 64, warn: 2, active: 3.5 }],
    theme: {
      background: '#3a1c1c',
      voidColor: '#ff5a1f',
      ground: '#8c6e63',
      groundAlt: '#7d6157',
      groundEdge: '#4e342e',
      accent: '#ffb347',
      pattern: 'rock',
    },
    ambient: 'lava',
    shrink: { enabled: true, speed: 1.15, minFraction: 0.12 },
    itemSpawnRadius: 290,
  },
  space: {
    id: 'space',
    terrain: { kind: 'octagon', halfWidth: 368, halfHeight: 304, cut: 120 },
    friction: 'normal',
    spawnRadius: 230,
    hazards: [
      { kind: 'bumpers', count: 2, orbitRadius: 165, angularSpeed: 0.55, radius: 30 },
      { kind: 'lowGravity', start: 20, interval: 22, duration: 7, warn: 2.5 },
      { kind: 'tempHoles', start: 18, interval: 11, radius: 48, warn: 2.5, active: 4 },
    ],
    theme: {
      background: '#0d1030',
      voidColor: '#05061a',
      ground: '#a7b4c8',
      groundAlt: '#97a5bb',
      groundEdge: '#5b6b85',
      accent: '#7cf0ff',
      pattern: 'metal',
    },
    ambient: 'space',
    shrink: { enabled: true, speed: 1, minFraction: 0.12 },
    itemSpawnRadius: 300,
  },
  platforms: {
    id: 'platforms',
    terrain: { kind: 'circle', radius: 150 },
    friction: 'normal',
    spawnRadius: 95,
    hazards: [
      {
        kind: 'movingPlatforms',
        count: 4,
        width: 192,
        height: 160,
        orbitRadius: 285,
        angularSpeed: 0.22,
        wobble: 28,
      },
      {
        kind: 'movingObstacles',
        obstacles: [{ ax: -110, ay: 0, bx: 110, by: 0, radius: 24, period: 7 }],
      },
      {
        kind: 'wind',
        zones: [{ x: -120, y: -150, w: 240, h: 90, fx: 0, fy: -260 }],
        start: 25,
        on: 4,
        off: 10,
        warn: 2,
      },
    ],
    theme: {
      background: '#ffd8a8',
      voidColor: '#f8a978',
      ground: '#d9a066',
      groundAlt: '#c98f57',
      groundEdge: '#8a5a32',
      accent: '#fff3bf',
      pattern: 'wood',
    },
    ambient: 'sky',
    shrink: { enabled: true, speed: 1, minFraction: 0.12 },
    itemSpawnRadius: 380,
  },
};

export const MAP_IDS = Object.keys(MAPS) as MapId[];
