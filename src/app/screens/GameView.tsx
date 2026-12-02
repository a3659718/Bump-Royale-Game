import { useEffect, useRef, useState, type ReactNode } from 'react';
import { GameEngine, type HudState } from '../../game/core/GameEngine';
import type { PhaserHost } from '../../game/rendering/PhaserHost';
import { loadPhaserHost } from '../../game/rendering/loadPhaserHost';
import type { MatchConfig } from '../../networking/protocol';
import { useApp } from '../../state/AppContext';
import { Hud } from '../../components/Hud';
import { TouchControls } from '../../components/TouchControls';
import { Btn } from '../../components/ui';
import { DebugOverlay } from '../../components/DebugOverlay';

declare global {
  interface Window {
    /** Read-only inspection hook, only installed with ?debug in the URL. */
    __BUMP_ROYALE__?: { snapshot: () => unknown; state: () => string };
  }
}

function wantsTouch(mode: 'auto' | 'always' | 'never'): boolean {
  if (mode === 'always') return true;
  if (mode === 'never') return false;
  return typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
}

export function GameView(props: { config: MatchConfig }): ReactNode {
  const app = useApp();
  const { t, save, state, debugParam } = app;
  const containerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [hud, setHud] = useState<HudState | null>(null);
  const [spectating, setSpectating] = useState(false);
  const [loading, setLoading] = useState(true);
  // Latest app callbacks without re-creating the engine.
  const appRef = useRef(app);
  appRef.current = app;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let cancelled = false;
    let host: PhaserHost | null = null;
    const settings = appRef.current.save.settings;
    const engine = new GameEngine(props.config, settings, {
      onHud: (h) => setHud(h),
      onPhase: (p) => appRef.current.actions.onMatchPhase(p),
      onEnd: (r) => appRef.current.actions.onMatchEnd(r),
      onMeta: (a) => {
        const cur = appRef.current;
        if (a === 'mute') cur.updateSave((d) => void (d.settings.muted = !d.settings.muted));
        if (a === 'pause') {
          if (cur.state === 'PAUSED') {
            if (cur.actions.resume()) engine.resume();
          } else if (cur.actions.pause()) engine.pause();
        }
      },
      onError: (e) => appRef.current.actions.fail(e),
    });
    engineRef.current = engine;

    loadPhaserHost()
      .then(({ PhaserHost }) => {
        if (cancelled) return;
        host = new PhaserHost(container, engine, settings);
        host.start({
          youLabel: appRef.current.t('hud.you'),
          onReady: () => {
            if (cancelled) return;
            setLoading(false);
            engine.start();
            appRef.current.actions.onMatchReady();
          },
          onError: (e) => appRef.current.actions.fail(e),
        });
      })
      .catch((e) => appRef.current.actions.fail(e));

    if (debugParam) {
      window.__BUMP_ROYALE__ = {
        snapshot: () => engine.adapter.snapshot(),
        state: () => appRef.current.state,
      };
    }

    // Lose focus → pause, so nobody falls off while switching apps.
    const autoPause = () => {
      const cur = appRef.current;
      if (['COUNTDOWN', 'PLAYING', 'SUDDEN_DEATH'].includes(cur.state) && cur.actions.pause()) engine.pause();
    };
    // Closing the tab (or the phone killing it in the background) after being knocked out must
    // still bank the match: mobile browsers often only fire visibilitychange, desktop fires pagehide.
    const settle = () => {
      engine.settleIfHumanOut();
    };
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        settle();
        autoPause();
      }
    };
    window.addEventListener('blur', autoPause);
    window.addEventListener('pagehide', settle);
    document.addEventListener('visibilitychange', onVis);
    document.body.classList.add('in-game');

    return () => {
      cancelled = true;
      window.removeEventListener('blur', autoPause);
      window.removeEventListener('pagehide', settle);
      document.removeEventListener('visibilitychange', onVis);
      document.body.classList.remove('in-game');
      host?.destroy();
      engine.destroy();
      engineRef.current = null;
      if (window.__BUMP_ROYALE__) delete window.__BUMP_ROYALE__;
    };
  }, [props.config, debugParam]);

  useEffect(() => {
    engineRef.current?.updateSettings(save.settings);
  }, [save.settings]);

  const engine = engineRef.current;
  const paused = state === 'PAUSED';
  const showTouch = wantsTouch(save.settings.touchControls);
  const meOut = !!hud?.meOut && hud.phase !== 'ended';

  return (
    <div
      className={`game-view ${showTouch ? 'touch' : ''}`}
      data-testid="game-view"
      data-phase={hud?.phase ?? 'loading'}
    >
      <div className="game-canvas" ref={containerRef} />
      {loading && <div className="game-loading">{t('app.loading')}</div>}
      {hud && (
        <Hud hud={hud} touch={showTouch} onPause={() => engine && app.actions.pause() && engine.pause()} />
      )}
      {hud && engine && showTouch && !meOut && !paused && <TouchControls input={engine.input} hud={hud} />}
      {(save.settings.debug || debugParam) && hud?.debug && <DebugOverlay info={hud.debug} />}

      {meOut && !spectating && !paused && (
        <div className="overlay" data-testid="eliminated-overlay">
          <div className="card overlay-card">
            <h2>{t('hud.eliminated')}</h2>
            {hud?.myPlacement && (
              <p className="big-place">{t('hud.placement', { place: hud.myPlacement })}</p>
            )}
            <div className="row-buttons">
              <Btn onClick={() => setSpectating(true)} testId="spectate">
                👀 {t('hud.spectate')}
              </Btn>
              <Btn variant="big" onClick={() => engine?.skipToResults()} testId="skip-results">
                ⏭ {t('hud.skip')}
              </Btn>
            </div>
          </div>
        </div>
      )}
      {meOut && spectating && !paused && (
        <div className="spectate-bar">
          <Btn variant="primary" onClick={() => engine?.skipToResults()} testId="skip-results">
            ⏭ {t('hud.skip')}
          </Btn>
        </div>
      )}

      {paused && (
        <div className="overlay" data-testid="pause-menu">
          <div className="card overlay-card">
            <h2>⏸ {t('hud.paused')}</h2>
            <div className="col-buttons">
              <Btn
                variant="big"
                testId="resume"
                onClick={() => {
                  if (app.actions.resume()) engine?.resume();
                }}
              >
                ▶ {t('hud.resume')}
              </Btn>
              <Btn onClick={app.actions.restart} testId="restart">
                🔄 {t('hud.restart')}
              </Btn>
              <Btn
                onClick={() => app.updateSave((d) => void (d.settings.muted = !d.settings.muted))}
                testId="pause-mute"
              >
                {save.settings.muted ? '🔈' : '🔇'} {t('action.mute')}
              </Btn>
              <Btn
                variant="danger"
                onClick={() => {
                  // Already knocked out? Bank the match (shows the results) instead of discarding it.
                  if (!engine?.settleIfHumanOut()) app.actions.toLobby();
                }}
                testId="quit"
              >
                🏠 {t('hud.quit')}
              </Btn>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
