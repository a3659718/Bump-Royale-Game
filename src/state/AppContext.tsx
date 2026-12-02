import { createContext, useContext } from 'react';
import type { AppState } from '../game/core/GameStateMachine';
import type { MatchResult } from '../game/systems/ScoreManager';
import type { Locale, TFunction } from '../i18n';
import type { MatchConfig } from '../networking/protocol';
import type { CampaignOutcome } from '../services/Campaign';
import type { MatchRewards } from '../services/Progression';
import type { SaveData } from '../storage/schema';
import type { CharacterId } from '../types/game';

export type MenuPage = 'home' | 'campaign' | 'custom' | 'daily' | 'howto' | 'stats' | 'settings';

/** What to start after the character screen (Quick Play or Custom Battle). */
export type PendingStart = { mode: 'quick' } | { mode: 'custom' } | null;

export interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'achievement' | 'warning';
}

export interface LastMatch {
  config: MatchConfig;
  result: MatchResult;
  rewards: MatchRewards | null;
  campaign: CampaignOutcome | null;
}

export interface AppContextValue {
  state: AppState;
  page: MenuPage;
  setPage: (p: MenuPage) => void;
  save: SaveData;
  updateSave: (fn: (draft: SaveData) => void) => void;
  resetProgress: () => void;
  t: TFunction;
  locale: Locale;
  match: MatchConfig | null;
  last: LastMatch | null;
  pendingStart: PendingStart;
  debugParam: boolean;
  toasts: Toast[];
  pushToast: (text: string, kind?: Toast['kind']) => void;
  actions: {
    openCharacterSelect: (next: PendingStart) => void;
    closeCharacterSelect: () => void;
    selectCharacter: (id: CharacterId) => void;
    startQuick: () => void;
    startCustom: () => void;
    startDaily: () => void;
    startCampaign: (stageId: number) => void;
    /** From the result screen: play the next campaign stage. */
    nextStage: () => void;
    startFromCharacterSelect: () => void;
    onMatchReady: () => void;
    onMatchPhase: (phase: 'countdown' | 'playing' | 'suddenDeath' | 'ended') => void;
    onMatchEnd: (result: MatchResult) => void;
    pause: () => boolean;
    resume: () => boolean;
    restart: () => void;
    playAgain: () => void;
    toLobby: () => void;
    fail: (err: unknown) => void;
    recover: () => void;
  };
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp outside AppContext');
  return ctx;
}
