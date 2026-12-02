import { GameSession } from '../game/core/GameSession';
import type { GameEventMap } from '../game/events/events';
import type { MatchResult } from '../game/systems/ScoreManager';
import type { GameSnapshot, MatchConfig, PlayerInput } from './protocol';

/**
 * Transport-agnostic boundary between the client (renderer, HUD, input) and the
 * authoritative simulation. The MVP ships LocalGameAdapter only; a future
 * WebSocketGameAdapter would implement the same interface, sending inputs to an
 * authoritative server and receiving snapshots/events back (see ROADMAP.md).
 */
export interface NetworkAdapter {
  readonly kind: 'local' | 'websocket';
  connect(config: MatchConfig): void;
  sendInput(playerId: string, input: PlayerInput): void;
  /** Advance local time (local adapter runs the simulation; remote adapters would interpolate). */
  advance(steps: number): void;
  snapshot(): GameSnapshot;
  on<K extends keyof GameEventMap>(type: K, fn: (p: GameEventMap[K]) => void): () => void;
  result(): MatchResult | null;
  fastForward(): MatchResult;
  disconnect(): void;
}

export class LocalGameAdapter implements NetworkAdapter {
  readonly kind = 'local' as const;
  private session: GameSession | null = null;

  /** Direct access for the renderer – only available for local matches. */
  get localSession(): GameSession {
    if (!this.session) throw new Error('LocalGameAdapter not connected');
    return this.session;
  }

  connect(config: MatchConfig): void {
    this.disconnect();
    this.session = new GameSession(config);
  }

  start(): void {
    this.localSession.start();
  }

  sendInput(playerId: string, input: PlayerInput): void {
    this.session?.setInput(playerId, input);
  }

  advance(steps: number): void {
    for (let i = 0; i < steps; i++) this.session?.step();
  }

  snapshot(): GameSnapshot {
    return this.localSession.snapshot();
  }

  on<K extends keyof GameEventMap>(type: K, fn: (p: GameEventMap[K]) => void): () => void {
    return this.localSession.bus.on(type, fn);
  }

  result(): MatchResult | null {
    return this.session?.getResult() ?? null;
  }

  fastForward(): MatchResult {
    return this.localSession.fastForward();
  }

  disconnect(): void {
    this.session?.destroy();
    this.session = null;
  }
}
