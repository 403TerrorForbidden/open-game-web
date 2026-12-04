import React from 'react';
import { soundEngine } from '../../game/audio';
import type { PreloadProgress } from '../../game/preloader';
import { WaxSealSvg } from '../components/Primitives';

interface PreloadViewProps {
  progress: PreloadProgress;
  audioUnlocked: boolean;
  onUnlockAudio: () => void;
}

export const PreloadView: React.FC<PreloadViewProps> = ({
  progress,
  audioUnlocked,
  onUnlockAudio,
}) => {
  const mbLoaded = (progress.audioBytesLoaded / (1024 * 1024)).toFixed(1);
  const mbTotal =
    progress.audioBytesTotal > 0 ? (progress.audioBytesTotal / (1024 * 1024)).toFixed(1) : '7.4';

  const handleInteraction = () => {
    soundEngine.unlock();
    onUnlockAudio();
  };

  return (
    <div
      className="soviet-lamp-bg"
      onPointerDown={handleInteraction}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 40,
        cursor: 'pointer',
      }}
    >
      <div
        className="soviet-folder"
        style={{
          width: 780,
          padding: 20,
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.85)',
        }}
      >
        <div
          className="soviet-paper soviet-paper-ruled soviet-paper-margin"
          style={{
            padding: '28px 34px 26px 56px',
            display: 'flex',
            flexDirection: 'column',
            gap: 18,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 18 }}>
            <div>
              <div className="font-mono" style={{ fontSize: 12, color: '#7A201B', letterSpacing: '0.08em', fontWeight: 700 }}>
                СССР · МВД · СЕКРЕТНОЕ ДЕЛОПРОИЗВОДСТВО · 1986
              </div>
              <h1
                className="font-poster"
                style={{
                  fontSize: 38,
                  lineHeight: 1.06,
                  margin: '10px 0 6px',
                  color: '#1C1611',
                  letterSpacing: '0.02em',
                }}
              >
                СВИДЕТЕЛИ КОЛОБКА
              </h1>
              <div className="font-header" style={{ fontSize: 18, color: '#7A201B' }}>
                Подготовка материалов следственного дела № 14/86
              </div>
            </div>
            <WaxSealSvg size={92} label="ЗАРЯ-12" />
          </div>

          <div
            style={{
              padding: '14px 16px',
              backgroundColor: 'rgba(216, 199, 148, 0.55)',
              border: '1.5px solid #8C744A',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
              <span className="font-header" style={{ fontSize: 16, color: '#1C1611' }}>
                {progress.stageText}
              </span>
              <span className="font-mono" style={{ fontSize: 16, fontWeight: 700, color: '#7A201B' }}>
                {progress.percent}%
              </span>
            </div>

            {/* Soviet Dossier Progress Bar */}
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress.percent}
              style={{
                width: '100%',
                height: 22,
                backgroundColor: '#1C1611',
                border: '2px solid #8C744A',
                padding: 2,
                boxShadow: 'inset 0 2px 6px rgba(0,0,0,0.65)',
              }}
            >
              <div
                style={{
                  width: `${progress.percent}%`,
                  height: '100%',
                  background:
                    progress.done
                      ? 'linear-gradient(90deg, #24402F 0%, #3E6B4E 100%)'
                      : 'linear-gradient(90deg, #7A201B 0%, #9E221C 60%, #B68934 100%)',
                  transition: 'width 0.14s ease-out',
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <span className="font-mono" style={{ fontSize: 12, color: '#3A2F24' }}>
                Фотокарточки и схемы: {progress.loadedImages} / {progress.totalImages} · Плёнка: {mbLoaded} / {mbTotal} МБ
              </span>
              <span
                className="font-mono"
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  color: audioUnlocked ? '#24402F' : '#7A201B',
                }}
              >
                {audioUnlocked ? 'Звук активирован' : 'Нажмите экран для включения звука'}
              </span>
            </div>
          </div>

          <div className="font-body" style={{ fontSize: 14, color: '#3A2F24', lineHeight: 1.45 }}>
            Все иллюстрации, фототаблицы подозреваемых, шрифты и фонограмма предварительно загружаются в память,
            чтобы допросы, смена декораций и музыка воспроизводились без задержек.
          </div>
        </div>
      </div>
    </div>
  );
};
