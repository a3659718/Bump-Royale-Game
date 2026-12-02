import {
  GRID_ORIGIN,
  GRID_SIZE,
  MAPS,
  TILE_SIZE,
  type HazardConfig,
  type MapDef,
  type TerrainShape,
} from '../../config/maps.config';
import type { MapId } from '../../types/game';
import type { Rng } from '../../utils/rng';
import type { Vec2 } from '../../utils/vec';

export interface TileGrid {
  /** 1 where the terrain has ground. Index = iy * GRID_SIZE + ix. */
  base: Uint8Array;
  /** Distance of each tile centre from the arena centre. */
  centerDist: Float32Array;
}

export const tileIndex = (ix: number, iy: number): number => iy * GRID_SIZE + ix;
export const tileCenter = (ix: number): number => GRID_ORIGIN + TILE_SIZE * ix + TILE_SIZE / 2;

/** Tile column/row containing world coordinate `v`, or -1 when outside the grid. */
export function tileCoord(v: number): number {
  const i = Math.floor((v - GRID_ORIGIN) / TILE_SIZE);
  return i >= 0 && i < GRID_SIZE ? i : -1;
}

export function insideTerrain(shape: TerrainShape, x: number, y: number): boolean {
  switch (shape.kind) {
    case 'circle':
      return x * x + y * y <= shape.radius * shape.radius;
    case 'superellipse':
      return Math.abs(x / shape.rx) ** shape.n + Math.abs(y / shape.ry) ** shape.n <= 1;
    case 'octagon':
      return (
        Math.abs(x) <= shape.halfWidth &&
        Math.abs(y) <= shape.halfHeight &&
        Math.abs(x) + Math.abs(y) <= shape.halfWidth + shape.halfHeight - shape.cut
      );
    case 'ring': {
      const d2 = x * x + y * y;
      return d2 >= shape.inner * shape.inner && d2 <= shape.outer * shape.outer;
    }
  }
}

/** Rasterise a map's terrain into the tile grid. */
export function buildTileGrid(def: MapDef): TileGrid {
  const n = GRID_SIZE * GRID_SIZE;
  const base = new Uint8Array(n);
  const centerDist = new Float32Array(n);
  for (let iy = 0; iy < GRID_SIZE; iy++) {
    for (let ix = 0; ix < GRID_SIZE; ix++) {
      const x = tileCenter(ix);
      const y = tileCenter(iy);
      const i = tileIndex(ix, iy);
      centerDist[i] = Math.hypot(x, y);
      base[i] = insideTerrain(def.terrain, x, y) ? 1 : 0;
    }
  }
  return { base, centerDist };
}

export function getMap(id: MapId): MapDef {
  const def = MAPS[id];
  if (!def) throw new Error(`Unknown map ${id}`);
  return def;
}

export function findHazard<K extends HazardConfig['kind']>(
  def: MapDef,
  kind: K,
): Extract<HazardConfig, { kind: K }> | undefined {
  return def.hazards.find((h) => h.kind === kind) as Extract<HazardConfig, { kind: K }> | undefined;
}

/**
 * Spawn points: evenly spaced on a ring with a random rotation; maps with moving
 * platforms put half of the fighters on platforms.
 */
export function spawnPoints(def: MapDef, count: number, rng: Rng, platformCenters: Vec2[] = []): Vec2[] {
  const points: Vec2[] = [];
  const offset = rng.next() * Math.PI * 2;
  const onPlatforms = Math.min(platformCenters.length, Math.floor(count / 2));
  const onRing = count - onPlatforms;
  for (let i = 0; i < onRing; i++) {
    const a = offset + (i / onRing) * Math.PI * 2;
    points.push({ x: Math.cos(a) * def.spawnRadius, y: Math.sin(a) * def.spawnRadius });
  }
  for (let i = 0; i < onPlatforms; i++) {
    const c = platformCenters[i] as Vec2;
    points.push({ x: c.x, y: c.y });
  }
  return rng.shuffle(points);
}
