import React, { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from './game/audio';
import { GameEngine } from './game/controllers/GameEngine';
import {
  preloadAllGameAssets,
  subscribePreloadProgress,
  type PreloadProgress,
} from './game/preloader';
import { Stage1280x720 } from './ui/components/Primitives';
import { OfflineIndicator } from './ui/pwa/OfflineIndicator';
import { CourtView } from './ui/views/CourtView';
import { DutyView } from './ui/views/DutyView';
import { EndingView } from './ui/views/EndingView';
import { EveningView } from './ui/views/EveningView';
import { HayloftView } from './ui/views/HayloftView';
import { IntroView } from './ui/views/IntroView';
import { MorningReportView } from './ui/views/MorningReportView';
import { NightRaidView } from './ui/views/NightRaidView';
import { PreloadView } from './ui/views/PreloadView';
import { StartMenuView } from './ui/views/StartMenuView';

export const App: React.FC = () => {
  const engineRef = useRef<GameEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new GameEngine();
  }
  const engine = engineRef.current;

  const [, setTick] = useState(0);
  const [assetsReady, setAssetsReady] = useState(false);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [preloadProgress, setPreloadProgress] = useState<PreloadProgress>({
    percent: 0,
    stageText: 'Инициализация архива дела № 14/86...',
    loadedImages: 0,
    totalImages: 0,
    audioBytesLoaded: 0,
    audioBytesTotal: 0,
    done: false,
  });
  const [hayloftScene, setHayloftScene] = useState<{
    targetId: string;
    targetName: string;
    text: string;
  } | null>(null);

  const refresh = useCallback(() => {
    setTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let active = true;
    let readyTimer = 0;
    const unsubPreload = subscribePreloadProgress((p) => {
      if (!active) return;
      setPreloadProgress(p);
      if (p.done && !readyTimer) {
        readyTimer = window.setTimeout(() => {
          if (active) setAssetsReady(true);
        }, 200);
      }
    });
    void preloadAllGameAssets();

    const unsubs = [
      engine.bus.subscribe('PHASE_CHANGED', refresh),
      engine.bus.subscribe('GAME_ENDED', refresh),
      engine.bus.subscribe('RESIDENT_EXILED', refresh),
      engine.bus.subscribe('CULTIST_ELIMINATED', refresh),
    ];
    return () => {
      active = false;
      unsubPreload();
      if (readyTimer) window.clearTimeout(readyTimer);
      unsubs.forEach((u) => u());
    };
  }, [engine, refresh]);

  useEffect(() => {
    const unlockOnGesture = () => {
      soundEngine.unlock();
      setAudioUnlocked(true);
    };
    window.addEventListener('pointerdown', unlockOnGesture, { passive: true });
    window.addEventListener('keydown', unlockOnGesture, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockOnGesture);
      window.removeEventListener('keydown', unlockOnGesture);
    };
  }, []);

  const autoStartedRef = useRef(false);
  useEffect(() => {
    if (!assetsReady || autoStartedRef.current) return;
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      autoStartedRef.current = true;
      engine.startNewGame(true);
      refresh();
    }
  }, [assetsReady, engine, refresh]);

  const state = engine.state;
  const phase = !assetsReady ? 'preload' : hayloftScene ? 'hayloft' : state?.phase ?? 'menu';

  useEffect(() => {
    if (phase === 'preload') {
      soundEngine.setAmbient('none');
    } else if (phase === 'menu' || phase === 'intro') {
      soundEngine.setAmbient('intro');
    } else if (phase === 'morning_report' || phase === 'morning_council' || phase === 'day_duty') {
      soundEngine.setAmbient('day');
    } else if (phase === 'evening' || phase === 'night_raid' || phase === 'hayloft') {
      soundEngine.setAmbient('night');
    } else {
      soundEngine.setAmbient('none');
    }
  }, [phase]);

  const handleReturnToMenu = () => {
    engine.state = null;
    engine.currentVisitor = null;
    engine.dialogueEngine = null;
    setHayloftScene(null);
    refresh();
  };

  return (
    <Stage1280x720>
      {phase === 'preload' ? (
        <PreloadView
          progress={preloadProgress}
          audioUnlocked={audioUnlocked}
          onUnlockAudio={() => setAudioUnlocked(true)}
        />
      ) : phase === 'menu' || !state ? (
        <StartMenuView engine={engine} onRefresh={refresh} />
      ) : phase === 'hayloft' && hayloftScene ? (
        <HayloftView
          targetId={hayloftScene.targetId}
          targetName={hayloftScene.targetName}
          sceneText={hayloftScene.text}
          onFinish={() => {
            setHayloftScene(null);
            refresh();
          }}
        />
      ) : phase === 'intro' ? (
        <IntroView engine={engine} onRefresh={refresh} />
      ) : phase === 'morning_report' ? (
        <MorningReportView engine={engine} state={state} onRefresh={refresh} />
      ) : phase === 'morning_council' ? (
        <CourtView engine={engine} state={state} onRefresh={refresh} />
      ) : phase === 'day_duty' ? (
        <DutyView engine={engine} state={state} onRefresh={refresh} />
      ) : phase === 'evening' ? (
        <EveningView
          engine={engine}
          state={state}
          onRefresh={refresh}
          onOpenHayloft={(targetId, text) => {
            const ch = state.characters[targetId];
            setHayloftScene({
              targetId,
              targetName: ch?.name ?? targetId,
              text,
            });
          }}
        />
      ) : phase === 'night_raid' ? (
        <NightRaidView engine={engine} state={state} onRefresh={refresh} />
      ) : (
        <EndingView engine={engine} state={state} onReturnToMenu={handleReturnToMenu} />
      )}
      <OfflineIndicator />
    </Stage1280x720>
  );
};

export default App;
