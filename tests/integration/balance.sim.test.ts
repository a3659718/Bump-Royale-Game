import { describe, expect, it } from 'vitest';
import { MAP_IDS } from '../../src/config/maps.config';
import { GameSession } from '../../src/game/core/GameSession';
import { buildMatch, DEFAULT_CUSTOM } from '../../src/services/MatchFactory';
import type { Difficulty } from '../../src/types/game';

/**
 * Headless bot-vs-bot matches across every map: checks that matches end, finish
 * in a sensible amount of time, and that knock-outs actually happen.
 */
describe('balance simulation (headless)', () => {
  for (const mapId of MAP_IDS) {
    it(`bots finish matches on ${mapId}`, () => {
      const durations: number[] = [];
      let kos = 0;
      let selfOuts = 0;
      for (let s = 1; s <= 6; s++) {
        const cfg = buildMatch({
          mode: 'custom',
          human: { name: 'Sim', characterId: 'panda', skin: 0 },
          custom: {
            ...DEFAULT_CUSTOM,
            mapId,
            difficulty: (['normal', 'hard', 'expert'] as Difficulty[])[s % 3]!,
          },
          seed: 1000 + s,
        });
        // Make the "human" a bot too so the match plays itself.
        cfg.participants[0] = { ...cfg.participants[0]!, isHuman: false };
        const session = new GameSession(cfg);
        session.start();
        const result = session.fastForward();
        expect(result.winnerIds.length).toBeGreaterThanOrEqual(1);
        durations.push(result.duration);
        for (const st of result.standings) {
          if (st.placement !== 1) {
            if (st.eliminatedBy) kos++;
            else selfOuts++;
          }
        }
        session.destroy();
      }
      const avg = durations.reduce((a, b) => a + b, 0) / durations.length;
      console.log(
        `[sim] ${mapId}: avg ${avg.toFixed(1)}s, durations ${durations.map((d) => d.toFixed(0)).join(',')}, KOs ${kos}, self-outs ${selfOuts}`,
      );
      expect(avg).toBeLessThan(115);
      expect(kos).toBeGreaterThan(0);
    });
  }
});
