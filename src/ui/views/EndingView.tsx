import React, { useMemo, useState } from 'react';
import { soundEngine } from '../../game/audio';
import { GameEngine } from '../../game/controllers/GameEngine';
import {
  computeCharacterEpilogues,
  computeVillageEpilogue,
  getEndingDefinition,
  getEndingImageCandidates,
} from '../../game/rules';
import { assetUrl } from '../../game/utils/assetUrl';
import type { GameState } from '../../game/types';
import { AudioMuteButton, WaxSealSvg } from '../components/Primitives';

interface EndingViewProps {
  engine: GameEngine;
  state: GameState;
  onReturnToMenu: () => void;
}

export const EndingView: React.FC<EndingViewProps> = ({ state, onReturnToMenu }) => {
  const [sheet, setSheet] = useState<1 | 2>(1);
  const [epPage, setEpPage] = useState(0);

  const meta = getEndingDefinition(state.ending_code);
  const imgs = getEndingImageCandidates(state.ending_code);
  const photoPath = imgs[0] ? assetUrl(`assets/${imgs[0]}`) : assetUrl('assets/desk_ready/court_bg.png');

  const [epTitle, epBody] = useMemo(() => computeVillageEpilogue(state), [state]);
  const charEpilogues = useMemo(() => computeCharacterEpilogues(state), [state]);
  const chars = useMemo(() => Object.values(state.characters), [state.characters]);

  const title = meta?.title ?? 'ПОСТАНОВЛЕНИЕ ПО ДЕЛУ № 14/86';
  const summary = state.ending_summary || meta?.default_summary || '';
  const isVictory = meta?.is_victory ?? state.ending_code?.startsWith('victory');

  const epSlice = charEpilogues.slice(epPage * 6, epPage * 6 + 6);
  const totalEpPages = Math.max(1, Math.ceil(charEpilogues.length / 6));

  return (
    <div
      className="soviet-lamp-bg"
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        padding: '24px 44px',
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
      }}
    >
      {/* Main Dossier Sheet */}
      <div
        className="soviet-paper soviet-paper-ruled soviet-paper-margin"
        style={{
          flex: 1,
          minHeight: 0,
          padding: '20px 26px 18px 54px',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          position: 'relative',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '2px solid #8C744A', paddingBottom: 10, gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <div className="font-mono" style={{ fontSize: 12.5, color: '#3A2F24', fontWeight: 700 }}>
              ИТОГОВЫЙ ПРОТОКОЛ · ДЕНЬ {state.day} · РИТУАЛ {state.ritual_progress}%
            </div>
            <div
              className="font-poster"
              style={{
                fontSize: 22,
                color: isVictory ? '#24402F' : '#9E221C',
                marginTop: 4,
              }}
            >
              {title}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <button
              type="button"
              className={`soviet-btn ${sheet === 1 ? 'soviet-btn-baize' : 'soviet-btn-paper-dark'}`}
              onClick={() => {
                soundEngine.play('paper');
                setSheet(1);
              }}
            >
              Лист 1 · Приговор и роли
            </button>
            <button
              type="button"
              className={`soviet-btn ${sheet === 2 ? 'soviet-btn-baize' : 'soviet-btn-paper-dark'}`}
              onClick={() => {
                soundEngine.play('paper');
                setSheet(2);
              }}
            >
              Лист 2 · Судьбы жителей
            </button>
            <AudioMuteButton />
          </div>
        </div>

        {sheet === 1 ? (
          <div style={{ display: 'grid', gridTemplateColumns: '1.15fr 0.85fr', gap: 18, flex: 1, minHeight: 0 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, overflowY: 'auto' }}>
              <div className="font-body" style={{ fontSize: 16, lineHeight: 1.58 }}>
                {summary}
              </div>

              <div style={{ padding: 12, background: 'rgba(216,199,148,0.55)', border: '1.5px solid #8C744A' }}>
                <div className="font-header" style={{ fontSize: 15, color: '#7A201B', marginBottom: 4 }}>
                  {epTitle}
                </div>
                <div className="font-body" style={{ fontSize: 14, lineHeight: 1.48 }}>
                  {epBody}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginTop: 'auto' }}>
                <WaxSealSvg size={82} label={isVictory ? 'ЗАКРЫТО' : 'АРХИВ'} />
                <div className="font-mono" style={{ fontSize: 12.5, color: '#3A2F24', lineHeight: 1.55, fontWeight: 700 }}>
                  Обезврежено сектантов: {chars.filter((c) => c.layer2_faction === 'cult' && (!c.alive || c.exiled)).length} / 3
                  <br />
                  Невинных жертв: {state.unjustified_victims.length}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minHeight: 0 }}>
              <div style={{ border: '2px solid #8C744A', padding: 5, background: '#1C1611' }}>
                <img
                  src={photoPath}
                  alt={meta?.image_caption ?? 'Архивный снимок'}
                  style={{ width: '100%', height: 132, objectFit: 'cover', display: 'block' }}
                />
                <div className="font-mono" style={{ fontSize: 11.5, color: '#EAE0B8', textAlign: 'center', paddingTop: 4 }}>
                  {meta?.image_caption ?? 'АРХИВНЫЙ СНИМОК ДЕЛА № 14/86'}
                </div>
              </div>

              <div className="soviet-scroll" style={{ flex: 1, overflowY: 'auto', padding: '8px 10px', background: 'rgba(216,199,148,0.45)', border: '1px solid #C6B486' }}>
                <div className="font-header" style={{ fontSize: 13.5, marginBottom: 4 }}>
                  ВСКРЫТЫЕ РОЛИ ЖИТЕЛЕЙ «ЗАРИ-12»:
                </div>
                {chars.map((c) => {
                  const status = !c.alive ? 'погиб(ла)' : c.exiled ? 'изгнан(а)' : c.in_kpz ? 'КПЗ' : 'жив(а)';
                  const roleCol = c.layer2_faction === 'cult' ? '#9E221C' : c.layer2_faction === 'psycho' ? '#7A201B' : '#24402F';
                  return (
                    <div key={c.char_id} style={{ fontSize: 12.5, display: 'flex', justifyContent: 'space-between', padding: '2px 0', borderBottom: '1px dashed rgba(140,116,74,0.35)' }}>
                      <span>{c.name}</span>
                      <span className="font-mono" style={{ fontSize: 11.5, color: roleCol, fontWeight: 700 }}>
                        {c.layer2_role} ({status})
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', flex: 1, minHeight: 0 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="font-header" style={{ fontSize: 16, color: '#7A201B' }}>
                ПОСЛЕДУЮЩИЕ СУДЬБЫ ЖИТЕЛЕЙ СОВХОЗА (СТР. {epPage + 1} / {totalEpPages})
              </div>
              {epSlice.map((line, i) => (
                <div
                  key={i}
                  className="font-body"
                  style={{
                    padding: '8px 12px',
                    backgroundColor: 'rgba(216,199,148,0.5)',
                    borderLeft: '3px solid #8C744A',
                    fontSize: 15,
                    lineHeight: 1.5,
                  }}
                >
                  {line}
                </div>
              ))}
            </div>

            {totalEpPages > 1 && (
              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  type="button"
                  className="soviet-btn soviet-btn-paper-dark"
                  disabled={epPage === 0}
                  onClick={() => setEpPage((p) => Math.max(0, p - 1))}
                >
                  &lt;&lt; Назад
                </button>
                <button
                  type="button"
                  className="soviet-btn soviet-btn-paper-dark"
                  disabled={epPage + 1 >= totalEpPages}
                  onClick={() => setEpPage((p) => Math.min(totalEpPages - 1, p + 1))}
                >
                  Дальше &gt;&gt;
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Return to Menu */}
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button
          type="button"
          className="soviet-btn soviet-btn-baize"
          style={{ padding: '10px 22px', fontSize: 15 }}
          onClick={() => {
            soundEngine.play('paper');
            onReturnToMenu();
          }}
        >
          &gt;&gt; В главное меню
        </button>
      </div>
    </div>
  );
};
