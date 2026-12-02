import { GameSession } from '../src/game/core/GameSession';
import { Fighter } from '../src/game/entities/Fighter';
import {
  EMPTY_INPUT,
  type MatchConfig,
  type ParticipantConfig,
  type PlayerInput,
} from '../src/networking/protocol';
import { DEFAULT_MODIFIERS, type CharacterId, type MapId } from '../src/types/game';

export function participant(
  id: string,
  characterId: CharacterId = 'panda',
  isHuman = false,
): ParticipantConfig {
  return { id, name: id, characterId, skin: 0, isHuman, difficulty: 'normal' };
}

export function makeFighter(id: string, characterId: CharacterId = 'panda', x = 0, y = 0): Fighter {
  return new Fighter(participant(id, characterId), { x, y });
}

export function makeConfig(overrides: Partial<MatchConfig> = {}): MatchConfig {
  return {
    matchId: 'test-match',
    mode: 'custom',
    seed: 12345,
    mapId: 'grass' as MapId,
    duration: 90,
    itemsEnabled: true,
    shrinkSpeed: 'normal',
    modifiers: { ...DEFAULT_MODIFIERS },
    participants: [
      participant('p1', 'panda', true),
      ...Array.from({ length: 7 }, (_, i) => participant(`bot-${i + 1}`, 'bunny')),
    ],
    ...overrides,
  };
}

/** Create a session and skip the countdown. */
export function startedSession(config: MatchConfig = makeConfig()): GameSession {
  const s = new GameSession(config);
  s.start();
  while (s.phase === 'countdown') s.step();
  return s;
}

export function input(partial: Partial<PlayerInput> = {}): PlayerInput {
  return { ...EMPTY_INPUT, ...partial };
}

export function stepN(
  s: GameSession,
  n: number,
  inputFor?: (tick: number) => [string, PlayerInput] | null,
): void {
  for (let i = 0; i < n; i++) {
    const inp = inputFor?.(i);
    if (inp) s.setInput(inp[0], inp[1]);
    s.step();
  }
}
