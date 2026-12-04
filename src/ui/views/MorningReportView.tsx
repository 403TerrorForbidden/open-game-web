import React, { useMemo, useState } from 'react';
import { soundEngine } from '../../game/audio';
import { GameEngine } from '../../game/controllers/GameEngine';
import { GAME_CONFIG } from '../../game/data/configs';
import { STAGE_ATMOSPHERE_TEXT } from '../../game/data/roster';
import { getCrisisChoices, resolveCrisis } from '../../game/night/crises';
import { saveGame } from '../../game/storage';
import type { GameState } from '../../game/types';
import { AudioMuteButton, TearOffCalendar, TypewriterText } from '../components/Primitives';

interface MorningReportViewProps {
  engine: GameEngine;
  state: GameState;
  onRefresh: () => void;
}

export const MorningReportView: React.FC<MorningReportViewProps> = ({
  engine,
  state,
  onRefresh,
}) => {
  const [page, setPage] = useState(0);
  const [skipSig, setSkipSig] = useState(0);
  const [crisisMsg, setCrisisMsg] = useState('');

  const stage =
    state.ritual_progress <= GAME_CONFIG.ritual_stages.stage_1_max
      ? 1
      : state.ritual_progress <= GAME_CONFIG.ritual_stages.stage_2_max
        ? 2
        : state.ritual_progress <= GAME_CONFIG.ritual_stages.stage_3_max
          ? 3
          : 4;

  const linesPerPage = 7;
  const logLines = state.night_log.length > 0 ? state.night_log : ['Ночь в посёлке прошла без донесений.'];
  const totalPages = Math.max(1, Math.ceil(logLines.length / linesPerPage));
  const currentSlice = logLines.slice(page * linesPerPage, page * linesPerPage + linesPerPage).join('\n• ');
  const reportText = `• ${currentSlice}`;

  const crisisChoices = useMemo(
    () => (state.pending_crisis_id ? getCrisisChoices(state.pending_crisis_id) : []),
    [state.pending_crisis_id],
  );

  const handleResolveCrisis = (choiceKey: string) => {
    soundEngine.play('stamp');
    const res = resolveCrisis(state, state.pending_crisis_id, choiceKey);
    if (res) {
      setCrisisMsg(res);
      saveGame(state, 1);
      onRefresh();
    }
  };

  return (
    <div
      className="soviet-lamp-bg"
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        padding: '20px 36px 24px',
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
      }}
    >
      {/* Top Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <TearOffCalendar day={state.day} />
          <div>
            <div className="font-poster" style={{ fontSize: 26, color: '#EAE0B8', letterSpacing: '0.04em' }}>
              УТРЕННЯЯ СВОДКА ДЕЖУРНОЙ ЧАСТИ
            </div>
            <div className="font-mono" style={{ fontSize: 13, color: '#E8B254', marginTop: 4 }}>
              ДЕНЬ {state.day} ИЗ {state.max_days} · АКТ {state.act} · НЕДОВОЛЬСТВО СЕЛА: {state.village_anger}% · РИТУАЛ: {state.ritual_progress}%
            </div>
            <div
              className="font-body"
              style={{
                marginTop: 6,
                padding: '5px 10px',
                backgroundColor: stage >= 3 ? 'rgba(142, 29, 24, 0.45)' : 'rgba(36, 64, 47, 0.4)',
                borderLeft: `3px solid ${stage >= 3 ? '#E8B254' : '#8AD694'}`,
                color: '#EAE0B8',
                fontSize: 14,
              }}
            >
              {STAGE_ATMOSPHERE_TEXT[stage]}
            </div>
          </div>
        </div>
        <AudioMuteButton />
      </div>

      {/* Main grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.35fr 0.9fr', gap: 18, flex: 1, minHeight: 0 }}>
        {/* Left: Paginated Night Report */}
        <div
          className="soviet-paper soviet-paper-ruled soviet-paper-margin"
          style={{
            padding: '18px 22px 16px 48px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            cursor: 'pointer',
          }}
          onClick={() => setSkipSig((s) => s + 1)}
        >
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1.5px solid #8C744A', paddingBottom: 6, marginBottom: 10 }}>
              <span className="font-header" style={{ fontSize: 17, color: '#7A201B' }}>
                ЖУРНАЛ ПРОИСШЕСТВИЙ ЗА НОЧЬ
              </span>
              <span className="font-mono" style={{ fontSize: 12.5, color: '#3A2F24', fontWeight: 700 }}>
                Лист {page + 1} / {totalPages}
              </span>
            </div>
            <div className="font-body" style={{ fontSize: 15, lineHeight: 1.58 }}>
              <TypewriterText text={reportText} speedCharsPerSec={95} skipSignal={skipSig} />
            </div>
          </div>

          {totalPages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 10 }} onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="soviet-btn soviet-btn-paper-dark"
                disabled={page === 0}
                onClick={() => {
                  soundEngine.play('paper');
                  setPage((p) => Math.max(0, p - 1));
                }}
              >
                &lt;&lt; Предыдущий лист
              </button>
              <button
                type="button"
                className="soviet-btn soviet-btn-paper-dark"
                disabled={page + 1 >= totalPages}
                onClick={() => {
                  soundEngine.play('paper');
                  setPage((p) => Math.min(totalPages - 1, p + 1));
                }}
              >
                Следующий лист &gt;&gt;
              </button>
            </div>
          )}
        </div>

        {/* Right: Findings + Crisis / Anonymous Note + Next */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minHeight: 0 }}>
          {/* Night Findings */}
          <div className="soviet-paper" style={{ padding: 14, flex: 1, overflowY: 'auto', minHeight: 0 }}>
            <div className="font-header" style={{ fontSize: 16, color: '#24402F', borderBottom: '1px solid #8C744A', paddingBottom: 4, marginBottom: 8 }}>
              НАХОДКИ И ЗАЦЕПКИ ОПЕРАТИВНИКОВ
            </div>
            {state.last_night_findings.length === 0 ? (
              <div style={{ fontSize: 14, color: '#3A2F24', fontStyle: 'italic' }}>
                Новых донесений от оперативной группы нет.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {state.last_night_findings.map((f, i) => (
                  <div key={i} style={{ fontSize: 14, lineHeight: 1.45, padding: '5px 9px', background: 'rgba(216,199,148,0.45)', borderLeft: '3px solid #24402F' }}>
                    {f}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Last Note Reply Banner */}
          {state.last_note_reply && state.day - (state.last_note_reply_day ?? -99) <= 1 && (
            <div
              className="soviet-paper"
              style={{
                padding: '10px 12px',
                border: '1.5px solid #24402F',
                backgroundColor: '#E8E2C6',
                fontSize: 13.5,
                lineHeight: 1.4,
              }}
            >
              <div className="font-header" style={{ fontSize: 13, color: '#24402F', marginBottom: 2 }}>
                ОТВЕТ ПО АНОНИМНОЙ ЗАПИСКЕ
              </div>
              {state.last_note_reply}
            </div>
          )}

          {/* Pending Crisis OR Info Crisis OR Active Note */}
          {state.pending_crisis_id && crisisChoices.length > 0 ? (
            <div
              className="soviet-paper"
              style={{
                padding: 12,
                border: '2px solid #9E221C',
                backgroundColor: '#F2DEC6',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div className="font-poster" style={{ fontSize: 15, color: '#9E221C' }}>
                ТРЕВОЖНОЕ ДОНЕСЕНИЕ · ПРИНЯТЬ РЕШЕНИЕ
              </div>
              <div className="font-body" style={{ fontSize: 14, lineHeight: 1.42 }}>
                {state.pending_crisis_text}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {crisisChoices.map((ch) => (
                  <button
                    key={ch.key}
                    type="button"
                    className="soviet-btn soviet-btn-red"
                    style={{ width: '100%', justifyContent: 'flex-start', textAlign: 'left', fontSize: 13, padding: '7px 10px' }}
                    onClick={() => handleResolveCrisis(ch.key)}
                  >
                    {ch.label}
                  </button>
                ))}
              </div>
            </div>
          ) : state.pending_crisis_text ? (
            <div
              className="soviet-paper"
              style={{
                padding: 12,
                border: '2px solid #B68934',
                backgroundColor: '#EFE3C2',
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              <div className="font-poster" style={{ fontSize: 14, color: '#7A201B' }}>
                [СОБЫТИЕ АКТА {state.act}]
              </div>
              <div className="font-body" style={{ fontSize: 14, lineHeight: 1.42 }}>
                {state.pending_crisis_text}
              </div>
            </div>
          ) : crisisMsg ? (
            <div className="soviet-paper" style={{ padding: 12, border: '1.5px solid #24402F', fontSize: 14 }}>
              <strong>Решение исполнено:</strong> {crisisMsg}
            </div>
          ) : state.active_note ? (
            <div
              className="soviet-paper"
              style={{
                padding: 12,
                border: `1.5px solid ${state.active_note.completed ? '#24402F' : '#B68934'}`,
              }}
            >
              <div className="font-header" style={{ fontSize: 13, color: state.active_note.completed ? '#24402F' : '#7A201B' }}>
                {state.active_note.completed ? 'АНОНИМНАЯ ЗАПИСКА · ИСПОЛНЕНО' : 'АНОНИМНАЯ ЗАПИСКА ПОД ДВЕРЬЮ'}
              </div>
              {state.active_note.completed ? (
                <div className="font-body" style={{ fontSize: 14, marginTop: 4, lineHeight: 1.4, color: '#24402F', fontWeight: 700 }}>
                  Вчерашняя записка исполнена (✓) — анонимы своё слово сдержали.
                </div>
              ) : (
                <div className="font-hand" style={{ fontSize: 19, marginTop: 4, lineHeight: 1.3 }}>
                  {state.active_note.text}
                </div>
              )}
            </div>
          ) : null}

          <button
            type="button"
            className="soviet-btn soviet-btn-baize"
            style={{ width: '100%', padding: '12px 16px', fontSize: 16 }}
            onClick={() => {
              soundEngine.play('bell');
              engine.finishMorningReport();
              onRefresh();
            }}
          >
            Перейти в зал Совета Деревни &gt;&gt;
          </button>
        </div>
      </div>
    </div>
  );
};
