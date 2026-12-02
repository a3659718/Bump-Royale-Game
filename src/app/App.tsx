import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { audio } from '../game/audio/AudioManager';
import { GameStateMachine, type AppState } from '../game/core/GameStateMachine';
import type { MatchResult } from '../game/systems/ScoreManager';
import { translator } from '../i18n';
import type { MatchConfig } from '../networking/protocol';
import {
  buildMatch,
  dailyChallenge,
  dailyMatch,
  quickBattle,
  type HumanSetup,
} from '../services/MatchFactory';
import { applyCampaignResult, campaignMatch, getStage, type CampaignOutcome } from '../services/Campaign';
import { applyMatchResult, ACHIEVEMENTS } from '../services/Progression';
import { SaveDataManager } from '../storage/SaveDataManager';
import type { SaveData } from '../storage/schema';
import {
  AppContext,
  type AppContextValue,
  type LastMatch,
  type MenuPage,
  type PendingStart,
  type Toast,
} from '../state/AppContext';
import { Toasts } from '../components/Toasts';
import { prefetchPhaserHost } from '../game/rendering/loadPhaserHost';
import { MainMenu } from './screens/MainMenu';
import { CharacterSelect } from './screens/CharacterSelect';
import { GameView } from './screens/GameView';
import { ResultScreen } from './screens/ResultScreen';
import { ErrorScreen } from './screens/ErrorScreen';

const saveManager = new SaveDataManager();

function humanFrom(save: SaveData): HumanSetup {
  const id = save.profile.characterId;
  return { name: save.profile.name, characterId: id, skin: save.profile.skins[id] ?? 0 };
}

export function App(): ReactNode {
  const fsmRef = useRef<GameStateMachine>(new GameStateMachine('BOOT'));
  const fsm = fsmRef.current;
  const [state, setState] = useState<AppState>(fsm.state);
  const [page, setPage] = useState<MenuPage>('home');
  const [save, setSave] = useState<SaveData>(saveManager.data);
  const [match, setMatch] = useState<MatchConfig | null>(null);
  const [last, setLast] = useState<LastMatch | null>(null);
  const [pendingStart, setPendingStart] = useState<PendingStart>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);
  const debugParam = useMemo(() => new URLSearchParams(window.location.search).has('debug'), []);
  const t = useMemo(() => translator(save.settings.locale), [save.settings.locale]);

  useEffect(() => fsm.subscribe((to) => setState(to)), [fsm]);

  const pushToast = useCallback((text: string, kind: Toast['kind'] = 'info') => {
    const id = ++toastId.current;
    setToasts((ts) => [...ts.slice(-3), { id, text, kind }]);
    window.setTimeout(() => setToasts((ts) => ts.filter((x) => x.id !== id)), 3200);
  }, []);

  const updateSave = useCallback(
    (fn: (d: SaveData) => void) => {
      const next = saveManager.update(fn);
      setSave(next);
      if (saveManager.lastSaveError) pushToast(translator(next.settings.locale)('error.storage'), 'warning');
    },
    [pushToast],
  );

  // Boot sequence: BOOT → ASSET_LOADING → MAIN_MENU (all assets are procedural; nothing to download).
  useEffect(() => {
    if (fsm.state !== 'BOOT') return;
    fsm.transition('ASSET_LOADING');
    if (saveManager.loadStatus === 'corrupt') pushToast(t('error.corrupt'), 'warning');
    if (!saveManager.persistent) pushToast(t('error.storage'), 'warning');
    document.documentElement.lang = save.settings.locale;
    fsm.transition('MAIN_MENU');
    prefetchPhaserHost(); // the renderer downloads while the player browses the menu
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    document.documentElement.lang = save.settings.locale;
    document.title = `${t('app.title')} – ${t('app.slogan')}`;
  }, [save.settings.locale, t]);

  useEffect(() => {
    audio.setVolumes(save.settings.sfxVolume, save.settings.musicVolume, save.settings.muted);
  }, [save.settings.sfxVolume, save.settings.musicVolume, save.settings.muted]);

  // Audio may only start after a user gesture.
  useEffect(() => {
    const unlock = () => {
      audio.unlock();
      if (!fsm.isInMatch()) audio.startMusic('menu');
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [fsm]);

  const launch = useCallback(
    (config: MatchConfig) => {
      if (!fsm.transition('MATCH_SETUP')) return; // guards against double starts
      setMatch(config);
    },
    [fsm],
  );

  const configForRepeat = useCallback((prev: MatchConfig): MatchConfig => {
    const human = humanFrom(saveManager.data);
    if (prev.mode === 'campaign') {
      const stage = getStage(prev.campaignStage ?? 1);
      if (stage) return campaignMatch(human, stage);
    }
    if (prev.mode === 'daily') {
      return dailyMatch(human, dailyChallenge());
    }
    if (prev.mode === 'quick') return quickBattle(human, saveManager.data.settings.quickDifficulty);
    return buildMatch({ mode: 'custom', human, custom: saveManager.data.custom });
  }, []);

  const actions = useMemo<AppContextValue['actions']>(
    () => ({
      openCharacterSelect: (next) => {
        setPendingStart(next);
        fsm.transition('CHARACTER_SELECTION');
      },
      closeCharacterSelect: () => {
        setPendingStart(null);
        fsm.transition('MAIN_MENU');
      },
      selectCharacter: (id) => updateSave((d) => void (d.profile.characterId = id)),
      startQuick: () =>
        launch(quickBattle(humanFrom(saveManager.data), saveManager.data.settings.quickDifficulty)),
      startCustom: () =>
        launch(
          buildMatch({ mode: 'custom', human: humanFrom(saveManager.data), custom: saveManager.data.custom }),
        ),
      startDaily: () => launch(dailyMatch(humanFrom(saveManager.data), dailyChallenge())),
      startCampaign: (stageId) => {
        const stage = getStage(stageId);
        if (stage) launch(campaignMatch(humanFrom(saveManager.data), stage));
      },
      nextStage: () => {
        const next = getStage((last?.config.campaignStage ?? 0) + 1);
        if (!next || fsm.state !== 'RESULT_SCREEN') return;
        launch(campaignMatch(humanFrom(saveManager.data), next));
      },
      startFromCharacterSelect: () => {
        const human = humanFrom(saveManager.data);
        if (pendingStart?.mode === 'custom') {
          launch(buildMatch({ mode: 'custom', human, custom: saveManager.data.custom }));
        } else {
          launch(quickBattle(human, saveManager.data.settings.quickDifficulty));
        }
        setPendingStart(null);
      },
      onMatchReady: () => {
        fsm.transition('COUNTDOWN');
      },
      onMatchPhase: (phase) => {
        if (phase === 'playing') fsm.transition('PLAYING');
        else if (phase === 'suddenDeath') fsm.transition('SUDDEN_DEATH');
        else if (phase === 'ended') fsm.transition('MATCH_ENDED');
      },
      onMatchEnd: (result: MatchResult) => {
        if (fsm.state !== 'MATCH_ENDED') fsm.transition('MATCH_ENDED');
        if (!match) return;
        if (last?.result.matchId === result.matchId) return; // never settle twice
        const daily = match.mode === 'daily' ? { dateKey: dailyChallenge().dateKey } : null;
        let rewards = null as LastMatch['rewards'];
        let campaign = null as CampaignOutcome | null;
        const tr = translator(saveManager.data.settings.locale);
        updateSave((d) => {
          rewards = applyMatchResult(d, result, 'p1', match.mapId, daily);
          const me = result.standings.find((s) => s.id === 'p1');
          if (match.mode === 'campaign' && match.campaignStage && me) {
            campaign = applyCampaignResult(d, match.campaignStage, me, result.draw);
          }
        });
        const unlocked = [...(rewards?.newAchievements ?? []), ...(campaign?.newAchievements ?? [])];
        for (const id of unlocked) {
          const def = ACHIEVEMENTS.find((a) => a.id === id);
          if (def) pushToast(`🏆 ${tr('ach.unlocked')} ${tr(def.nameKey)}`, 'achievement');
        }
        setLast({ config: match, result, rewards, campaign });
        fsm.transition('RESULT_SCREEN');
      },
      pause: () => fsm.transition('PAUSED'),
      resume: () => {
        const back = fsm.pausedFrom;
        return back ? fsm.transition(back) : false;
      },
      restart: () => {
        if (!match) return;
        const cfg = configForRepeat(match);
        if (fsm.transition('MATCH_SETUP')) setMatch(cfg);
      },
      playAgain: () => {
        const prev = last?.config ?? match;
        if (!prev || fsm.state !== 'RESULT_SCREEN') return;
        launch(configForRepeat(prev));
      },
      toLobby: () => {
        if (fsm.transition('MAIN_MENU')) {
          setMatch(null);
          setPage('home');
          audio.startMusic('menu');
        }
      },
      fail: (err) => {
        console.error('[BumpRoyale] fatal error', err);
        fsm.fail();
      },
      recover: () => {
        fsm.transition('RECOVERY');
        setMatch(null);
        setPage('home');
        fsm.transition('MAIN_MENU');
      },
    }),
    [fsm, launch, updateSave, pendingStart, match, last, configForRepeat, pushToast],
  );

  const ctx: AppContextValue = {
    state,
    page,
    setPage,
    save,
    updateSave,
    resetProgress: () => setSave(saveManager.reset()),
    t,
    locale: save.settings.locale,
    match,
    last,
    pendingStart,
    debugParam,
    toasts,
    pushToast,
    actions,
  };

  const inMatch = ['MATCH_SETUP', 'COUNTDOWN', 'PLAYING', 'SUDDEN_DEATH', 'PAUSED', 'MATCH_ENDED'].includes(
    state,
  );

  return (
    <AppContext.Provider value={ctx}>
      <div className="app" data-state={state} data-reduced-motion={save.settings.reducedMotion || undefined}>
        {(state === 'BOOT' || state === 'ASSET_LOADING') && <div className="loading">{t('app.loading')}</div>}
        {state === 'MAIN_MENU' && <MainMenu />}
        {state === 'CHARACTER_SELECTION' && <CharacterSelect />}
        {inMatch && match && <GameView key={match.matchId} config={match} />}
        {state === 'RESULT_SCREEN' && last && <ResultScreen />}
        {(state === 'ERROR' || state === 'RECOVERY') && <ErrorScreen />}
        <Toasts />
      </div>
    </AppContext.Provider>
  );
}
