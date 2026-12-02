import { describe, expect, it } from 'vitest';
import { GameStateMachine, TRANSITIONS, type AppState } from '../../src/game/core/GameStateMachine';

function toPlaying(): GameStateMachine {
  const m = new GameStateMachine();
  for (const s of ['ASSET_LOADING', 'MAIN_MENU', 'MATCH_SETUP', 'COUNTDOWN', 'PLAYING'] as AppState[]) {
    expect(m.transition(s)).toBe(true);
  }
  return m;
}

describe('Game state transitions', () => {
  it('follows the full happy path', () => {
    const m = toPlaying();
    expect(m.transition('SUDDEN_DEATH')).toBe(true);
    expect(m.transition('MATCH_ENDED')).toBe(true);
    expect(m.transition('RESULT_SCREEN')).toBe(true);
    expect(m.transition('MATCH_SETUP')).toBe(true); // replay
  });

  it('rejects illegal transitions without changing state', () => {
    const m = new GameStateMachine();
    expect(m.transition('PLAYING')).toBe(false);
    expect(m.state).toBe('BOOT');
  });

  it('prevents starting a match twice', () => {
    const m = toPlaying();
    expect(m.transition('MATCH_SETUP')).toBe(false);
    expect(m.transition('COUNTDOWN')).toBe(false);
  });

  it('prevents settling a match twice', () => {
    const m = toPlaying();
    expect(m.transition('MATCH_ENDED')).toBe(true);
    expect(m.transition('MATCH_ENDED')).toBe(false);
    expect(m.transition('RESULT_SCREEN')).toBe(true);
    expect(m.transition('RESULT_SCREEN')).toBe(false);
  });

  it('gameplay input is only accepted while playing', () => {
    const m = toPlaying();
    expect(m.acceptsGameplayInput()).toBe(true);
    m.transition('PAUSED');
    expect(m.acceptsGameplayInput()).toBe(false);
    m.transition('PLAYING');
    m.transition('MATCH_ENDED');
    expect(m.acceptsGameplayInput()).toBe(false);
  });

  it('pause resumes only to the state it came from', () => {
    const m = toPlaying();
    m.transition('SUDDEN_DEATH');
    m.transition('PAUSED');
    expect(m.pausedFrom).toBe('SUDDEN_DEATH');
    expect(m.transition('PLAYING')).toBe(false);
    expect(m.transition('SUDDEN_DEATH')).toBe(true);
  });

  it('error → recovery → main menu works from anywhere', () => {
    const m = toPlaying();
    m.fail();
    expect(m.state).toBe('ERROR');
    expect(m.transition('MAIN_MENU')).toBe(false);
    expect(m.transition('RECOVERY')).toBe(true);
    expect(m.transition('MAIN_MENU')).toBe(true);
  });

  it('every state has an outgoing transition and every target is a known state', () => {
    const states = Object.keys(TRANSITIONS) as AppState[];
    for (const s of states) {
      expect(TRANSITIONS[s].length).toBeGreaterThan(0);
      for (const t of TRANSITIONS[s]) expect(states).toContain(t);
    }
  });

  it('notifies subscribers', () => {
    const m = new GameStateMachine();
    const seen: string[] = [];
    const off = m.subscribe((to, from) => seen.push(`${from}->${to}`));
    m.transition('ASSET_LOADING');
    off();
    m.transition('MAIN_MENU');
    expect(seen).toEqual(['BOOT->ASSET_LOADING']);
  });
});
