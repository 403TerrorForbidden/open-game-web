import React, { useMemo, useState } from 'react';
import { soundEngine } from '../../game/audio';
import { GameEngine } from '../../game/controllers/GameEngine';
import { CASE_BRIEF_BODY, CASE_BRIEF_TITLE } from '../../game/data/roster';
import {
  getAchievements,
  getMatchHistory,
  getSaveMeta,
  hasSavedGame,
} from '../../game/storage';
import { AudioMuteButton, WaxSealSvg } from '../components/Primitives';
import { PWAInstallButton } from '../pwa/PWAInstallButton';

interface StartMenuViewProps {
  engine: GameEngine;
  onRefresh: () => void;
}

export const StartMenuView: React.FC<StartMenuViewProps> = ({ engine, onRefresh }) => {
  const [modal, setModal] = useState<'none' | 'brief' | 'archive'>('none');
  const [archiveTab, setArchiveTab] = useState<'achievements' | 'history'>('achievements');

  const hasSave = hasSavedGame(1);
  const saveMeta = useMemo(() => (hasSave ? getSaveMeta(1) : null), [hasSave]);
  const achievements = useMemo(() => getAchievements(), [modal]);
  const history = useMemo(() => getMatchHistory(), [modal]);

  const handleNewGame = () => {
    soundEngine.unlock();
    soundEngine.play('stamp');
    engine.startNewGame(false);
    onRefresh();
  };

  const handleContinue = () => {
    if (!hasSave) return;
    soundEngine.unlock();
    soundEngine.play('paper');
    engine.loadSavedGame(1);
    onRefresh();
  };

  return (
    <div
      className="soviet-lamp-bg"
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 40,
      }}
    >
      {/* Top right sound mute */}
      <div style={{ position: 'absolute', top: 18, right: 22 }}>
        <AudioMuteButton />
      </div>

      {/* Main Soviet Dossier Folder */}
      <div
        className="soviet-folder"
        style={{
          width: 960,
          height: 580,
          padding: 22,
          display: 'grid',
          gridTemplateColumns: '1.15fr 0.85fr',
          gap: 22,
          position: 'relative',
        }}
      >
        {/* Left Dossier Sheet */}
        <div
          className="soviet-paper soviet-paper-ruled soviet-paper-margin"
          style={{
            padding: '28px 28px 24px 52px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            position: 'relative',
          }}
        >
          <div>
            <div className="font-mono" style={{ fontSize: 12.5, fontWeight: 700, color: '#7A201B', letterSpacing: '0.07em' }}>
              СССР · МВД · СЕКРЕТНОЕ ДЕЛОПРОИЗВОДСТВО · 1986
            </div>
            <h1
              className="font-poster"
              style={{
                fontSize: 42,
                lineHeight: 1.05,
                margin: '12px 0 8px',
                color: '#1C1611',
                letterSpacing: '0.02em',
              }}
            >
              СВИДЕТЕЛИ КОЛОБКА
            </h1>
            <div className="font-header" style={{ fontSize: 19, color: '#7A201B', marginBottom: 6 }}>
              Оперативная часть посёлка «Заря-12» · Дело № 14/86
            </div>
            <div
              className="font-mono"
              style={{
                fontSize: 12,
                fontWeight: 700,
                color: '#3A2F24',
                marginBottom: 14,
                padding: '3px 8px',
                display: 'inline-block',
                border: '1px dashed #8C744A',
                backgroundColor: 'rgba(216, 199, 148, 0.45)',
              }}
            >
              Экспериментальная веб-версия (React-форк)
            </div>

            <div
              className="font-body"
              style={{
                fontSize: 15,
                lineHeight: 1.58,
                color: '#1C1611',
                borderTop: '1px solid #C6B486',
                paddingTop: 12,
              }}
            >
              Участковый лейтенант Пётр Громов пропал в ночном обходе. Дорога размыта, связь с районом обрублена.
              Среди одиннадцати жителей посёлка трое тайно готовят голодный обряд 1934 года.
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
            <div
              className="font-poster"
              style={{
                border: '3px solid #9E221C',
                color: '#9E221C',
                padding: '6px 14px',
                fontSize: 14,
                letterSpacing: '0.1em',
                transform: 'rotate(-6deg)',
                display: 'inline-block',
              }}
            >
              РОВД · К ИСПОЛНЕНИЮ
            </div>
            <WaxSealSvg size={94} label="ЗАРЯ-12" />
          </div>
        </div>

        {/* Right Menu Actions Panel */}
        <div
          className="soviet-baize"
          style={{
            padding: 26,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div
              className="font-header"
              style={{
                fontSize: 18,
                color: '#E8B254',
                borderBottom: '1px solid rgba(182, 137, 52, 0.45)',
                paddingBottom: 8,
                letterSpacing: '0.06em',
              }}
            >
              РАСПОРЯЖЕНИЯ ДЕЖУРНОГО
            </div>

            <button
              type="button"
              className="soviet-btn soviet-btn-paper"
              style={{ width: '100%', padding: '14px 16px', fontSize: 17 }}
              onClick={handleNewGame}
            >
              Открыть новое дело № 14/86
            </button>

            <button
              type="button"
              disabled={!hasSave}
              className="soviet-btn soviet-btn-paper-dark"
              style={{
                width: '100%',
                padding: '12px 16px',
                fontSize: 16,
                flexDirection: 'column',
                gap: 2,
              }}
              onClick={handleContinue}
            >
              <span>Продолжить дежурство</span>
              {saveMeta && (
                <span className="font-mono" style={{ fontSize: 12, color: '#3A2F24' }}>
                  День {saveMeta.day} · сохр. {saveMeta.updated_at}
                </span>
              )}
            </button>

            <button
              type="button"
              className="soviet-btn soviet-btn-bakelite"
              style={{ width: '100%', padding: '11px 16px', fontSize: 15 }}
              onClick={() => {
                soundEngine.play('paper');
                setModal('brief');
              }}
            >
              Оперативная справка по делу
            </button>

            <button
              type="button"
              className="soviet-btn soviet-btn-bakelite"
              style={{ width: '100%', padding: '11px 16px', fontSize: 15 }}
              onClick={() => {
                soundEngine.play('paper');
                setModal('archive');
              }}
            >
              Архив расследований и наград
            </button>

            <PWAInstallButton />
          </div>

          <div className="font-mono" style={{ fontSize: 12.5, color: '#D8C794', lineHeight: 1.5 }}>
            Управление: мышь или касание, [S]/[W] — стол/окошко, [N] — журнал, [M] — карта, [T] — коммутатор.
          </div>
        </div>
      </div>

      {/* Modal: Brief */}
      {modal === 'brief' && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundColor: 'rgba(10, 8, 6, 0.8)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 30,
          }}
          onClick={() => setModal('none')}
        >
          <div
            className="soviet-paper soviet-paper-ruled soviet-paper-margin"
            style={{ width: 680, padding: '26px 32px 24px 52px', display: 'flex', flexDirection: 'column', gap: 14 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="font-poster" style={{ fontSize: 19, color: '#7A201B' }}>
              {CASE_BRIEF_TITLE}
            </div>
            <div className="font-body" style={{ fontSize: 15, lineHeight: 1.58, whiteSpace: 'pre-wrap' }}>
              {CASE_BRIEF_BODY}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" className="soviet-btn soviet-btn-red" onClick={() => setModal('none')}>
                ЗАКРЫТЬ СПРАВКУ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Archive */}
      {modal === 'archive' && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundColor: 'rgba(10, 8, 6, 0.8)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 30,
          }}
          onClick={() => setModal('none')}
        >
          <div
            className="soviet-paper"
            style={{ width: 720, height: 470, padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1.5px solid #8C744A', paddingBottom: 8 }}>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className={`soviet-btn ${archiveTab === 'achievements' ? 'soviet-btn-baize' : 'soviet-btn-paper-dark'}`}
                  onClick={() => setArchiveTab('achievements')}
                >
                  Послужной список ({achievements.length})
                </button>
                <button
                  type="button"
                  className={`soviet-btn ${archiveTab === 'history' ? 'soviet-btn-baize' : 'soviet-btn-paper-dark'}`}
                  onClick={() => setArchiveTab('history')}
                >
                  Завершённые дела ({history.length})
                </button>
              </div>
              <button type="button" className="soviet-btn soviet-btn-red" onClick={() => setModal('none')}>
                ЗАКРЫТЬ
              </button>
            </div>

            <div className="soviet-scroll" style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
              {archiveTab === 'achievements' ? (
                achievements.length === 0 ? (
                  <div style={{ fontSize: 15, color: '#3A2F24', fontStyle: 'italic' }}>
                    Особых отметок о службе пока нет.
                  </div>
                ) : (
                  achievements.map((a) => (
                    <div key={a.code} style={{ padding: 10, background: 'rgba(216,199,148,0.55)', border: '1px solid #C6B486' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <strong className="font-header" style={{ fontSize: 16, color: '#7A201B' }}>{a.title}</strong>
                        <span className="font-mono" style={{ fontSize: 12, color: '#3A2F24' }}>{a.unlocked_at}</span>
                      </div>
                      <div style={{ fontSize: 14, marginTop: 4 }}>{a.description}</div>
                    </div>
                  ))
                )
              ) : history.length === 0 ? (
                <div style={{ fontSize: 15, color: '#3A2F24', fontStyle: 'italic' }}>
                  Архив завершённых дел пуст.
                </div>
              ) : (
                history.map((m) => (
                  <div key={m.id} style={{ padding: 10, background: 'rgba(216,199,148,0.55)', border: '1px solid #C6B486', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div className="font-header" style={{ fontSize: 15 }}>{m.ending_code}</div>
                      <div className="font-mono" style={{ fontSize: 12.5, color: '#3A2F24' }}>
                        Дней: {m.days_survived} · Обезврежено сектантов: {m.cultists_eliminated}/3
                      </div>
                    </div>
                    <span className="font-mono" style={{ fontSize: 12, color: '#3A2F24' }}>{m.finished_at}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
