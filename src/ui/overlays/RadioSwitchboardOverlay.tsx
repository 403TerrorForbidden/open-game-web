import React, { useMemo, useState } from 'react';
import { soundEngine } from '../../game/audio';
import { GameEngine } from '../../game/controllers/GameEngine';
import { getLivingResidents } from '../../game/rules';
import type { GameState } from '../../game/types';

interface RadioSwitchboardOverlayProps {
  engine: GameEngine;
  state: GameState;
  onClose: () => void;
  onAfterAction: () => void;
}

export const RadioSwitchboardOverlay: React.FC<RadioSwitchboardOverlayProps> = ({
  engine,
  state,
  onClose,
  onAfterAction,
}) => {
  const [agentId, setAgentId] = useState<'veteran' | 'rookie'>('veteran');
  const [half, setHalf] = useState<1 | 2>(1);
  const [action, setAction] = useState<'search' | 'tail'>('tail');
  const [lethal, setLethal] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const residents = useMemo(
    () => getLivingResidents(state).filter((c) => !c.in_kpz),
    [state],
  );

  const vet = state.detectives.veteran;
  const rookie = state.detectives.rookie;

  const formatOrderLine = (agentKey: string, label: string) => {
    const ag = state.detectives[agentKey];
    if (!ag || !ag.alive) return `${label}: ВЫБЫЛ ИЗ СТРОЯ`;
    const entries = Object.entries(ag.orders);
    if (entries.length === 0) return `${label}: приказ не отдан`;
    const [h, ord] = entries[0];
    const targetName = state.characters[ord.target_id]?.name ?? ord.target_id;
    const actTxt = ord.action === 'search' ? 'Обыск' : 'Слежка';
    return `${label}: ${h}-я пол. ночи · ${actTxt} -> ${targetName}${ord.lethal ? ' [ОГОНЬ]' : ''}`;
  };

  const handleAssign = (charId: string) => {
    soundEngine.play('radio_static');
    const ok = engine.setDetectiveOrder(agentId, half, action, charId, lethal);
    if (ok) {
      const targetName = state.characters[charId]?.name ?? charId;
      const agName = state.detectives[agentId]?.name ?? agentId;
      setStatusMsg(
        `Передано по рации: ${agName} · ${half}-я пол. ночи · ${action === 'search' ? 'Обыск' : 'Слежка'} (${targetName})`,
      );
      onAfterAction();
    } else {
      setStatusMsg('Оперативник недоступен для выполнения задания.');
    }
  };

  const getCharOrderBadge = (cid: string): string | null => {
    for (const [agKey, tag] of [
      ['veteran', 'ВЕТ'],
      ['rookie', 'СТЖ'],
    ] as const) {
      const ag = state.detectives[agKey];
      if (!ag) continue;
      for (const [h, ord] of Object.entries(ag.orders)) {
        if (ord.target_id === cid) {
          return `${tag}: ${ord.action === 'search' ? 'ОБ' : 'СЛ'}-${h}`;
        }
      }
    }
    return null;
  };

  const s1 = state.sector_sightings?.[1] ?? 0;
  const s2 = state.sector_sightings?.[2] ?? 0;
  const s3 = state.sector_sightings?.[3] ?? 0;

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 60,
        backgroundColor: 'rgba(13, 11, 9, 0.82)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
      onClick={onClose}
    >
      <div
        className="soviet-bakelite"
        style={{
          width: 1020,
          height: 600,
          padding: 18,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          color: '#EAE0B8',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #3A322A', paddingBottom: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <span className="font-poster" style={{ fontSize: 20, color: '#E8B254' }}>
              РАДИОСТАНЦИЯ «ЛЁН-В» · НОЧНЫЕ НАРЯДЫ
            </span>
            <span className="soviet-vfd" style={{ padding: '4px 12px', fontSize: 13 }}>
              154.2 МГЦ · КАНАЛ СВЯЗИ
            </span>
          </div>
          <button type="button" className="soviet-btn soviet-btn-red" onClick={onClose}>
            ЗАКРЫТЬ [ESC]
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.25fr', gap: 16, flex: 1, minHeight: 0 }}>
          {/* Left: Switchboard toggles & active orders */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="soviet-vfd" style={{ padding: 10, fontSize: 13.5, lineHeight: 1.55 }}>
              <div>{formatOrderLine('veteran', vet?.name ?? 'Ветеран Илья')}</div>
              <div>{formatOrderLine('rookie', rookie?.name ?? 'Стажёр Петя')}</div>
              <div style={{ marginTop: 4, color: '#E8B254' }}>
                СВОДКА ПО ЛУЧАМ: Зап.{s1} · Сев.{s2} · Вост.{s3}
              </div>
            </div>

            {/* 4 Toggles */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, background: '#191511', border: '1px solid #3A322A', padding: 12 }}>
              <div>
                <div className="font-mono" style={{ fontSize: 12, color: '#D8C794', marginBottom: 4 }}>
                  1. ВЫБОР ОПЕРАТИВНИКА
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    disabled={!vet?.alive}
                    className={`soviet-btn ${agentId === 'veteran' ? 'soviet-btn-baize' : 'soviet-btn-bakelite'}`}
                    style={{ flex: 1, fontSize: 12.5 }}
                    onClick={() => setAgentId('veteran')}
                  >
                    {vet?.name ?? 'Опер Илья (Ветеран)'}
                  </button>
                  <button
                    type="button"
                    disabled={!rookie?.alive}
                    className={`soviet-btn ${agentId === 'rookie' ? 'soviet-btn-baize' : 'soviet-btn-bakelite'}`}
                    style={{ flex: 1, fontSize: 12.5 }}
                    onClick={() => setAgentId('rookie')}
                  >
                    {rookie?.name ?? 'Стажёр Костя (Новичок)'}
                  </button>
                </div>
              </div>

              <div>
                <div className="font-mono" style={{ fontSize: 12, color: '#D8C794', marginBottom: 4 }}>
                  2. ПОЛОВИНА НОЧИ
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className={`soviet-btn ${half === 1 ? 'soviet-btn-baize' : 'soviet-btn-bakelite'}`}
                    style={{ flex: 1, fontSize: 13 }}
                    onClick={() => setHalf(1)}
                  >
                    I половина (до 02:00)
                  </button>
                  <button
                    type="button"
                    className={`soviet-btn ${half === 2 ? 'soviet-btn-baize' : 'soviet-btn-bakelite'}`}
                    style={{ flex: 1, fontSize: 13 }}
                    onClick={() => setHalf(2)}
                  >
                    II половина (до рассвета)
                  </button>
                </div>
              </div>

              <div>
                <div className="font-mono" style={{ fontSize: 12, color: '#D8C794', marginBottom: 4 }}>
                  3. ХАРАКТЕР ОПЕРАЦИИ
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className={`soviet-btn ${action === 'tail' ? 'soviet-btn-baize' : 'soviet-btn-bakelite'}`}
                    style={{ flex: 1, fontSize: 13 }}
                    onClick={() => setAction('tail')}
                  >
                    Слежка (маршрут и алиби)
                  </button>
                  <button
                    type="button"
                    className={`soviet-btn ${action === 'search' ? 'soviet-btn-baize' : 'soviet-btn-bakelite'}`}
                    style={{ flex: 1, fontSize: 13 }}
                    onClick={() => setAction('search')}
                  >
                    Обыск избы (нужен ключ)
                  </button>
                </div>
              </div>

              <div>
                <div className="font-mono" style={{ fontSize: 12, color: '#D8C794', marginBottom: 4 }}>
                  4. ПРИМЕНЕНИЕ ОРУЖИЯ ПРИ УГРОЗЕ
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className={`soviet-btn ${!lethal ? 'soviet-btn-baize' : 'soviet-btn-bakelite'}`}
                    style={{ flex: 1, fontSize: 13 }}
                    onClick={() => setLethal(false)}
                  >
                    Тихо (без стрельбы)
                  </button>
                  <button
                    type="button"
                    className={`soviet-btn ${lethal ? 'soviet-btn-red' : 'soviet-btn-bakelite'}`}
                    style={{ flex: 1, fontSize: 13 }}
                    onClick={() => setLethal(true)}
                  >
                    ОГОНЬ НА ПОРАЖЕНИЕ
                  </button>
                </div>
              </div>
            </div>

            {statusMsg && (
              <div className="font-mono" style={{ fontSize: 12.5, color: '#8AD694', padding: '4px 6px' }}>
                {statusMsg}
              </div>
            )}
          </div>

          {/* Right: Paper list of residents to assign */}
          <div className="soviet-paper soviet-paper-ruled" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8, minHeight: 0 }}>
            <div className="font-header" style={{ fontSize: 15, borderBottom: '1.5px solid #8C744A', paddingBottom: 4 }}>
              НАЗНАЧИТЬ ОБЪЕКТ НАБЛЮДЕНИЯ / ОБЫСКА:
            </div>
            <div className="soviet-scroll" style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 5, paddingRight: 4 }}>
              {residents.map((ch) => {
                const badge = getCharOrderBadge(ch.char_id);
                return (
                  <button
                    key={ch.char_id}
                    type="button"
                    className={`soviet-action-item ${badge ? 'selected' : ''}`}
                    onClick={() => handleAssign(ch.char_id)}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      <span className="font-header" style={{ fontSize: 15 }}>
                        {ch.name}{' '}
                        {ch.has_key && (
                          <span className="font-mono" style={{ fontSize: 11.5, color: '#24402F', fontWeight: 700 }}>
                            [КЛЮЧ]
                          </span>
                        )}
                      </span>
                      <span className="font-mono" style={{ fontSize: 12, color: '#3A2F24' }}>
                        {ch.profession} · {ch.house_label} (луч {ch.house_ray})
                      </span>
                    </div>
                    {badge && (
                      <span className="font-mono" style={{ fontSize: 12, color: '#9E221C', fontWeight: 700 }}>
                        [{badge}]
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
