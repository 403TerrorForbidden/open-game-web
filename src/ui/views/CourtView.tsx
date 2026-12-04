import React, { useMemo, useState } from 'react';
import { soundEngine } from '../../game/audio';
import { GameEngine } from '../../game/controllers/GameEngine';
import { COURT_LAYOUT, resolveCharacterPortrait } from '../../game/data/configs';
import { assetUrl } from '../../game/utils/assetUrl';
import { checkCouncilStanding, getCouncilBalance, getTrustTierLabel } from '../../game/rules';
import type { Character, GameState } from '../../game/types';
import { AudioMuteButton, InkStampOverlay, TearOffCalendar } from '../components/Primitives';

interface CourtViewProps {
  engine: GameEngine;
  state: GameState;
  onRefresh: () => void;
}

export const CourtView: React.FC<CourtViewProps> = ({ engine, state, onRefresh }) => {
  const [selectedId, setSelectedId] = useState<string>('chairman');
  const [clueModalOpen, setClueModalOpen] = useState(false);
  const [stampState, setStampState] = useState<{ key: number; text: string | null; positive: boolean }>({
    key: 0,
    text: null,
    positive: false,
  });

  const standing = useMemo(() => checkCouncilStanding(state), [state]);
  const balance = useMemo(() => getCouncilBalance(state), [state]);

  const unpresentedCultClues = useMemo(
    () =>
      Object.values(state.clues).filter(
        (c) =>
          c.discovered_by_player &&
          c.category === 'explicit_cult' &&
          !state.presented_council_clues.includes(c.clue_id),
      ),
    [state.clues, state.presented_council_clues],
  );

  const selectedChar: Character | undefined = state.characters[selectedId];

  const triggerStamp = (text: string, positive: boolean) => {
    soundEngine.play('stamp');
    setStampState((prev) => ({ key: prev.key + 1, text, positive }));
  };

  const handleExile = () => {
    if (!selectedChar || !standing.can_exile) return;
    const ok = engine.councilExileResident(selectedChar.char_id);
    if (ok) {
      triggerStamp('ИЗГНАН СОВЕТОМ', selectedChar.layer2_faction === 'cult');
      onRefresh();
    }
  };

  const handlePresentClue = (clueId: string) => {
    const ok = engine.presentCultClueToCouncil(clueId);
    setClueModalOpen(false);
    triggerStamp(ok ? 'УЛИКА ПРИНЯТА' : 'ФАЛЬШИВКА!', ok);
    onRefresh();
  };

  const onClickPresentBtn = () => {
    if (unpresentedCultClues.length === 0) return;
    if (unpresentedCultClues.length === 1) {
      handlePresentClue(unpresentedCultClues[0].clue_id);
    } else {
      soundEngine.play('paper');
      setClueModalOpen(true);
    }
  };

  const angerMood =
    state.village_anger >= 70
      ? 'на грани бунта'
      : state.village_anger >= 40
        ? 'взволнована'
        : 'спокойна';

  const domText =
    balance.dominant === 'moonshiners'
      ? `Самогонщики${balance.dominant_hostile ? ' (ВРАЖДЕБНЫ)' : ''}`
      : balance.dominant === 'intelligentsia'
        ? `Интеллигенция${balance.dominant_hostile ? ' (ВРАЖДЕБНЫ)' : ''}`
        : 'Равновесие';

  const bannerText =
    state.council_feedback ||
    (state.last_night_findings.length > 0
      ? state.last_night_findings[0]
      : state.last_note_reply && state.day - (state.last_note_reply_day ?? -99) <= 1
        ? state.last_note_reply
        : '');

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', backgroundColor: '#161310' }}>
      <img
        src={assetUrl('assets/desk_ready/court_bg.png')}
        alt="Зал Совета деревни Заря-12"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'fill' }}
      />

      {/* Resident Sprites inside Court Layout */}
      {Object.entries(COURT_LAYOUT).map(([cid, slot]) => {
        const ch = state.characters[cid];
        if (!ch || !ch.alive || ch.exiled || ch.in_kpz) return null;
        const isSel = selectedId === cid;
        const isProven = state.proven_cult_ids.includes(cid);
        const emo = isProven ? 'afraid' : ch.player_relation <= -35 ? 'angry' : slot.emotion;
        const src = resolveCharacterPortrait(cid, emo);
        const spriteW = Math.round(562 * slot.scale);
        const spriteH = Math.round(762 * slot.scale);
        const bottomClip = Math.round(slot.crop_bottom * 100);
        return (
          <button
            key={cid}
            type="button"
            title={`${ch.name} (${ch.profession})`}
            onClick={() => {
              soundEngine.play('paper');
              setSelectedId(cid);
            }}
            style={{
              position: 'absolute',
              left: slot.x,
              top: 720 - slot.y,
              transform: `translate(-50%, -50%) scale(${isSel ? 1.08 : 1})`,
              zIndex: isSel ? 15 : slot.z_index,
              background: 'transparent',
              border: 'none',
              padding: 0,
              cursor: 'pointer',
              transition: 'transform 0.14s ease',
            }}
          >
            <img
              src={src}
              alt={ch.name}
              style={{
                width: spriteW,
                height: spriteH,
                objectFit: 'contain',
                display: 'block',
                transform: slot.flip_x ? 'scaleX(-1)' : undefined,
                clipPath: `inset(0 0 ${bottomClip}% 0)`,
                WebkitMaskImage: 'linear-gradient(to bottom, #000 72%, rgba(0,0,0,0.8) 84%, transparent 98%)',
                maskImage: 'linear-gradient(to bottom, #000 72%, rgba(0,0,0,0.8) 84%, transparent 98%)',
                filter: `brightness(${isSel ? 1.15 : slot.brightness}) ${isSel ? 'drop-shadow(0 0 8px #E8B254)' : isProven ? 'drop-shadow(0 0 6px #9E221C)' : ''}`,
              }}
            />
            {isSel && (
              <span
                className="font-mono"
                style={{
                  position: 'absolute',
                  left: '50%',
                  bottom: 2,
                  transform: 'translateX(-50%)',
                  backgroundColor: '#161310',
                  border: '1px solid #E8B254',
                  color: '#E8B254',
                  fontSize: 11.5,
                  fontWeight: 700,
                  padding: '2px 7px',
                  whiteSpace: 'nowrap',
                  pointerEvents: 'none',
                }}
              >
                {ch.name.split(' ')[0]}
              </span>
            )}
          </button>
        );
      })}

      {/* Top Ledger Header */}
      <div
        className="soviet-ledger"
        style={{
          position: 'absolute',
          top: 10,
          left: 16,
          right: 16,
          padding: '8px 14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          zIndex: 25,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <span className="font-poster" style={{ fontSize: 17, color: '#E8B254' }}>
            УТРЕННИЙ СОВЕТ «ЗАРИ-12»
          </span>
          <span className="font-mono" style={{ fontSize: 13 }}>
            ЗА ВАС: <strong style={{ color: '#8AD694' }}>{standing.support}/{standing.total}</strong> (нужно {standing.needed}) ·
            ПРОТИВ: <strong style={{ color: standing.against >= standing.needed ? '#ff6b6b' : '#EAE0B8' }}>{standing.against}</strong> ·
            ДЕРЕВНЯ: {angerMood} ({state.village_anger}%) ·
            ПЕРЕВЕС: <strong style={{ color: balance.dominant_hostile ? '#ff6b6b' : '#E8B254' }}>{domText}</strong>
          </span>
        </div>
        <AudioMuteButton />
      </div>

      {/* TearOff Calendar */}
      <div style={{ position: 'absolute', top: 58, left: 18, zIndex: 24 }}>
        <TearOffCalendar day={state.day} />
      </div>

      {/* Feedback Banner */}
      {bannerText && (
        <div
          className="soviet-paper"
          style={{
            position: 'absolute',
            top: 60,
            left: 118,
            right: 180,
            padding: '7px 14px',
            zIndex: 24,
            border: `1.5px solid ${state.council_feedback ? '#9E221C' : '#24402F'}`,
            fontSize: 13,
            fontWeight: 700,
          }}
        >
          {bannerText}
        </div>
      )}

      {/* Bottom Baize Console */}
      <div
        className="soviet-baize"
        style={{
          position: 'absolute',
          left: 16,
          right: 16,
          bottom: 12,
          height: 162,
          padding: '12px 18px',
          zIndex: 26,
          display: 'grid',
          gridTemplateColumns: '1.25fr 1fr',
          gap: 18,
        }}
      >
        {/* Left: Selected resident dossier & status */}
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          {selectedChar ? (
            <>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="font-poster" style={{ fontSize: 19, color: '#E8B254' }}>
                    {selectedChar.name}
                  </span>
                  <span className="font-mono" style={{ fontSize: 13, color: '#D8C794' }}>
                    {selectedChar.profession} · {selectedChar.house_label}
                  </span>
                </div>
                <div className="font-body" style={{ fontSize: 14, marginTop: 4, color: '#EAE0B8' }}>
                  Отношение к следствию: <strong>{getTrustTierLabel(selectedChar.player_relation)}</strong> ({selectedChar.player_relation})
                  {state.proven_cult_ids.includes(selectedChar.char_id) && (
                    <span style={{ color: '#ff8a80', fontWeight: 700, marginLeft: 8 }}>
                      [РАЗОБЛАЧЁН ПЕРЕД СОВЕТОМ]
                    </span>
                  )}
                </div>
                <div className="font-body" style={{ fontSize: 13.5, marginTop: 4, color: '#EAE0B8', lineHeight: 1.4 }}>
                  {selectedChar.bio}
                </div>
              </div>
              <div className="font-mono" style={{ fontSize: 12.5, color: '#8AD694' }}>
                Нажмите на фигуру жителя в зале, чтобы выбрать кандидатуру для голосования.
              </div>
            </>
          ) : (
            <div>Выберите жителя в зале Совета.</div>
          )}
        </div>

        {/* Right: Actions */}
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 8 }}>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              disabled={!standing.can_exile || !selectedChar || !selectedChar.alive || selectedChar.exiled || selectedChar.in_kpz}
              className="soviet-btn soviet-btn-red"
              style={{ flex: 1, padding: '9px 10px', fontSize: 14 }}
              onClick={handleExile}
            >
              {state.council_exile_used
                ? 'Изгнание уже использовано'
                : standing.can_exile
                  ? `Изгнать (${selectedChar?.name.split(' ')[0] ?? '...'})`
                  : `Изгнать (нужно ${standing.needed} гол.)`}
            </button>

            <button
              type="button"
              disabled={unpresentedCultClues.length === 0}
              className="soviet-btn soviet-btn-paper"
              style={{ flex: 1, padding: '9px 10px', fontSize: 14 }}
              onClick={onClickPresentBtn}
            >
              Предъявить улику ({unpresentedCultClues.length})
            </button>
          </div>

          {standing.game_over_shame && (
            <div className="font-mono" style={{ fontSize: 12, color: '#ff8a80', fontWeight: 700 }}>
              ВНИМАНИЕ: Совет набрал 2/3 голосов против вас! Предъявите улику сектанта, чтобы переломить сход.
            </div>
          )}

          <button
            type="button"
            className="soviet-btn soviet-btn-paper-dark"
            style={{ width: '100%', padding: '11px 16px', fontSize: 15 }}
            onClick={() => {
              soundEngine.play('bell');
              engine.proceedToDayDuty();
              onRefresh();
            }}
          >
            Открыть дежурное окошко (День) &gt;&gt;
          </button>
        </div>
      </div>

      {/* Clue picker modal when > 1 direct cult clue */}
      {clueModalOpen && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundColor: 'rgba(13, 11, 9, 0.8)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 50,
          }}
          onClick={() => setClueModalOpen(false)}
        >
          <div
            className="soviet-paper"
            style={{ width: 580, padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="font-poster" style={{ fontSize: 16, color: '#7A201B' }}>
              ВЫБЕРИТЕ ПРЯМУЮ УЛИКУ ДЛЯ ОГЛАШЕНИЯ НА СОВЕТЕ
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 320, overflowY: 'auto' }}>
              {unpresentedCultClues.map((c) => (
                <button
                  key={c.clue_id}
                  type="button"
                  className="soviet-action-item"
                  style={{ padding: 10, flexDirection: 'column', alignItems: 'flex-start' }}
                  onClick={() => handlePresentClue(c.clue_id)}
                >
                  <strong style={{ fontSize: 15 }}>{c.title}</strong>
                  <span style={{ fontSize: 13.5, color: '#3A2F24' }}>{c.description}</span>
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" className="soviet-btn soviet-btn-paper-dark" onClick={() => setClueModalOpen(false)}>
                Отмена
              </button>
            </div>
          </div>
        </div>
      )}

      <InkStampOverlay text={stampState.text} positive={stampState.positive} triggerKey={stampState.key} />
    </div>
  );
};
