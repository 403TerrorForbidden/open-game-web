import React, { useMemo, useState } from 'react';
import { soundEngine } from '../../game/audio';
import { GameEngine } from '../../game/controllers/GameEngine';
import { CULT_LOCATIONS } from '../../game/night/world';
import { getLivingResidents, getRaidAllies, hasSecretPassageLead } from '../../game/rules';
import type { GameState } from '../../game/types';
import { AudioMuteButton, InkStampOverlay, RitualGauge, TearOffCalendar } from '../components/Primitives';

interface NightRaidViewProps {
  engine: GameEngine;
  state: GameState;
  onRefresh: () => void;
}

export const NightRaidView: React.FC<NightRaidViewProps> = ({ engine, state, onRefresh }) => {
  const [muzzleFlash, setMuzzleFlash] = useState(false);
  const [stampState, setStampState] = useState<{ key: number; text: string | null; positive: boolean }>({
    key: 0,
    text: null,
    positive: false,
  });

  const allies = useMemo(() => getRaidAllies(state), [state]);
  const hasTunnel = useMemo(() => hasSecretPassageLead(state), [state]);
  const cultAlive = useMemo(
    () => getLivingResidents(state).filter((c) => c.layer2_faction === 'cult').length,
    [state],
  );
  const hasTractor = allies.some((a) => a.includes('Степан'));
  const siteIdx = Math.max(0, Math.min(2, state.cult_site_index));
  const siteName = CULT_LOCATIONS[siteIdx][2];
  const stage = Math.max(1, Math.min(3, state.raid_phase || 1));

  const handleAction = (action: string, isGun = false) => {
    if (isGun && state.bullets > 0) {
      soundEngine.play('gunshot');
      setMuzzleFlash(true);
      window.setTimeout(() => setMuzzleFlash(false), 240);
      setStampState((prev) => ({ key: prev.key + 1, text: 'ОГОНЬ!', positive: false }));
    } else {
      soundEngine.play('cock');
    }
    engine.advanceRaidStage(action);
    onRefresh();
  };

  const handleBackToEvening = () => {
    soundEngine.play('paper');
    state.phase = 'evening';
    onRefresh();
  };

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        backgroundColor: '#0A0D0C',
      }}
    >
      {/* Atmospheric night forest + mill SVG scene */}
      <svg
        width="1280"
        height="720"
        viewBox="0 0 1280 720"
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="nightSky" cx="55%" cy="35%" r="70%">
            <stop offset="0%" stopColor={state.raid_stealth ? '#1A2421' : '#331614'} />
            <stop offset="100%" stopColor="#080A09" />
          </radialGradient>
          <radialGradient id="furnaceGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#E8B254" stopOpacity="0.85" />
            <stop offset="55%" stopColor="#9E221C" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#9E221C" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width="1280" height="720" fill="url(#nightSky)" />

        {/* Moon */}
        <circle cx="960" cy="130" r="38" fill="#EAE0B8" fillOpacity="0.18" />

        {/* Distant pines silhouettes */}
        {[80, 170, 260, 350, 930, 1020, 1110, 1200].map((px, i) => (
          <polygon
            key={px}
            points={`${px},520 ${px - 45},${660} ${px + 45},${660}`}
            fill="#0F1412"
            opacity={0.75 + (i % 2) * 0.15}
          />
        ))}

        {/* Old Brick Mill / Shrine */}
        <rect x="490" y="250" width="300" height="270" fill="#181310" stroke="#2D2722" strokeWidth="2" />
        <polygon points="470,250 640,150 810,250" fill="#120E0C" />
        {/* Mill sails */}
        <line x1="640" y1="270" x2="770" y2="140" stroke="#2A221B" strokeWidth="6" />
        <line x1="640" y1="270" x2="510" y2="400" stroke="#2A221B" strokeWidth="6" />
        <line x1="640" y1="270" x2="510" y2="140" stroke="#2A221B" strokeWidth="6" />
        <line x1="640" y1="270" x2="770" y2="400" stroke="#2A221B" strokeWidth="6" />

        {/* Furnace glow */}
        <circle cx="640" cy="440" r="140" fill="url(#furnaceGlow)" />
        <rect x="615" y="425" width="50" height="65" rx="22" fill="#E8B254" fillOpacity="0.65" />

        {/* Optional tractor searchlight */}
        {hasTractor && (
          <polygon
            points="0,580 620,310 690,460 0,680"
            fill="#EAE0B8"
            fillOpacity="0.09"
          />
        )}
      </svg>

      {/* Content overlay */}
      <div
        style={{
          position: 'relative',
          zIndex: 10,
          height: '100%',
          padding: '18px 32px 24px',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        {/* Top bar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <TearOffCalendar day={state.day} />
            <div>
              <div className="font-poster" style={{ fontSize: 25, color: '#E8B254' }}>
                НОЧНОЙ РЕЙД · ЭТАП {stage} ИЗ III
              </div>
              <div className="font-mono" style={{ fontSize: 13, color: '#EAE0B8', marginTop: 4 }}>
                ЦЕЛЬ: {siteName} · ПАТРОНЫ: {state.bullets} · СОЮЗНИКИ: {allies.length} · СЕКТАНТОВ: {cultAlive}
              </div>
              <div style={{ width: 340, marginTop: 6 }}>
                <RitualGauge progress={state.ritual_progress} max={state.ritual_max} />
              </div>
            </div>
          </div>
          <AudioMuteButton />
        </div>

        {/* Main 2 columns */}
        <div style={{ display: 'grid', gridTemplateColumns: '1.15fr 0.85fr', gap: 18, flex: 1, minHeight: 0 }}>
          {/* Left: Raid Log Sheet */}
          <div className="soviet-paper soviet-paper-ruled soviet-paper-margin" style={{ padding: '18px 22px 16px 48px', display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 }}>
            <div className="font-header" style={{ fontSize: 16, color: '#7A201B', borderBottom: '1.5px solid #8C744A', paddingBottom: 4 }}>
              ХОД ОПЕРАЦИИ НА ПРОСЕКЕ
            </div>
            <div className="soviet-scroll" style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
              {state.raid_log.length === 0 ? (
                <div className="font-body" style={{ fontSize: 15, lineHeight: 1.55 }}>
                  Отряд вышел на лесную просеку к объекту «{siteName}». Впереди между елями тянет сладковатым печным дымом и слышен гул растопленной печи. Выберите способ сближения.
                </div>
              ) : (
                state.raid_log.map((ln, idx) => (
                  <div
                    key={idx}
                    className="font-body"
                    style={{
                      padding: '8px 10px',
                      backgroundColor: 'rgba(216,199,148,0.5)',
                      borderLeft: '3px solid #7A201B',
                      fontSize: 15,
                      lineHeight: 1.48,
                    }}
                  >
                    {ln}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Right: Forces & Tactical Stage Actions */}
          <div className="soviet-baize" style={{ padding: 18, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="font-header" style={{ fontSize: 16, color: '#E8B254', borderBottom: '1px solid rgba(182,137,52,0.45)', paddingBottom: 4 }}>
                СОСТАВ ШТУРМОВОЙ ГРУППЫ:
              </div>
              {allies.length === 0 ? (
                <div className="font-body" style={{ fontSize: 14, color: '#ff8a80' }}>
                  Вы идёте в рейд в одиночку — поддержки из села нет.
                </div>
              ) : (
                allies.map((a, i) => (
                  <div key={i} className="font-mono" style={{ fontSize: 13.5, color: '#8AD694' }}>
                    + {a}
                  </div>
                ))
              )}
              {hasTunnel && (
                <div className="font-mono" style={{ fontSize: 12.5, color: '#E8B254', marginTop: 4 }}>
                  [ЧЕРТЁЖ 1934 Г.: известен потайной дымоходный лаз]
                </div>
              )}
            </div>

            {/* Stage Buttons */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="font-header" style={{ fontSize: 14, color: '#EAE0B8' }}>
                {stage === 1
                  ? 'ЭТАП I · СБЛИЖЕНИЕ С ПЕЧЬЮ:'
                  : stage === 2
                    ? 'ЭТАП II · ПРОРЫВ К ПОДВАЛУ:'
                    : 'ЭТАП III · ОПАРНЫЙ ЧАН И ПЕЧЬ:'}
              </div>

              {stage === 1 && (
                <>
                  <button
                    type="button"
                    className="soviet-btn soviet-btn-paper"
                    style={{ width: '100%', padding: '10px 12px', fontSize: 14 }}
                    onClick={() => handleAction('stealth')}
                  >
                    Скрытный подход низиной (сохранить тишину)
                  </button>
                  <button
                    type="button"
                    className="soviet-btn soviet-btn-paper-dark"
                    style={{ width: '100%', padding: '10px 12px', fontSize: 14 }}
                    onClick={() => handleAction('tractor_light')}
                  >
                    {hasTractor ? 'Ослепить фарой ДТ-75 (Степан)' : 'Напролом с карманным фонарём'}
                  </button>
                  <button
                    type="button"
                    className="soviet-btn soviet-btn-red"
                    style={{ width: '100%', padding: '10px 12px', fontSize: 14 }}
                    onClick={() => handleAction('rush')}
                  >
                    Лобовой штурм к воротам
                  </button>
                  <button
                    type="button"
                    className="soviet-btn soviet-btn-bakelite"
                    style={{ width: '100%', padding: '8px 10px', fontSize: 13, marginTop: 4 }}
                    onClick={handleBackToEvening}
                  >
                    &lt;&lt; Отложить штурм и вернуться к вечеру
                  </button>
                </>
              )}

              {stage === 2 && (
                <>
                  <button
                    type="button"
                    className="soviet-btn soviet-btn-red"
                    style={{ width: '100%', padding: '10px 12px', fontSize: 14 }}
                    onClick={() => handleAction('shoot', true)}
                  >
                    {state.bullets > 0
                      ? `Открыть огонь из нагана (патр.: ${state.bullets})`
                      : 'Броситься врукопашную (патронов 0)'}
                  </button>
                  <button
                    type="button"
                    className="soviet-btn soviet-btn-paper"
                    style={{ width: '100%', padding: '10px 12px', fontSize: 14 }}
                    onClick={() => handleAction('secret_tunnel')}
                  >
                    {hasTunnel ? 'Обойти через дымоходный лаз 1934 г.' : 'Искать боковой лаз наугад'}
                  </button>
                  <button
                    type="button"
                    className="soviet-btn soviet-btn-paper-dark"
                    style={{ width: '100%', padding: '10px 12px', fontSize: 14 }}
                    onClick={() => handleAction('bluff')}
                  >
                    Назвать имена и потребовать сдачи
                  </button>
                </>
              )}

              {stage === 3 && (
                <>
                  <button
                    type="button"
                    className="soviet-btn soviet-btn-paper"
                    style={{ width: '100%', padding: '11px 12px', fontSize: 14 }}
                    onClick={() => handleAction('rescue_gromov')}
                  >
                    Выбить дверь подклета и спасти Громова!
                  </button>
                  <button
                    type="button"
                    className="soviet-btn soviet-btn-red"
                    style={{ width: '100%', padding: '11px 12px', fontSize: 14 }}
                    onClick={() => handleAction('extinguish_oven', true)}
                  >
                    {state.bullets > 0
                      ? 'Сбить заслонку выстрелом и залить печь'
                      : 'Опрокинуть кадки с водой в топку печи'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {muzzleFlash && (
        <div
          className="muzzle-flash-anim"
          style={{ position: 'absolute', inset: 0, backgroundColor: '#FFE8B0', pointerEvents: 'none', zIndex: 85 }}
        />
      )}
      <InkStampOverlay text={stampState.text} positive={stampState.positive} triggerKey={stampState.key} />
    </div>
  );
};
