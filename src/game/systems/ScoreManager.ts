import { PHYSICS } from '../../config/physics.config';
import { PROGRESSION } from '../../config/game.config';
import type { CharacterId } from '../../types/game';
import type { Fighter } from '../entities/Fighter';

export interface Standing {
  id: string;
  name: string;
  characterId: CharacterId;
  isHuman: boolean;
  placement: number;
  knockouts: number;
  survivalTime: number;
  itemsCollected: number;
  dashCount: number;
  eliminatedBy: string | null;
}

export interface MatchResult {
  matchId: string;
  winnerIds: string[];
  draw: boolean;
  standings: Standing[];
  duration: number;
  endedInSuddenDeath: boolean;
}

export interface Elimination {
  fighter: Fighter;
  byId: string | null;
  placement: number;
}

/**
 * Elimination, knock-out attribution and placement rules:
 *
 * - A fighter is eliminated on the tick it leaves the ground.
 * - The KO is credited to the last fighter who hit it within KO_CREDIT_WINDOW seconds;
 *   otherwise it is a self-elimination (no credit).
 * - Fighters eliminated on the same tick share the best placement of the group
 *   (e.g. 3 alive, 2 fall together → both 2nd). If everybody left falls together, they
 *   all share 1st place and the match is a draw.
 */
export class ScoreManager {
  /** Resolve a batch of fighters eliminated on the same tick. */
  static eliminate(
    fighters: readonly Fighter[],
    batch: Fighter[],
    tick: number,
    time: number,
  ): Elimination[] {
    if (batch.length === 0) return [];
    const aliveBefore = fighters.filter((f) => f.alive).length;
    const placement = aliveBefore - batch.length + 1;
    const windowTicks = PHYSICS.KO_CREDIT_WINDOW * PHYSICS.TICK_RATE;
    const out: Elimination[] = [];
    for (const f of batch) {
      f.alive = false;
      f.placement = placement;
      f.eliminatedTick = tick;
      f.survivalTime = time;
      let byId: string | null = null;
      if (f.lastHitBy && tick - f.lastHitTick <= windowTicks && f.lastHitBy !== f.id) {
        byId = f.lastHitBy;
        const killer = fighters.find((k) => k.id === byId);
        if (killer) killer.knockouts++;
      }
      f.eliminatedBy = byId;
      out.push({ fighter: f, byId, placement });
    }
    return out;
  }

  static buildResult(
    matchId: string,
    fighters: readonly Fighter[],
    duration: number,
    endedInSuddenDeath: boolean,
  ): MatchResult {
    for (const f of fighters) {
      if (f.alive) {
        f.placement = 1;
        f.survivalTime = duration;
      }
    }
    const winners = fighters.filter((f) => f.placement === 1);
    const standings: Standing[] = fighters
      .map((f) => ({
        id: f.id,
        name: f.name,
        characterId: f.def.id,
        isHuman: f.isHuman,
        placement: f.placement ?? fighters.length,
        knockouts: f.knockouts,
        survivalTime: Math.round(f.survivalTime * 10) / 10,
        itemsCollected: f.itemsCollected,
        dashCount: f.dashCount,
        eliminatedBy: f.eliminatedBy,
      }))
      .sort((a, b) => a.placement - b.placement || b.knockouts - a.knockouts || a.id.localeCompare(b.id));
    return {
      matchId,
      winnerIds: winners.map((w) => w.id),
      draw: winners.length !== 1,
      standings,
      duration: Math.round(duration * 10) / 10,
      endedInSuddenDeath,
    };
  }

  /** XP and local coins earned for a standing (cosmetic progression only). */
  static rewards(s: Standing, participants: number): { xp: number; coins: number } {
    let xp = PROGRESSION.XP_BASE + s.knockouts * PROGRESSION.XP_PER_KO;
    xp += Math.max(0, participants - s.placement) * PROGRESSION.XP_PER_PLACE_ABOVE_LAST;
    if (s.placement === 1) xp += PROGRESSION.XP_WIN_BONUS;
    return { xp, coins: Math.floor(xp * PROGRESSION.COINS_PER_XP) };
  }
}
