import React, { useMemo, useState } from 'react';
import { soundEngine } from '../../game/audio';
import { GameEngine } from '../../game/controllers/GameEngine';
import { getLivingResidents } from '../../game/rules';
import type { Character, GameState } from '../../game/types';

interface PhoneOverlayProps {
  engine: GameEngine;
  state: GameState;
  onClose: () => void;
  onAfterAction: () => void;
}

export const PhoneOverlay: React.FC<PhoneOverlayProps> = ({
  engine,
  state,
  onClose,
  onAfterAction,
}) => {
  const budget = engine.remainingCallBudget();
  const residents = useMemo(
    () => getLivingResidents(state).filter((c) => !c.in_kpz),
    [state],
  );
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    state.call_queue.filter((id) => residents.some((r) => r.char_id === id)).slice(0, budget),
  );
  const [focusedId, setFocusedId] = useState<string>(residents[0]?.char_id ?? '');

  const incidentSet = useMemo(() => {
    const s = new Set<string>();
    for (const inc of state.daily_incidents) {
      if (!inc.resolved) s.add(inc.visitor_id);
    }
    return s;
  }, [state.daily_incidents]);

  const toggleInQueue = (cid: string) => {
    soundEngine.play('phone_dial');
    setFocusedId(cid);
    setSelectedIds((prev) => {
      if (prev.includes(cid)) return prev.filter((id) => id !== cid);
      if (prev.length >= budget) return prev;
      return [...prev, cid];
    });
  };

  const handleCallSelectedNow = (cid: string) => {
    if (budget <= 0 || !cid) return;
    soundEngine.play('bell');
    const ok = engine.callResidentToWindow(cid);
    if (ok) {
      onAfterAction();
      onClose();
    }
  };

  const handleApproveAndCallFirst = () => {
    if (budget <= 0 || selectedIds.length === 0) return;
    soundEngine.play('bell');
    engine.setDailyCallQueue(selectedIds);
    engine.callNextInQueue();
    onAfterAction();
    onClose();
  };

  const handleSaveQueueOnly = () => {
    soundEngine.play('paper');
    engine.setDailyCallQueue(selectedIds);
    onAfterAction();
    onClose();
  };

  const getBadges = (ch: Character): { label: string; color: string }[] => {
    const out: { label: string; color: string }[] = [];
    if (incidentSet.has(ch.char_id)) out.push({ label: 'ЗАЯВЛ.', color: '#9E221C' });
    if (ch.asked_topics.length > 0) out.push({ label: 'ОПР.', color: '#24402F' });
    if (ch.intimidated_by_cult) out.push({ label: 'ЗАПУГАН', color: '#B68934' });
    if (state.contradiction_targets.includes(ch.char_id)) {
      out.push({ label: 'НЕСТЫК.', color: '#8E1D18' });
    }
    if (ch.cleared_by_alibi) out.push({ label: 'ЧИСТ', color: '#2F553E' });
    return out;
  };

  const focusedChar = state.characters[focusedId] ?? null;

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 60,
        backgroundColor: 'rgba(13, 11, 9, 0.78)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
      onClick={onClose}
    >
      <div
        className="soviet-bakelite"
        style={{
          width: 980,
          height: 590,
          padding: 18,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          color: '#EAE0B8',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid #3A322A',
            paddingBottom: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div
              className="font-poster"
              style={{ fontSize: 20, letterSpacing: '0.06em', color: '#E8B254' }}
            >
              КОММУТАТОР «ПОСТ-1» · ПОВЕСТКИ НА СМЕНУ
            </div>
            <div className="soviet-vfd" style={{ padding: '4px 12px', fontSize: 13 }}>
              ОСТАЛОСЬ ВЫЗОВОВ: {budget} / 6
            </div>
          </div>
          <button type="button" className="soviet-btn soviet-btn-red" onClick={onClose}>
            ЗАКРЫТЬ [ESC]
          </button>
        </div>

        {/* Main 2-column body */}
        <div style={{ display: 'grid', gridTemplateColumns: '1.45fr 1fr', gap: 16, flex: 1, minHeight: 0 }}>
          {/* Left: Subscriber Jack Matrix */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              backgroundColor: '#191511',
              border: '1px solid #3A322A',
              padding: 12,
              minHeight: 0,
            }}
          >
            <div className="font-mono" style={{ fontSize: 12.5, color: '#D8C794' }}>
              АБОНЕНТЫ «ЗАРИ-12» (НАЖМИТЕ ДЛЯ ДОБАВЛЕНИЯ В ОЧЕРЕДЬ НА ОПРОС):
            </div>
            <div
              className="soviet-scroll"
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 8,
                overflowY: 'auto',
                paddingRight: 4,
              }}
            >
              {residents.map((ch) => {
                const idx = selectedIds.indexOf(ch.char_id);
                const inQueue = idx >= 0;
                const badges = getBadges(ch);
                return (
                  <button
                    key={ch.char_id}
                    type="button"
                    onClick={() => toggleInQueue(ch.char_id)}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'flex-start',
                      gap: 4,
                      padding: '8px 10px',
                      cursor: 'pointer',
                      textAlign: 'left',
                      backgroundColor: inQueue ? '#28362B' : '#26201A',
                      border: `1.5px solid ${inQueue ? '#8AD694' : focusedId === ch.char_id ? '#E8B254' : '#4E4133'}`,
                      color: '#EAE0B8',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                        <span
                          style={{
                            width: 11,
                            height: 11,
                            borderRadius: '50%',
                            backgroundColor: inQueue ? '#8AD694' : '#0E0B09',
                            border: '1.5px solid #B68934',
                            display: 'inline-block',
                          }}
                        />
                        <span className="font-header" style={{ fontSize: 15 }}>
                          {ch.name}
                        </span>
                      </div>
                      {inQueue && (
                        <span className="font-mono" style={{ fontSize: 12.5, color: '#8AD694', fontWeight: 700 }}>
                          №{idx + 1}
                        </span>
                      )}
                    </div>
                    <div className="font-mono" style={{ fontSize: 12, color: '#D8C794' }}>
                      {ch.profession} · {ch.house_label}
                    </div>
                    {badges.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 2 }}>
                        {badges.map((b) => (
                          <span
                            key={b.label}
                            className="font-mono"
                            style={{
                              fontSize: 11,
                              fontWeight: 700,
                              padding: '1px 6px',
                              backgroundColor: b.color,
                              color: '#EAE0B8',
                            }}
                          >
                            [{b.label}]
                          </span>
                        ))}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Rotary dial + Paper Slip Queue + Actions */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 }}>
            <div
              className="soviet-paper soviet-paper-ruled"
              style={{ flex: 1, padding: 12, display: 'flex', flexDirection: 'column', gap: 8, minHeight: 0 }}
            >
              <div
                className="font-header"
                style={{
                  fontSize: 15,
                  borderBottom: '1.5px solid #8C744A',
                  paddingBottom: 4,
                  display: 'flex',
                  justifyContent: 'space-between',
                }}
              >
                <span>СПИСОК ВЫЗОВА НА СМЕНУ</span>
                <span className="font-mono" style={{ fontSize: 12 }}>
                  {selectedIds.length}/{budget}
                </span>
              </div>

              {selectedIds.length === 0 ? (
                <div className="font-body" style={{ fontSize: 14, color: '#3A2F24', fontStyle: 'italic', marginTop: 8, lineHeight: 1.45 }}>
                  Отметьте жителей слева, чтобы составить повестку вызовов в окошко, или вызовите выбранного абонента напрямую.
                </div>
              ) : (
                <div className="soviet-scroll" style={{ display: 'flex', flexDirection: 'column', gap: 5, overflowY: 'auto', flex: 1 }}>
                  {selectedIds.map((id, i) => {
                    const c = state.characters[id];
                    if (!c) return null;
                    return (
                      <div
                        key={id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '5px 8px',
                          backgroundColor: 'rgba(216,199,148,0.55)',
                          border: '1px solid #C6B486',
                        }}
                      >
                        <span className="font-body" style={{ fontSize: 14 }}>
                          <strong>{i + 1}.</strong> {c.name} ({c.profession})
                        </span>
                        <button
                          type="button"
                          className="soviet-btn soviet-btn-paper-dark"
                          style={{ fontSize: 12, padding: '2px 7px' }}
                          onClick={() => toggleInQueue(id)}
                        >
                          Убрать
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {focusedChar && (
                <div
                  style={{
                    marginTop: 'auto',
                    paddingTop: 8,
                    borderTop: '1px dashed #8C744A',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}
                >
                  <div className="font-mono" style={{ fontSize: 12.5, color: '#3A2F24' }}>
                    Абонент: <strong>{focusedChar.name}</strong>
                  </div>
                  <button
                    type="button"
                    className="soviet-btn soviet-btn-baize"
                    disabled={budget <= 0}
                    style={{ fontSize: 13, padding: '6px 11px' }}
                    onClick={() => handleCallSelectedNow(focusedChar.char_id)}
                  >
                    Вызвать сейчас
                  </button>
                </div>
              )}
            </div>

            {/* Bottom Dial + Confirm */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <svg width="72" height="72" viewBox="0 0 80 80" aria-hidden="true" style={{ flexShrink: 0 }}>
                <circle cx="40" cy="40" r="36" fill="#181410" stroke="#6E5E48" strokeWidth="3" />
                <circle cx="40" cy="40" r="28" fill="none" stroke="#B68934" strokeWidth="1.5" strokeDasharray="2 3" />
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => {
                  const ang = ((n * 30 - 60) * Math.PI) / 180;
                  const cx = 40 + Math.cos(ang) * 23;
                  const cy = 40 + Math.sin(ang) * 23;
                  return <circle key={n} cx={cx} cy={cy} r="4.2" fill="#2D2722" stroke="#8C744A" strokeWidth="1" />;
                })}
                <circle cx="40" cy="40" r="10" fill="#B68934" />
              </svg>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
                <button
                  type="button"
                  className="soviet-btn soviet-btn-baize"
                  disabled={budget <= 0 || selectedIds.length === 0}
                  style={{ width: '100%', padding: '9px 12px', fontSize: 14 }}
                  onClick={handleApproveAndCallFirst}
                >
                  Утвердить очередь и вызвать 1-го &gt;&gt;
                </button>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="soviet-btn soviet-btn-paper-dark"
                    style={{ flex: 1, fontSize: 12 }}
                    onClick={handleSaveQueueOnly}
                  >
                    Сохранить список
                  </button>
                  <button
                    type="button"
                    className="soviet-btn soviet-btn-bakelite"
                    style={{ fontSize: 12 }}
                    onClick={() => setSelectedIds([])}
                  >
                    Сброс
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
