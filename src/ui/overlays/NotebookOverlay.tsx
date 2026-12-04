import React, { useEffect, useMemo, useState } from 'react';
import { soundEngine } from '../../game/audio';
import { GameEngine } from '../../game/controllers/GameEngine';
import { FACTION_MOTIVES } from '../../game/data/reactions';
import { GROMOV_CHAPTERS } from '../../game/data/stories';
import {
  findContradictionPairsForChar,
  getCouncilBalance,
  getNerveTierLabel,
  getTrustTierLabel,
  isRaidReady,
} from '../../game/rules';
import { saveGame } from '../../game/storage';
import type { Character, GameState, PlayerTag } from '../../game/types';

export type NotebookTab = 'dossier' | 'leads' | 'board' | 'gromov' | 'facts';

interface NotebookOverlayProps {
  engine: GameEngine;
  state: GameState;
  initialTab?: NotebookTab;
  onClose: () => void;
  onAfterAction: () => void;
}

const TAB_LABELS: { id: NotebookTab; label: string }[] = [
  { id: 'dossier', label: '1. ДОСЬЕ ЖИТЕЛЕЙ' },
  { id: 'leads', label: '2. ЗАЦЕПКИ И УЛИКИ' },
  { id: 'board', label: '3. РАСКЛАД СОВЕТА' },
  { id: 'gromov', label: '4. ЖУРНАЛ ГРОМОВА' },
  { id: 'facts', label: '5. ЖУРНАЛ ФАКТОВ' },
];

export const NotebookOverlay: React.FC<NotebookOverlayProps> = ({
  engine,
  state,
  initialTab = 'dossier',
  onClose,
  onAfterAction,
}) => {
  const [tab, setTab] = useState<NotebookTab>(initialTab);
  const chars = useMemo(() => Object.values(state.characters), [state.characters]);
  const [selectedCharId, setSelectedCharId] = useState<string>(chars[0]?.char_id ?? 'chairman');
  const [dossierSubTab, setDossierSubTab] = useState<'notes' | 'facts'>('notes');
  const [dossierFactsPage, setDossierFactsPage] = useState(0);
  const [selectedChapter, setSelectedChapter] = useState<number>(() => Math.max(1, state.gromov_chapter));
  const [factFilterChar, setFactFilterChar] = useState<string>('ALL');
  const [selectedFacts, setSelectedFacts] = useState<string[]>([]);
  const [factVerdict, setFactVerdict] = useState<string>('');
  const [hoveredFactId, setHoveredFactId] = useState<string>('');
  const [leadsPage, setLeadsPage] = useState(0);
  const [cluesPage, setCluesPage] = useState(0);

  useEffect(() => {
    if (tab === 'gromov' && state.unseen_gromov) {
      state.unseen_gromov = false;
      saveGame(state, 1);
      onAfterAction();
    }
  }, [tab, state, onAfterAction]);

  const selectedChar: Character | undefined = state.characters[selectedCharId] ?? chars[0];

  const getStatusTag = (ch: Character) => {
    if (!ch.alive) return { text: '[МЁРТВ]', color: '#5A1B17' };
    if (ch.exiled) return { text: '[ИЗГНАН]', color: '#6E5E48' };
    if (ch.in_kpz) return { text: '[КПЗ]', color: '#7A201B' };
    if (state.proven_cult_ids.includes(ch.char_id)) return { text: '[УЛИЧЁН]', color: '#9E221C' };
    if (ch.player_tag === 'cult') return { text: '[СЕКТ.]', color: '#9E221C' };
    if (ch.player_tag === 'suspect') return { text: '[ПОДОЗР.]', color: '#B68934' };
    if (ch.player_tag === 'cleared' || ch.cleared_by_alibi) return { text: '[ЧИСТ]', color: '#24402F' };
    if (state.contradiction_targets.includes(ch.char_id)) return { text: '[!]', color: '#8E1D18' };
    return null;
  };

  const handleTag = (tag: PlayerTag) => {
    if (!selectedChar) return;
    soundEngine.play('stamp');
    engine.setPlayerTag(selectedChar.char_id, tag);
    onAfterAction();
  };

  const charContradictions = useMemo(() => {
    if (!selectedChar) return [];
    return findContradictionPairsForChar(state.facts, selectedChar.char_id, state.characters);
  }, [state.facts, state.characters, selectedChar]);

  const charFacts = useMemo(() => {
    if (!selectedChar) return [];
    return state.facts.filter(
      (f) => f.subject_id === selectedChar.char_id || f.speaker_id === selectedChar.char_id,
    );
  }, [state.facts, selectedChar]);

  const discoveredLeads = useMemo(
    () => Object.values(state.leads).filter((l) => l.discovered),
    [state.leads],
  );
  const discoveredClues = useMemo(
    () => Object.values(state.clues).filter((c) => c.discovered_by_player),
    [state.clues],
  );

  const filteredFacts = useMemo(() => {
    if (factFilterChar === 'ALL') return [...state.facts].reverse();
    return [...state.facts]
      .filter((f) => f.subject_id === factFilterChar || f.speaker_id === factFilterChar)
      .reverse();
  }, [state.facts, factFilterChar]);

  const toggleFactSelect = (fid: string) => {
    const factObj = state.facts.find((f) => f.fact_id === fid);
    if (factObj?.compromised) return;
    setSelectedFacts((prev) => {
      if (prev.includes(fid)) return prev.filter((id) => id !== fid);
      if (prev.length >= 2) return [prev[1], fid];
      return [...prev, fid];
    });
  };

  const handleCompareFacts = () => {
    if (selectedFacts.length !== 2) return;
    const ok = engine.compareNotebookFacts(selectedFacts[0], selectedFacts[1]);
    if (ok) {
      soundEngine.play('stamp');
      setFactVerdict('ПРОТИВОРЕЧИЕ ПОДТВЕРЖДЕНО! Оформлена улика — предъявите её жителю в окошке.');
    } else {
      soundEngine.play('paper');
      setFactVerdict('Записи не противоречат друг другу.');
    }
    setSelectedFacts([]);
    onAfterAction();
  };

  const balance = getCouncilBalance(state);
  const standing = useMemo(() => {
    const infM = balance.moonshiners_inf;
    const infI = balance.intelligentsia_inf;
    return { infM, infI };
  }, [balance]);
  const [raidOk, raidMsg] = isRaidReady(state);

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 60,
        backgroundColor: 'rgba(13, 11, 9, 0.8)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
      onClick={onClose}
    >
      <div
        className="soviet-folder"
        style={{
          width: 1120,
          height: 632,
          padding: 16,
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top tabs + close */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <div style={{ display: 'flex', gap: 6 }}>
            {TAB_LABELS.map((t) => {
              const active = tab === t.id;
              const badge = t.id === 'gromov' && state.unseen_gromov ? ' • НОВОЕ' : '';
              return (
                <button
                  key={t.id}
                  type="button"
                  className={`soviet-btn ${active ? 'soviet-btn-paper' : 'soviet-btn-paper-dark'}`}
                  style={{
                    fontSize: 13,
                    padding: '6px 12px',
                    borderBottomColor: active ? '#EAE0B8' : undefined,
                    color: badge ? '#9E221C' : undefined,
                  }}
                  onClick={() => {
                    soundEngine.play('paper');
                    setTab(t.id);
                  }}
                >
                  {t.label}
                  {badge}
                </button>
              );
            })}
          </div>
          <button type="button" className="soviet-btn soviet-btn-red" onClick={onClose}>
            ЗАКРЫТЬ [ESC]
          </button>
        </div>

        {/* Main paper body */}
        <div
          className="soviet-paper"
          style={{
            flex: 1,
            minHeight: 0,
            padding: 14,
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          {/* TAB 1: DOSSIER */}
          {tab === 'dossier' && (
            <div style={{ display: 'grid', gridTemplateColumns: '290px 1fr', gap: 14, flex: 1, minHeight: 0 }}>
              {/* Resident list */}
              <div
                className="soviet-scroll"
                style={{
                  borderRight: '1.5px solid #C6B486',
                  paddingRight: 10,
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 5,
                }}
              >
                {chars.map((ch) => {
                  const st = getStatusTag(ch);
                  const active = selectedChar?.char_id === ch.char_id;
                  return (
                    <button
                      key={ch.char_id}
                      type="button"
                      className={`soviet-action-item ${active ? 'selected' : ''}`}
                      onClick={() => {
                        soundEngine.play('paper');
                        setSelectedCharId(ch.char_id);
                        setDossierFactsPage(0);
                      }}
                    >
                      <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                        <span className="font-header" style={{ fontSize: 15 }}>
                          {ch.name}
                        </span>
                        <span className="font-mono" style={{ fontSize: 12, color: '#3A2F24' }}>
                          {ch.profession}
                        </span>
                      </div>
                      {st && (
                        <span className="font-mono" style={{ fontSize: 11.5, color: st.color, fontWeight: 700 }}>
                          {st.text}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Right dossier sheet */}
              {selectedChar && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      borderBottom: '1.5px solid #8C744A',
                      paddingBottom: 8,
                    }}
                  >
                    <div>
                      <div className="font-poster" style={{ fontSize: 21 }}>
                        {selectedChar.name}
                      </div>
                      <div className="font-mono" style={{ fontSize: 13, color: '#3A2F24' }}>
                        {selectedChar.profession} · {selectedChar.house_label} (сектор {selectedChar.house_ray})
                        {selectedChar.has_key ? ' · [КЛЮЧ НА РУКАХ]' : ''}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {(['suspect', 'cleared', 'cult', ''] as PlayerTag[]).map((tg) => {
                        const lbl =
                          tg === 'suspect'
                            ? 'Подозр.'
                            : tg === 'cleared'
                              ? 'Чист'
                              : tg === 'cult'
                                ? 'Сектант!'
                                : 'Снять метку';
                        const active = selectedChar.player_tag === tg && tg !== '';
                        return (
                          <button
                            key={tg || 'clear'}
                            type="button"
                            className={`soviet-btn ${active ? 'soviet-btn-red' : 'soviet-btn-paper-dark'}`}
                            style={{ fontSize: 12.5, padding: '4px 9px' }}
                            onClick={() => handleTag(tg)}
                          >
                            {lbl}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Trust & Nerve gauges */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                    <div>
                      <div className="font-mono" style={{ fontSize: 12.5, display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                        <span>ДОВЕРИЕ: {getTrustTierLabel(selectedChar.player_relation)}</span>
                        <span>{selectedChar.player_relation}</span>
                      </div>
                      <div style={{ height: 8, background: '#D8C794', border: '1px solid #8C744A', marginTop: 2 }}>
                        <div
                          style={{
                            width: `${Math.max(0, Math.min(100, Math.round(((selectedChar.player_relation + 100) / 200) * 100)))}%`,
                            height: '100%',
                            background: selectedChar.player_relation >= 0 ? '#24402F' : '#9E221C',
                          }}
                        />
                      </div>
                    </div>
                    <div>
                      <div className="font-mono" style={{ fontSize: 12.5, display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                        <span>ВЫДЕРЖКА: {getNerveTierLabel(selectedChar.nerve_state)}</span>
                        <span>{selectedChar.composure}%</span>
                      </div>
                      <div style={{ height: 8, background: '#D8C794', border: '1px solid #8C744A', marginTop: 2 }}>
                        <div
                          style={{
                            width: `${Math.max(0, Math.min(100, selectedChar.composure))}%`,
                            height: '100%',
                            background: selectedChar.composure >= 45 ? '#B68934' : '#9E221C',
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="font-body" style={{ fontSize: 14, color: '#1C1611', lineHeight: 1.45 }}>
                    {selectedChar.bio}
                  </div>

                  {/* Contradiction jump to manual cross-check */}
                  {charContradictions.length > 0 && (
                    <button
                      type="button"
                      className="soviet-btn soviet-btn-red"
                      style={{ alignSelf: 'flex-start', fontSize: 12, padding: '5px 12px' }}
                      onClick={() => {
                        soundEngine.play('paper');
                        setFactFilterChar(selectedChar.char_id);
                        setSelectedFacts([]);
                        setFactVerdict('Выделите 2 записи об одном жителе и нажмите «Сверить».');
                        setTab('facts');
                      }}
                    >
                      [!] Разобрать нестыковки в Журнале фактов ({charContradictions.length})
                    </button>
                  )}

                  {/* Sub-tabs */}
                  <div style={{ display: 'flex', gap: 8, borderBottom: '1px solid #C6B486', paddingBottom: 4 }}>
                    <button
                      type="button"
                      className={`soviet-btn ${dossierSubTab === 'notes' ? 'soviet-btn-baize' : 'soviet-btn-paper-dark'}`}
                      style={{ fontSize: 12.5 }}
                      onClick={() => setDossierSubTab('notes')}
                    >
                      Личные заметки и арка ({selectedChar.background_notes.length})
                    </button>
                    <button
                      type="button"
                      className={`soviet-btn ${dossierSubTab === 'facts' ? 'soviet-btn-baize' : 'soviet-btn-paper-dark'}`}
                      style={{ fontSize: 12.5 }}
                      onClick={() => setDossierSubTab('facts')}
                    >
                      Показания по жителю ({charFacts.length})
                    </button>
                  </div>

                  <div className="soviet-scroll" style={{ flex: 1, overflowY: 'auto', minHeight: 0, paddingRight: 4 }}>
                    {dossierSubTab === 'notes' ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {selectedChar.shared_sin && (
                          <div
                            style={{
                              padding: '7px 10px',
                              backgroundColor: 'rgba(182, 137, 52, 0.2)',
                              border: '1px solid #B68934',
                              fontSize: 14,
                            }}
                          >
                            <strong>Раскрытый грех:</strong> {selectedChar.secret}
                          </div>
                        )}
                        {selectedChar.background_notes.length === 0 ? (
                          <div style={{ fontSize: 14, color: '#3A2F24', fontStyle: 'italic' }}>
                            Пока нет записей по личной истории. Выберите личную тему на опросе в окошке.
                          </div>
                        ) : (
                          selectedChar.background_notes.map((n, idx) => (
                            <div
                              key={idx}
                              style={{
                                padding: '7px 10px',
                                backgroundColor: 'rgba(216,199,148,0.45)',
                                borderLeft: '3px solid #8C744A',
                                fontSize: 14,
                                lineHeight: 1.45,
                              }}
                            >
                              {n}
                            </div>
                          ))
                        )}
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {charFacts.length === 0 ? (
                          <div style={{ fontSize: 14, color: '#3A2F24', fontStyle: 'italic' }}>
                            Показаний и наблюдений пока нет.
                          </div>
                        ) : (
                          <>
                            {charFacts.slice(dossierFactsPage * 5, dossierFactsPage * 5 + 5).map((f) => (
                              <div
                                key={f.fact_id}
                                style={{
                                  padding: '7px 10px',
                                  backgroundColor: f.doubt === 2 ? 'rgba(158,34,28,0.12)' : 'rgba(216,199,148,0.45)',
                                  borderLeft: `3px solid ${f.doubt === 2 ? '#9E221C' : '#24402F'}`,
                                  fontSize: 14,
                                }}
                              >
                                <span className="font-mono" style={{ fontSize: 12, color: '#3A2F24', marginRight: 6, fontWeight: 700 }}>
                                  [День {f.day}, {f.half} пол.]
                                </span>
                                {f.summary}
                                {f.doubt === 2 && (
                                  <span className="font-mono" style={{ fontSize: 11.5, color: '#9E221C', marginLeft: 6, fontWeight: 700 }}>
                                    [ОПРОВЕРЖЕНО]
                                  </span>
                                )}
                              </div>
                            ))}
                            {charFacts.length > 5 && (
                              <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                                <button
                                  type="button"
                                  className="soviet-btn soviet-btn-paper-dark"
                                  disabled={dossierFactsPage === 0}
                                  onClick={() => setDossierFactsPage((p) => Math.max(0, p - 1))}
                                >
                                  &lt;&lt; Пред.
                                </button>
                                <button
                                  type="button"
                                  className="soviet-btn soviet-btn-paper-dark"
                                  disabled={(dossierFactsPage + 1) * 5 >= charFacts.length}
                                  onClick={() => setDossierFactsPage((p) => p + 1)}
                                >
                                  След. &gt;&gt;
                                </button>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: LEADS & CLUES */}
          {tab === 'leads' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, flex: 1, minHeight: 0 }}>
              {/* Leads */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minHeight: 0, borderRight: '1.5px solid #C6B486', paddingRight: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="font-header" style={{ fontSize: 16 }}>
                    ЗАЦЕПКИ ПО ДЕЛУ ({discoveredLeads.length})
                  </span>
                  {discoveredLeads.length > 5 && (
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button
                        type="button"
                        className="soviet-btn soviet-btn-paper-dark"
                        style={{ fontSize: 10 }}
                        disabled={leadsPage === 0}
                        onClick={() => setLeadsPage((p) => Math.max(0, p - 1))}
                      >
                        &lt;
                      </button>
                      <button
                        type="button"
                        className="soviet-btn soviet-btn-paper-dark"
                        style={{ fontSize: 10 }}
                        disabled={(leadsPage + 1) * 5 >= discoveredLeads.length}
                        onClick={() => setLeadsPage((p) => p + 1)}
                      >
                        &gt;
                      </button>
                    </div>
                  )}
                </div>
                <div className="soviet-scroll" style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {discoveredLeads.length === 0 ? (
                    <div style={{ fontSize: 14, color: '#3A2F24', fontStyle: 'italic' }}>
                      Зацепок пока нет. Допрашивайте жителей и отправляйте оперативников ночью.
                    </div>
                  ) : (
                    discoveredLeads.slice(leadsPage * 5, leadsPage * 5 + 5).map((l) => (
                      <div
                        key={l.lead_id}
                        style={{
                          padding: 9,
                          backgroundColor: 'rgba(216,199,148,0.45)',
                          border: '1px solid #C6B486',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                          <strong style={{ fontSize: 14.5 }}>{l.title}</strong>
                          <span
                            className="font-mono"
                            style={{
                              fontSize: 11.5,
                              color: l.verified ? '#24402F' : '#9E221C',
                              fontWeight: 700,
                              flexShrink: 0,
                            }}
                          >
                            {l.verified ? '[РАЗОБРАНА]' : '[РАЗБОР У ОКОШКА]'}
                          </span>
                        </div>
                        <div style={{ fontSize: 13.5, color: '#3A2F24', marginTop: 4, lineHeight: 1.4 }}>{l.description}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Clues */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minHeight: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="font-header" style={{ fontSize: 16 }}>
                    ВЕЩЕСТВЕННЫЕ УЛИКИ ({discoveredClues.length})
                  </span>
                  {discoveredClues.length > 5 && (
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button
                        type="button"
                        className="soviet-btn soviet-btn-paper-dark"
                        style={{ fontSize: 12 }}
                        disabled={cluesPage === 0}
                        onClick={() => setCluesPage((p) => Math.max(0, p - 1))}
                      >
                        &lt;
                      </button>
                      <button
                        type="button"
                        className="soviet-btn soviet-btn-paper-dark"
                        style={{ fontSize: 12 }}
                        disabled={(cluesPage + 1) * 5 >= discoveredClues.length}
                        onClick={() => setCluesPage((p) => p + 1)}
                      >
                        &gt;
                      </button>
                    </div>
                  )}
                </div>
                <div className="soviet-scroll" style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {discoveredClues.length === 0 ? (
                    <div style={{ fontSize: 14, color: '#3A2F24', fontStyle: 'italic' }}>
                      Вещественных улик пока не найдено.
                    </div>
                  ) : (
                    discoveredClues.slice(cluesPage * 5, cluesPage * 5 + 5).map((cl) => {
                      const vStatus =
                        cl.verified_by_archivist === true
                          ? { text: 'ПОДЛИННИК', col: '#24402F' }
                          : cl.verified_by_archivist === false
                            ? { text: 'ФАЛЬШИВКА', col: '#9E221C' }
                            : { text: 'не проверена', col: '#3A2F24' };
                      return (
                        <div
                          key={cl.clue_id}
                          style={{
                            padding: 9,
                            backgroundColor: 'rgba(216,199,148,0.45)',
                            border: '1px solid #C6B486',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                            <strong style={{ fontSize: 14.5 }}>{cl.title}</strong>
                            <span className="font-mono" style={{ fontSize: 11.5, color: vStatus.col, fontWeight: 700 }}>
                              [{vStatus.text}]
                            </span>
                          </div>
                          <div style={{ fontSize: 13.5, color: '#1C1611', marginTop: 3, lineHeight: 1.4 }}>{cl.description}</div>
                          <div style={{ fontSize: 12.5, color: '#3A2F24', marginTop: 3, fontStyle: 'italic' }}>
                            {cl.inspect_detail}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: BOARD / COUNCIL BALANCE */}
          {tab === 'board' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, flex: 1, minHeight: 0 }}>
              <div className="soviet-scroll" style={{ display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto', paddingRight: 6 }}>
                <div className="font-header" style={{ fontSize: 16, borderBottom: '1px solid #8C744A', paddingBottom: 4 }}>
                  ВЛИЯНИЕ ГРУППИРОВОК В СОВЕТЕ
                </div>

                {/* Bars with 30% mark */}
                {[
                  { key: 'moonshiners', name: 'Артель самогонщиков', val: standing.infM, power: balance.moonshiners_power },
                  { key: 'intelligentsia', name: 'Кружок интеллигенции', val: standing.infI, power: balance.intelligentsia_power },
                ].map((f) => (
                  <div key={f.key} style={{ background: 'rgba(216,199,148,0.45)', padding: 9, border: '1px solid #C6B486' }}>
                    <div className="font-mono" style={{ fontSize: 12.5, display: 'flex', justifyContent: 'space-between' }}>
                      <strong>{f.name}</strong>
                      <span>Влияние: {f.val}% · Вес: {f.power}</span>
                    </div>
                    <div style={{ position: 'relative', height: 12, background: '#1C1611', marginTop: 4, border: '1px solid #8C744A' }}>
                      <div
                        style={{
                          width: `${Math.min(100, f.val)}%`,
                          height: '100%',
                          background: balance.dominant === f.key ? '#B68934' : '#24402F',
                        }}
                      />
                      <div
                        title="Порог доминирования (30%)"
                        style={{ position: 'absolute', left: '30%', top: -2, bottom: -2, width: 2, background: '#E8B254' }}
                      />
                    </div>
                    <div style={{ fontSize: 12.5, color: '#3A2F24', marginTop: 4, lineHeight: 1.4 }}>
                      {FACTION_MOTIVES[f.key]?.motive}
                    </div>
                  </div>
                ))}

                {balance.dominant_hostile && (
                  <div
                    style={{
                      padding: 8,
                      backgroundColor: 'rgba(158,34,28,0.16)',
                      border: '1.5px solid #9E221C',
                      color: '#7A201B',
                      fontSize: 12,
                      fontWeight: 700,
                    }}
                  >
                    ВНИМАНИЕ: доминирующая фракция враждебна вам и может добиться отстранения 2/3 голосов на утреннем Совете!
                  </div>
                )}

                {state.council_leverage_notes.length > 0 && (
                  <div style={{ fontSize: 12 }}>
                    <div className="font-header" style={{ fontSize: 13 }}>РЫЧАГИ ДАВЛЕНИЯ:</div>
                    {state.council_leverage_notes.map((note, idx) => (
                      <div key={idx} style={{ marginTop: 3 }}>• {note}</div>
                    ))}
                  </div>
                )}
              </div>

              <div className="soviet-scroll" style={{ display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto', paddingRight: 6 }}>
                <div className="font-header" style={{ fontSize: 16, borderBottom: '1px solid #8C744A', paddingBottom: 4 }}>
                  СВОДКА ПО КУЛЬТУ И ШТУРМУ
                </div>
                <div style={{ padding: 10, background: 'rgba(216,199,148,0.45)', border: '1px solid #C6B486', fontSize: 13 }}>
                  <div>
                    <strong>Доказанные сектанты:</strong>{' '}
                    {state.proven_cult_ids.length > 0
                      ? state.proven_cult_ids.map((id) => state.characters[id]?.name ?? id).join(', ')
                      : 'пока нет'}
                  </div>
                  <div style={{ marginTop: 4 }}>
                    <strong>Помечены вами как сектанты:</strong>{' '}
                    {chars.filter((c) => c.player_tag === 'cult').map((c) => c.name).join(', ') || 'нет'}
                  </div>
                  <div style={{ marginTop: 4 }}>
                    <strong>Под подозрением:</strong>{' '}
                    {chars.filter((c) => c.player_tag === 'suspect').map((c) => c.name).join(', ') || 'нет'}
                  </div>
                  <div style={{ marginTop: 4 }}>
                    <strong>Оправданы по алиби:</strong>{' '}
                    {chars.filter((c) => c.player_tag === 'cleared' || c.cleared_by_alibi).map((c) => c.name).join(', ') || 'нет'}
                  </div>
                </div>

                <div style={{ padding: 10, background: 'rgba(216,199,148,0.45)', border: '1px solid #C6B486', fontSize: 13 }}>
                  <div>
                    <strong>Очаг обряда:</strong>{' '}
                    {state.known_cult_site_ray > 0
                      ? `Вычислен (сектор / луч ${state.known_cult_site_ray})`
                      : 'Точный сектор ещё не установлен'}
                  </div>
                  <div style={{ marginTop: 4 }}>
                    <strong>Дневник Громова:</strong> глава {state.gromov_chapter} / 8
                  </div>
                  <div style={{ marginTop: 4 }}>
                    <strong>Прогресс обряда:</strong> {state.ritual_progress}% / {state.ritual_max}%
                  </div>
                  <div
                    style={{
                      marginTop: 8,
                      padding: 8,
                      backgroundColor: raidOk ? 'rgba(36,64,47,0.16)' : 'rgba(140,116,74,0.2)',
                      border: `1px solid ${raidOk ? '#24402F' : '#8C744A'}`,
                      fontWeight: 700,
                      fontSize: 12,
                    }}
                  >
                    {raidOk ? 'РЕЙД ГОТОВ: ' : 'УСЛОВИЕ РЕЙДА: '}
                    {raidMsg}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: GROMOV JOURNAL */}
          {tab === 'gromov' && (
            <div style={{ display: 'grid', gridTemplateColumns: '290px 1fr', gap: 14, flex: 1, minHeight: 0 }}>
              <div className="soviet-scroll" style={{ borderRight: '1.5px solid #C6B486', paddingRight: 10, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
                {Object.entries(GROMOV_CHAPTERS).map(([numStr, ch]) => {
                  const num = Number(numStr);
                  const unlocked = num <= state.gromov_chapter;
                  const active = selectedChapter === num;
                  return (
                    <button
                      key={num}
                      type="button"
                      disabled={!unlocked}
                      className={`soviet-action-item ${active ? 'selected' : ''}`}
                      onClick={() => {
                        soundEngine.play('paper');
                        setSelectedChapter(num);
                      }}
                    >
                      <span className="font-header" style={{ fontSize: 13.5 }}>
                        {unlocked ? ch.title : `ЗАПИСЬ ${num} · [ЗАБЛОКИРОВАНО]`}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="soviet-scroll" style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12, paddingRight: 6 }}>
                {GROMOV_CHAPTERS[selectedChapter] && (
                  <div style={{ padding: 12, background: 'rgba(216,199,148,0.45)', border: '1px solid #8C744A' }}>
                    <div className="font-poster" style={{ fontSize: 17, color: '#7A201B', marginBottom: 6 }}>
                      {GROMOV_CHAPTERS[selectedChapter].title}
                    </div>
                    <div className="font-body" style={{ fontSize: 15, lineHeight: 1.58 }}>
                      {GROMOV_CHAPTERS[selectedChapter].note}
                    </div>
                  </div>
                )}

                <div>
                  <div className="font-header" style={{ fontSize: 15, borderBottom: '1px solid #8C744A', paddingBottom: 3, marginBottom: 6 }}>
                    ОПЕРАТИВНЫЕ ПРИМЕЧАНИЯ И НАБЛЮДЕНИЯ ({state.gromov_notes.length})
                  </div>
                  {state.gromov_notes.length === 0 ? (
                    <div style={{ fontSize: 14, color: '#3A2F24', fontStyle: 'italic' }}>
                      Примечаний пока нет.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {[...state.gromov_notes].reverse().map((note, idx) => (
                        <div key={idx} style={{ padding: '7px 10px', background: 'rgba(216,199,148,0.38)', borderLeft: '3px solid #7A201B', fontSize: 14, lineHeight: 1.45 }}>
                          {note}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: FACTS CROSS-CHECK */}
          {tab === 'facts' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: 1, minHeight: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className={`soviet-btn ${factFilterChar === 'ALL' ? 'soviet-btn-baize' : 'soviet-btn-paper-dark'}`}
                    style={{ fontSize: 12 }}
                    onClick={() => setFactFilterChar('ALL')}
                  >
                    ВСЕ ({state.facts.length})
                  </button>
                  {chars.map((c) => (
                    <button
                      key={c.char_id}
                      type="button"
                      className={`soviet-btn ${factFilterChar === c.char_id ? 'soviet-btn-baize' : 'soviet-btn-paper-dark'}`}
                      style={{ fontSize: 12, padding: '3px 8px' }}
                      onClick={() => setFactFilterChar(c.char_id)}
                    >
                      {c.name.split(' ').slice(-1)[0]}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="soviet-btn soviet-btn-red"
                  disabled={selectedFacts.length !== 2}
                  style={{ fontSize: 13, padding: '6px 12px' }}
                  onClick={handleCompareFacts}
                >
                  Сверить 2 выделенные записи ({selectedFacts.length}/2)
                </button>
              </div>

              {factVerdict && (
                <div
                  className="font-mono"
                  style={{
                    padding: '6px 10px',
                    backgroundColor: 'rgba(182, 137, 52, 0.2)',
                    border: '1px solid #B68934',
                    fontSize: 13,
                    fontWeight: 700,
                  }}
                >
                  {factVerdict}
                </div>
              )}

              <div className="soviet-scroll" style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 5, minHeight: 0 }}>
                {filteredFacts.length === 0 ? (
                  <div style={{ fontSize: 14, color: '#3A2F24', fontStyle: 'italic' }}>
                    Записей по выбранному фильтру пока нет.
                  </div>
                ) : (
                  filteredFacts.map((f) => {
                    const isCompromised = Boolean(f.compromised);
                    const picked = !isCompromised && selectedFacts.includes(f.fact_id);
                    const subjName = state.characters[f.subject_id]?.name ?? f.subject_id;
                    return (
                      <button
                        key={f.fact_id}
                        type="button"
                        disabled={isCompromised}
                        className={`soviet-action-item ${picked ? 'selected' : ''}`}
                        style={
                          isCompromised
                            ? {
                                opacity: 0.62,
                                backgroundColor: 'rgba(122, 32, 27, 0.12)',
                                borderColor: 'rgba(122, 32, 27, 0.45)',
                              }
                            : undefined
                        }
                        onMouseEnter={() => setHoveredFactId(f.fact_id)}
                        onClick={() => toggleFactSelect(f.fact_id)}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                          <span className="font-mono" style={{ fontSize: 12.5, fontWeight: 700, width: 28, color: isCompromised ? '#7A201B' : undefined }}>
                            {isCompromised ? '[✗]' : picked ? '[×]' : '[ ]'}
                          </span>
                          <span className="font-mono" style={{ fontSize: 12, color: '#3A2F24', flexShrink: 0, fontWeight: 700 }}>
                            Д{f.day}·П{f.half} ({subjName})
                          </span>
                          <span
                            className="font-body"
                            style={{
                              fontSize: 14,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              textDecoration: isCompromised ? 'line-through' : undefined,
                            }}
                          >
                            {f.summary}
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                          {isCompromised && (
                            <span className="font-mono" style={{ fontSize: 11.5, color: '#5A1B17', fontWeight: 700 }}>
                              [ВЫЖЖЕНО]
                            </span>
                          )}
                          {f.doubt === 2 && (
                            <span className="font-mono" style={{ fontSize: 11.5, color: '#9E221C', fontWeight: 700 }}>
                              [ОПРОВЕРЖЕНО]
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              {hoveredFactId && (
                <div
                  style={{
                    padding: '7px 10px',
                    backgroundColor: 'rgba(216,199,148,0.65)',
                    border: '1px solid #8C744A',
                    fontSize: 13.5,
                    lineHeight: 1.42,
                  }}
                >
                  <strong>Полный текст записи:</strong>{' '}
                  {state.facts.find((f) => f.fact_id === hoveredFactId)?.summary}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
