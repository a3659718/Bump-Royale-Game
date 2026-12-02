export type AppState =
  | 'BOOT'
  | 'ASSET_LOADING'
  | 'MAIN_MENU'
  | 'CHARACTER_SELECTION'
  | 'MATCH_SETUP'
  | 'COUNTDOWN'
  | 'PLAYING'
  | 'SUDDEN_DEATH'
  | 'PAUSED'
  | 'MATCH_ENDED'
  | 'RESULT_SCREEN'
  | 'ERROR'
  | 'RECOVERY';

/** Every legal transition. Anything not listed here is rejected. */
export const TRANSITIONS: Record<AppState, readonly AppState[]> = {
  BOOT: ['ASSET_LOADING', 'ERROR'],
  ASSET_LOADING: ['MAIN_MENU', 'ERROR'],
  MAIN_MENU: ['CHARACTER_SELECTION', 'MATCH_SETUP', 'ERROR'],
  CHARACTER_SELECTION: ['MAIN_MENU', 'MATCH_SETUP', 'ERROR'],
  MATCH_SETUP: ['COUNTDOWN', 'MAIN_MENU', 'ERROR'],
  COUNTDOWN: ['PLAYING', 'PAUSED', 'MAIN_MENU', 'ERROR'],
  PLAYING: ['SUDDEN_DEATH', 'PAUSED', 'MATCH_ENDED', 'MAIN_MENU', 'ERROR'],
  SUDDEN_DEATH: ['PAUSED', 'MATCH_ENDED', 'MAIN_MENU', 'ERROR'],
  PAUSED: ['COUNTDOWN', 'PLAYING', 'SUDDEN_DEATH', 'MATCH_ENDED', 'MAIN_MENU', 'MATCH_SETUP', 'ERROR'],
  MATCH_ENDED: ['RESULT_SCREEN', 'ERROR'],
  RESULT_SCREEN: ['MATCH_SETUP', 'MAIN_MENU', 'ERROR'],
  ERROR: ['RECOVERY'],
  RECOVERY: ['MAIN_MENU', 'ERROR'],
};

export type StateListener = (to: AppState, from: AppState) => void;

/** Finite state machine for the whole app / match lifecycle. */
export class GameStateMachine {
  private current: AppState;
  private resumeTo: AppState | null = null;
  private listeners = new Set<StateListener>();

  constructor(initial: AppState = 'BOOT') {
    this.current = initial;
  }

  get state(): AppState {
    return this.current;
  }

  /** The in-match state a PAUSED game returns to. */
  get pausedFrom(): AppState | null {
    return this.resumeTo;
  }

  can(to: AppState): boolean {
    if (this.current === 'PAUSED' && (to === 'COUNTDOWN' || to === 'PLAYING' || to === 'SUDDEN_DEATH')) {
      return to === this.resumeTo;
    }
    return TRANSITIONS[this.current].includes(to);
  }

  /** Attempt a transition. Returns false (and changes nothing) when illegal. */
  transition(to: AppState): boolean {
    if (!this.can(to)) return false;
    const from = this.current;
    if (to === 'PAUSED') this.resumeTo = from;
    else if (from === 'PAUSED') this.resumeTo = null;
    this.current = to;
    for (const l of [...this.listeners]) l(to, from);
    return true;
  }

  /** Force-move to ERROR from anywhere (always legal). */
  fail(): void {
    if (this.current === 'ERROR') return;
    const from = this.current;
    this.current = 'ERROR';
    this.resumeTo = null;
    for (const l of [...this.listeners]) l('ERROR', from);
  }

  isInMatch(): boolean {
    return ['COUNTDOWN', 'PLAYING', 'SUDDEN_DEATH', 'PAUSED'].includes(this.current);
  }

  /** Whether gameplay input should be accepted right now. */
  acceptsGameplayInput(): boolean {
    return this.current === 'PLAYING' || this.current === 'SUDDEN_DEATH';
  }

  subscribe(l: StateListener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }
}
