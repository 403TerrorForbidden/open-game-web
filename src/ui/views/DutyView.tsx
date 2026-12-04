import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { soundEngine } from '../../game/audio';
import { GameEngine } from '../../game/controllers/GameEngine';
import { DESK_LAYOUT, resolveCharacterPortrait, WINDOW_LAYOUT } from '../../game/data/configs';
import { preloadCharacterEmotions } from '../../game/preloader';
import { assetUrl } from '../../game/utils/assetUrl';
import { getNerveTierLabel, getTrustTierLabel } from '../../game/rules';
import type { DialogueChoice, GameState } from '../../game/types';
import { AudioMuteButton, InkStampOverlay, TypewriterText } from '../components/Primitives';
import { EvidenceDrawer } from '../overlays/EvidenceDrawer';
import { MapOverlay } from '../overlays/MapOverlay';
import { NotebookOverlay, type NotebookTab } from '../overlays/NotebookOverlay';
import { NoteOverlay } from '../overlays/NoteOverlay';
import { PhoneOverlay } from '../overlays/PhoneOverlay';

interface DutyViewProps {
  engine: GameEngine;
  state: GameState;
  onRefresh: () => void;
}

type OverlayKind = 'none' | 'phone' | 'notebook' | 'map' | 'note';
type PickerKind = 'none' | 'show_clue' | 'show_lead' | 'confront' | 'blackmail';

const WIN_BASE_W = 1280;
const WIN_BASE_H = Math.round((1280 * 3072) / 4608); // 853px matching 4608x3072 aspect
const CHAR_NATIVE_W = 562;
const CHAR_NATIVE_H = 762;

export const DutyView: React.FC<DutyViewProps> = ({ engine, state, onRefresh }) => {
  const [lookingAtDesk, setLookingAtDesk] = useState(false);
  const [activeOverlay, setActiveOverlay] = useState<OverlayKind>('none');
  const [notebookTab, setNotebookTab] = useState<NotebookTab>('dossier');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [folderTab, setFolderTab] = useState<1 | 2 | 3>(1);
  const [pickerMode, setPickerMode] = useState<PickerKind>('none');
  const [pickerPage, setPickerPage] = useState(0);
  const [pickerHoverId, setPickerHoverId] = useState<string>('');
  const [hoveredProp, setHoveredProp] = useState<string>('');

  const [dialogue, setDialogue] = useState<{
    speaker: string;
    text: string;
    emotion: string;
    choices: DialogueChoice[];
  }>(() => ({
    speaker: engine.currentVisitor?.name ?? '',
    text: engine.currentVisitor
      ? `${engine.currentVisitor.name} у дежурного окошка.`
      : 'Окошко свободно. Вызовите жителя по коммутатору [T] или перейдите к рабочему столу [S].',
    emotion: 'neutral',
    choices: [],
  }));

  const [skipSig, setSkipSig] = useState(0);
  const [toastMsg, setToastMsg] = useState<string>('');
  const [cameraShake, setCameraShake] = useState(false);
  const [muzzleFlash, setMuzzleFlash] = useState(false);
  const [stampState, setStampState] = useState<{ key: number; text: string | null; positive: boolean }>({
    key: 0,
    text: null,
    positive: false,
  });

  const triggerStamp = useCallback((text: string, positive = false) => {
    soundEngine.play('stamp');
    setStampState((prev) => ({ key: prev.key + 1, text, positive }));
  }, []);

  useEffect(() => {
    const unsubs = [
      engine.bus.subscribe('VISITOR_CALLED', (ev) => {
        soundEngine.play('window_knock');
        setLookingAtDesk(false);
        setPickerMode('none');
        setDialogue({
          speaker: ev.payload.name ?? '',
          text: ev.payload.text ?? '',
          emotion: ev.payload.emotion ?? 'neutral',
          choices: [],
        });
        onRefresh();
      }),
      engine.bus.subscribe('SHOW_DIALOGUE', (ev) => {
        setDialogue({
          speaker: ev.payload.speaker ?? engine.currentVisitor?.name ?? '',
          text: ev.payload.text ?? '',
          emotion: ev.payload.emotion ?? 'neutral',
          choices: Array.isArray(ev.payload.choices) ? ev.payload.choices : [],
        });
        onRefresh();
      }),
      engine.bus.subscribe('VISITOR_DISMISSED', (ev) => {
        if (ev.payload.reason === 'kpz') {
          soundEngine.play('cell_bell');
          triggerStamp('В КПЗ!', false);
        }
        setDialogue({
          speaker: '',
          text: 'Окошко свободно. Вызовите следующего из очереди или по коммутатору [T].',
          emotion: 'neutral',
          choices: [],
        });
        onRefresh();
      }),
      engine.bus.subscribe('REVOLVER_FIRED', () => {
        soundEngine.play('gunshot');
        setCameraShake(true);
        setMuzzleFlash(true);
        triggerStamp('ВЫСТРЕЛ', false);
        window.setTimeout(() => setMuzzleFlash(false), 260);
        window.setTimeout(() => setCameraShake(false), 300);
        setDialogue({
          speaker: '',
          text: 'Грохот выстрела стих под потолком дежурной части. Потянул горький пороховой дым.',
          emotion: 'neutral',
          choices: [],
        });
        onRefresh();
      }),
      engine.bus.subscribe('OPEN_OVERLAY', (ev) => {
        const ov = ev.payload.overlay as OverlayKind;
        if (ov === 'note' && !state.active_note) return;
        soundEngine.play('paper');
        setActiveOverlay(ov);
      }),
      engine.bus.subscribe('TOGGLE_REVOLVER', () => {
        soundEngine.play('cock');
        onRefresh();
      }),
      engine.bus.subscribe('SYSTEM_MSG', (ev) => {
        setToastMsg(String(ev.payload.text ?? ''));
      }),
    ];
    return () => unsubs.forEach((u) => u());
  }, [engine, onRefresh, state.active_note, triggerStamp]);

  useEffect(() => {
    if (engine.currentVisitor) {
      preloadCharacterEmotions(engine.currentVisitor.char_id);
    }
  }, [engine.currentVisitor]);

  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(''), 4200);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        if (pickerMode !== 'none') {
          setPickerMode('none');
        } else if (activeOverlay !== 'none') {
          setActiveOverlay('none');
        } else if (drawerOpen) {
          setDrawerOpen(false);
        }
        return;
      }
      if (activeOverlay !== 'none' || pickerMode !== 'none') return;
      const k = ev.key.toLowerCase();
      if (k === 's' || ev.key === 'ArrowDown') {
        setLookingAtDesk(true);
      } else if (k === 'w' || ev.key === 'ArrowUp') {
        setLookingAtDesk(false);
      } else if (k === '1') {
        setFolderTab(1);
      } else if (k === '2') {
        setFolderTab(2);
      } else if (k === '3') {
        setFolderTab(3);
      } else if (k === 'n' || k === 'т') {
        soundEngine.play('paper');
        setActiveOverlay('notebook');
      } else if (k === 'm' || k === 'ь') {
        soundEngine.play('paper');
        setActiveOverlay('map');
      } else if (k === 't' || k === 'е') {
        soundEngine.play('phone_dial');
        setActiveOverlay('phone');
      } else if (ev.key === ' ' || ev.key === 'Enter') {
        ev.preventDefault();
        setSkipSig((s) => s + 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeOverlay, pickerMode, drawerOpen]);

  const visitor = engine.currentVisitor;
  const incident = visitor ? engine.getCurrentIncident() : null;
  const topics = useMemo(() => (visitor ? engine.getContextualTopics() : []), [visitor, state.day, state.facts.length, visitor?.asked_topics.length, visitor?.arc_stage]);
  const callBudget = engine.remainingCallBudget();

  const discoveredClues = useMemo(
    () => Object.values(state.clues).filter((c) => c.discovered_by_player),
    [state.clues],
  );
  const discoveredLeads = useMemo(
    () => Object.values(state.leads).filter((l) => l.discovered),
    [state.leads],
  );
  const sortedFactsForVisitor = useMemo(() => {
    if (!visitor) return [];
    const own = state.facts.filter((f) => f.subject_id === visitor.char_id);
    const rest = state.facts.filter((f) => f.subject_id !== visitor.char_id);
    return [...own.reverse(), ...rest.reverse()];
  }, [state.facts, visitor]);

  const openPicker = (kind: PickerKind) => {
    soundEngine.play('paper');
    setPickerMode(kind);
    setPickerPage(0);
    setPickerHoverId('');
  };

  const pickerItems = useMemo(() => {
    if (pickerMode === 'show_clue' || pickerMode === 'blackmail') {
      return discoveredClues.map((c) => ({
        id: c.clue_id,
        title: c.title,
        subtitle: c.description,
        detail: c.inspect_detail,
        badge:
          c.verified_by_archivist === true
            ? 'ПОДЛИННИК'
            : c.verified_by_archivist === false
              ? 'ФАЛЬШИВКА'
              : '',
      }));
    }
    if (pickerMode === 'show_lead') {
      return discoveredLeads.map((l) => ({
        id: l.lead_id,
        title: l.title,
        subtitle: l.description,
        detail: l.verified ? 'Зацепка уже разобрана' : 'Нажмите, чтобы обсудить с посетителем',
        badge: l.verified ? 'РАЗОБРАНА' : 'НОВАЯ',
      }));
    }
    if (pickerMode === 'confront') {
      return sortedFactsForVisitor.map((f) => ({
        id: f.fact_id,
        title: `День ${f.day} · ${f.half}-я пол. ночи`,
        subtitle: f.summary,
        detail: f.doubt === 2 ? 'Показание опровергнуто экспертизой' : 'Запись из журнала фактов',
        badge: f.subject_id === visitor?.char_id ? 'ПО ДЕЛУ' : '',
      }));
    }
    return [];
  }, [pickerMode, discoveredClues, discoveredLeads, sortedFactsForVisitor, visitor]);

  const pickerPageItems = pickerItems.slice(pickerPage * 6, pickerPage * 6 + 6);
  const hoveredPickerItem = pickerItems.find((x) => x.id === pickerHoverId) ?? pickerPageItems[0];

  const handleEndShift = () => {
    soundEngine.play('bell');
    engine.checkAnonymousNoteCompletion();
    engine.proceedToEvening();
    onRefresh();
  };

  const charW = Math.round(CHAR_NATIVE_W * WINDOW_LAYOUT.character.scale); // 382
  const charH = Math.round(CHAR_NATIVE_H * WINDOW_LAYOUT.character.scale); // 518

  return (
    <div
      className={cameraShake ? 'camera-shake' : ''}
      style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', backgroundColor: '#120F0C' }}
    >
      {/* Top Status Bar */}
      <div
        className="soviet-ledger"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 44,
          padding: '0 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          zIndex: 45,
          borderLeft: 'none',
          borderRight: 'none',
          borderTop: 'none',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <span className="font-poster" style={{ fontSize: 16, color: '#E8B254' }}>
            ДЕЖУРКА · ДЕНЬ {state.day}/{state.max_days}
          </span>
          <span className="font-mono" style={{ fontSize: 13, color: '#EAE0B8' }}>
            Акт {state.act} · Водка: <strong>{state.vodka}</strong> · Патроны: <strong>{state.bullets}</strong> · Вызовы: <strong>{callBudget}/6</strong> · Очередь: {state.call_queue.length}
          </span>
          {state.revolver_drawn && (
            <span className="font-mono" style={{ fontSize: 12, padding: '2px 8px', backgroundColor: '#9E221C', color: '#EAE0B8', fontWeight: 700 }}>
              НАГАН НА ИЗГОТОВКЕ
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className="soviet-btn soviet-btn-paper-dark"
            style={{ fontSize: 13, padding: '4px 11px' }}
            onClick={() => setLookingAtDesk((d) => !d)}
          >
            {lookingAtDesk ? 'К окошку [W]' : 'К столу [S]'}
          </button>
          <button
            type="button"
            className="soviet-btn soviet-btn-baize"
            style={{ fontSize: 13, padding: '4px 12px' }}
            onClick={handleEndShift}
          >
            Конец смены &gt;&gt;
          </button>
          <AudioMuteButton />
        </div>
      </div>

      {/* System Toast */}
      {toastMsg && (
        <div
          className="soviet-paper"
          style={{
            position: 'absolute',
            top: 52,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 55,
            padding: '7px 16px',
            border: '1.5px solid #9E221C',
            fontSize: 13,
            fontWeight: 700,
          }}
        >
          {toastMsg}
        </div>
      )}

      {/* VIEW MODE A: WINDOW INTERROGATION (exact 1280x720 coordinate system) */}
      {!lookingAtDesk && (
        <div style={{ position: 'absolute', inset: 0 }}>
          {/* Seamless wooden paneling extension for outer edges + deep corridor glow behind glass */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backgroundImage:
                'linear-gradient(90deg, rgba(14,11,8,0.68) 0%, rgba(14,11,8,0.22) 14%, rgba(14,11,8,0.22) 86%, rgba(14,11,8,0.68) 100%), repeating-linear-gradient(124deg, #5A4732 0px, #5A4732 22px, #2D2216 22px, #2D2216 27px, #6D583E 27px, #6D583E 46px, #241B11 46px, #241B11 51px)',
            }}
          />

          {/* Corridor depth inside the window pane */}
          <div
            style={{
              position: 'absolute',
              left: 440,
              top: 72,
              width: 400,
              height: 495,
              background: 'radial-gradient(ellipse 68% 68% at 50% 44%, rgba(78, 60, 40, 0.42) 0%, #0E0B09 78%)',
              zIndex: 2,
            }}
          />

          {/* Visitor Portrait behind ticket window (exact 562x762 * 0.68 = 382x518) */}
          {visitor && (
            <img
              key={visitor.char_id}
              src={resolveCharacterPortrait(visitor.char_id, dialogue.emotion)}
              alt={visitor.name}
              style={{
                position: 'absolute',
                left: WINDOW_LAYOUT.character.x,
                top: 720 - WINDOW_LAYOUT.character.target_y,
                transform: 'translate(-50%, -50%)',
                width: charW,
                height: charH,
                objectFit: 'contain',
                zIndex: 4,
                filter: state.revolver_drawn
                  ? 'contrast(1.06) drop-shadow(0 0 18px rgba(158,34,28,0.45))'
                  : 'drop-shadow(0 10px 24px rgba(0,0,0,0.85))',
                transition: 'filter 0.2s ease',
              }}
            />
          )}

          {/* Ticket Window Frame PNG (exact 1280x853 base * scaleX(0.76) * scale(1.12), aligned so hole centers on X=640) */}
          <img
            src={assetUrl('assets/props_ready/TIcket_WIndow_209.png')}
            alt="Окошко дежурной части"
            style={{
              position: 'absolute',
              left: WINDOW_LAYOUT.window.x - 13,
              top: 720 - WINDOW_LAYOUT.window.y,
              width: WIN_BASE_W,
              height: WIN_BASE_H,
              transform: `translate(-50%, -50%) scaleX(${WINDOW_LAYOUT.window.stretch_x}) scale(${WINDOW_LAYOUT.window.zoom})`,
              pointerEvents: 'none',
              zIndex: 8,
            }}
          />

          {/* Revolver Shoot Overlay Button */}
          {state.revolver_drawn && visitor && (
            <button
              type="button"
              disabled={state.bullets <= 0}
              className="soviet-btn soviet-btn-red"
              style={{
                position: 'absolute',
                right: 28,
                top: 62,
                zIndex: 25,
                padding: '10px 18px',
                fontSize: 15,
                border: '2px solid #E8B254',
                boxShadow: '0 0 22px rgba(158, 34, 28, 0.7)',
              }}
              onClick={() => {
                engine.shootVisitor();
                onRefresh();
              }}
            >
              ВЫСТРЕЛ ИЗ НАГАНА ({state.bullets} патр.)
            </button>
          )}

          {/* Active Window Incident Card */}
          {incident && (
            <div
              className="soviet-paper"
              style={{
                position: 'absolute',
                left: WINDOW_LAYOUT.incident_box.x,
                bottom: 204,
                width: 376,
                padding: '11px 12px',
                zIndex: 22,
                border: '2px solid #9E221C',
              }}
            >
              <div className="font-header" style={{ fontSize: 14.5, color: '#9E221C' }}>
                {incident.title}
              </div>
              <div className="font-body" style={{ fontSize: 13.5, marginTop: 4, lineHeight: 1.4 }}>
                {incident.text}
              </div>
              <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                <button
                  type="button"
                  className="soviet-btn soviet-btn-baize"
                  style={{ flex: 1, fontSize: 12.5, padding: '6px 8px' }}
                  onClick={() => {
                    soundEngine.play('stamp');
                    engine.resolveCurrentIncident(true);
                    onRefresh();
                  }}
                >
                  {incident.accept_label}
                </button>
                <button
                  type="button"
                  className="soviet-btn soviet-btn-paper-dark"
                  style={{ flex: 1, fontSize: 12.5, padding: '6px 8px' }}
                  onClick={() => {
                    soundEngine.play('paper');
                    engine.resolveCurrentIncident(false);
                    onRefresh();
                  }}
                >
                  {incident.reject_label}
                </button>
              </div>
            </div>
          )}

          {/* Bottom-Left Dialogue Box */}
          <div
            className="soviet-paper soviet-paper-ruled"
            style={{
              position: 'absolute',
              left: 24,
              bottom: 10,
              width: 704,
              height: 184,
              zIndex: 25,
              padding: '10px 14px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              cursor: 'pointer',
            }}
            onClick={() => setSkipSig((s) => s + 1)}
          >
            <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, flex: 1 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  borderBottom: '1px solid #8C744A',
                  paddingBottom: 4,
                  marginBottom: 6,
                  flexShrink: 0,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="font-poster" style={{ fontSize: 16, color: '#7A201B' }}>
                    {visitor ? `${visitor.name} (${visitor.profession})` : 'ДЕЖУРНОЕ ОКОШКО'}
                  </span>
                  {visitor && (
                    <span className="font-mono" style={{ fontSize: 12, color: '#3A2F24', fontWeight: 700 }}>
                      {getTrustTierLabel(visitor.player_relation)} · {getNerveTierLabel(visitor.nerve_state)}
                    </span>
                  )}
                </div>
                {visitor && (
                  <span className="font-mono" style={{ fontSize: 12.5, color: '#24402F', fontWeight: 700 }}>
                    ДЕЙСТВИЯ: {state.visitor_actions_left}/3
                  </span>
                )}
              </div>

              <div className="font-body soviet-scroll" style={{ fontSize: 15.5, lineHeight: 1.48, color: '#1C1611', overflowY: 'auto', paddingRight: 4 }}>
                <TypewriterText
                  text={dialogue.text}
                  speedCharsPerSec={68}
                  playSound
                  skipSignal={skipSig}
                />
              </div>
            </div>

            {!visitor && (
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 6 }} onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  className="soviet-btn soviet-btn-baize"
                  style={{ fontSize: 13 }}
                  onClick={() => {
                    soundEngine.play('phone_dial');
                    setActiveOverlay('phone');
                  }}
                >
                  Открыть коммутатор [T]
                </button>
                {state.call_queue.length > 0 && (
                  <button
                    type="button"
                    className="soviet-btn soviet-btn-paper-dark"
                    style={{ fontSize: 13 }}
                    onClick={() => {
                      engine.callNextInQueue();
                      onRefresh();
                    }}
                  >
                    Позвать из очереди ({state.call_queue.length}) &gt;&gt;
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Bottom-Right Duty Folder Panel */}
          <div
            className="soviet-folder"
            style={{
              position: 'absolute',
              left: 746,
              bottom: 10,
              width: 510,
              height: 184,
              zIndex: 25,
              padding: '6px 10px 8px',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            {/* 3 Tabs + Next visitor button */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
              <div style={{ display: 'flex', gap: 4 }}>
                {([1, 2, 3] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={`soviet-btn ${folderTab === t ? 'soviet-btn-paper' : 'soviet-btn-paper-dark'}`}
                    style={{ fontSize: 12.5, padding: '4px 10px' }}
                    onClick={() => {
                      soundEngine.play('paper');
                      setFolderTab(t);
                    }}
                  >
                    {t === 1 ? '1. Опрос' : t === 2 ? '2. Улики' : '3. Меры'}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="soviet-btn soviet-btn-baize"
                style={{ fontSize: 12.5, padding: '4px 11px' }}
                onClick={() => {
                  engine.callNextInQueue();
                  onRefresh();
                }}
              >
                Следующий &gt;&gt;
              </button>
            </div>

            {/* Folder Inner Body */}
            <div
              className="soviet-paper soviet-scroll"
              style={{
                flex: 1,
                minHeight: 0,
                padding: '6px 8px',
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              {!visitor ? (
                <div style={{ fontSize: 13.5, color: '#3A2F24', fontStyle: 'italic', margin: 'auto 0', textAlign: 'center' }}>
                  Вызовите жителя через коммутатор [T] или кнопку «Следующий &gt;&gt;».
                </div>
              ) : dialogue.choices.length > 0 ? (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 }}>
                    <span className="font-mono" style={{ fontSize: 12, color: '#7A201B', fontWeight: 700 }}>
                      ВЫБЕРИТЕ РЕПЛИКУ СЛЕДОВАТЕЛЯ:
                    </span>
                    <button
                      type="button"
                      className="soviet-btn soviet-btn-paper-dark"
                      style={{ fontSize: 12, padding: '2px 8px' }}
                      onClick={() => setDialogue((d) => ({ ...d, choices: [] }))}
                    >
                      &lt;&lt; К вопросам
                    </button>
                  </div>
                  {dialogue.choices.map((ch) => (
                    <button
                      key={ch.choice_id}
                      type="button"
                      className="soviet-action-item"
                      onClick={() => {
                        soundEngine.play('paper');
                        engine.chooseDialogueBranch(ch.choice_id);
                        onRefresh();
                      }}
                    >
                      <span className="font-body" style={{ fontSize: 13.5 }}>{ch.label}</span>
                    </button>
                  ))}
                </>
              ) : folderTab === 1 ? (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 4 }}>
                    <button
                      type="button"
                      disabled={state.visitor_actions_left <= 0}
                      className="soviet-action-item"
                      style={{ fontSize: 12.5, justifyContent: 'center', fontWeight: 700 }}
                      onClick={() => {
                        engine.askNightWhereabouts(1);
                        onRefresh();
                      }}
                    >
                      Алиби: I пол.
                    </button>
                    <button
                      type="button"
                      disabled={state.visitor_actions_left <= 0}
                      className="soviet-action-item"
                      style={{ fontSize: 12.5, justifyContent: 'center', fontWeight: 700 }}
                      onClick={() => {
                        engine.askNightWhereabouts(2);
                        onRefresh();
                      }}
                    >
                      Алиби: II пол.
                    </button>
                    <button
                      type="button"
                      disabled={state.visitor_actions_left <= 0}
                      className="soviet-action-item"
                      style={{ fontSize: 12.5, justifyContent: 'center', fontWeight: 700 }}
                      onClick={() => {
                        engine.askAboutSightings();
                        onRefresh();
                      }}
                    >
                      Кто видел?
                    </button>
                  </div>

                  {topics.map((t) => (
                    <button
                      key={t.topic_id}
                      type="button"
                      disabled={t.cost > 0 && state.visitor_actions_left <= 0}
                      className="soviet-action-item"
                      onClick={() => {
                        soundEngine.play('paper');
                        engine.startTopic(t.topic_id);
                        onRefresh();
                      }}
                    >
                      <span className="font-body" style={{ fontSize: 13.5 }}>{t.button_label}</span>
                      <span className="font-mono" style={{ fontSize: 11.5, color: t.is_new ? '#9E221C' : '#3A2F24', fontWeight: 700, flexShrink: 0 }}>
                        {t.cost > 0 ? `[${t.cost} д.]` : '[беспл.]'}
                      </span>
                    </button>
                  ))}
                </>
              ) : folderTab === 2 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <button
                    type="button"
                    disabled={discoveredClues.length === 0 || state.visitor_actions_left <= 0}
                    className="soviet-action-item"
                    onClick={() => openPicker('show_clue')}
                  >
                    <span className="font-header" style={{ fontSize: 14 }}>
                      Показать или передать вещдок ({discoveredClues.length})
                    </span>
                    <span className="font-mono" style={{ fontSize: 11.5, fontWeight: 700 }}>[1 д.]</span>
                  </button>
                  <button
                    type="button"
                    disabled={discoveredLeads.length === 0 || state.visitor_actions_left <= 0}
                    className="soviet-action-item"
                    onClick={() => openPicker('show_lead')}
                  >
                    <span className="font-header" style={{ fontSize: 14 }}>
                      Разобрать зацепку у окошка ({discoveredLeads.length})
                    </span>
                    <span className="font-mono" style={{ fontSize: 11.5, fontWeight: 700 }}>[1 д.]</span>
                  </button>
                  <button
                    type="button"
                    disabled={state.facts.length === 0 || state.visitor_actions_left <= 0}
                    className="soviet-action-item"
                    onClick={() => openPicker('confront')}
                  >
                    <span className="font-header" style={{ fontSize: 14 }}>
                      Предъявить нестыковку / запись ({state.facts.length})
                    </span>
                    <span className="font-mono" style={{ fontSize: 11.5, fontWeight: 700 }}>[1 д.]</span>
                  </button>
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
                  <button
                    type="button"
                    disabled={state.vodka <= 0 || state.visitor_actions_left <= 0}
                    className="soviet-action-item"
                    onClick={() => {
                      engine.applyTactic('bribe');
                      onRefresh();
                    }}
                  >
                    <span style={{ fontSize: 13 }}>Угостить водкой ({state.vodka})</span>
                  </button>
                  <button
                    type="button"
                    disabled={state.gifts.length === 0 || state.visitor_actions_left <= 0}
                    className="soviet-action-item"
                    onClick={() => {
                      engine.applyTactic('gift');
                      onRefresh();
                    }}
                  >
                    <span style={{ fontSize: 13 }}>Вручить подарок ({state.gifts.length})</span>
                  </button>
                  {visitor.gender === 'F' && (
                    <button
                      type="button"
                      disabled={state.visitor_actions_left <= 0}
                      className="soviet-action-item"
                      onClick={() => {
                        engine.applyTactic('flirt');
                        onRefresh();
                      }}
                    >
                      <span style={{ fontSize: 13 }}>Оказать знак внимания</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={state.visitor_actions_left <= 0}
                    className="soviet-action-item"
                    onClick={() => {
                      engine.applyTactic('force');
                      onRefresh();
                    }}
                  >
                    <span style={{ fontSize: 13 }}>Припугнуть статьёй</span>
                  </button>
                  <button
                    type="button"
                    disabled={discoveredClues.length === 0 || state.visitor_actions_left <= 0}
                    className="soviet-action-item"
                    onClick={() => openPicker('blackmail')}
                  >
                    <span style={{ fontSize: 13 }}>Шантаж уликой ({discoveredClues.length})</span>
                  </button>
                  <button
                    type="button"
                    disabled={state.visitor_actions_left <= 0}
                    className="soviet-action-item"
                    onClick={() => {
                      engine.applyTactic('bluff');
                      onRefresh();
                    }}
                  >
                    <span style={{ fontSize: 13 }}>Взять на блеф</span>
                  </button>
                  <button
                    type="button"
                    className="soviet-action-item danger"
                    style={{ gridColumn: '1 / -1', justifyContent: 'center', fontWeight: 700, fontSize: 13.5 }}
                    onClick={() => {
                      engine.sendVisitorToKpz();
                      onRefresh();
                    }}
                  >
                    Задержать в КПЗ до утра
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* VIEW MODE B: DESK SCENE */}
      {lookingAtDesk && (
        <div style={{ position: 'absolute', inset: 0 }}>
          <img
            src={assetUrl(`assets/${DESK_LAYOUT.desk.file}`)}
            alt="Стол дежурного"
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
          />

          {(['map', 'book', 'gun', 'phone'] as const).map((propKey) => {
            const p = DESK_LAYOUT[propKey];
            const isHovered = hoveredProp === propKey;
            const isGunDrawn = propKey === 'gun' && state.revolver_drawn;
            return (
              <button
                key={propKey}
                type="button"
                title={p.label}
                onMouseEnter={() => setHoveredProp(propKey)}
                onMouseLeave={() => setHoveredProp((h) => (h === propKey ? '' : h))}
                onClick={() => {
                  setHoveredProp(propKey);
                  engine.onDeskPropClicked(propKey);
                  onRefresh();
                }}
                style={{
                  position: 'absolute',
                  left: p.x,
                  top: 720 - p.y,
                  transform: `translate(-50%, -50%) scale(${p.scale * (isHovered ? 1.05 : 1)})`,
                  zIndex: p.z_index,
                  background: 'transparent',
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  filter: isGunDrawn
                    ? 'drop-shadow(0 0 16px #9E221C)'
                    : isHovered
                      ? 'drop-shadow(0 0 14px #E8B254)'
                      : 'drop-shadow(0 8px 12px rgba(0,0,0,0.65))',
                  transition: 'transform 0.12s ease, filter 0.12s ease',
                }}
              >
                <img src={assetUrl(`assets/${p.file}`)} alt={p.label} style={{ display: 'block' }} />
              </button>
            );
          })}

          {/* Bullet cartridge badge placed cleanly on open desk wood below revolver */}
          <button
            type="button"
            className="soviet-bakelite"
            onMouseEnter={() => setHoveredProp('ammo')}
            onMouseLeave={() => setHoveredProp('')}
            onClick={() => engine.onDeskPropClicked('bullet')}
            style={{
              position: 'absolute',
              left: 530,
              top: 720 - 110,
              transform: 'translate(-50%, -50%)',
              padding: '6px 12px',
              color: '#E8B254',
              cursor: 'pointer',
              zIndex: 5,
            }}
          >
            <span className="font-mono" style={{ fontSize: 13, fontWeight: 700 }}>
              7.62×38: {state.bullets} патр.
            </span>
          </button>

          {/* Anonymous note slip on desk */}
          {state.active_note && (
            <button
              type="button"
              className="soviet-paper"
              onMouseEnter={() => setHoveredProp('note')}
              onMouseLeave={() => setHoveredProp('')}
              onClick={() => engine.onDeskPropClicked('note')}
              style={{
                position: 'absolute',
                left: 650,
                top: 720 - 525,
                transform: 'translate(-50%, -50%) rotate(-5deg)',
                padding: '8px 14px',
                cursor: 'pointer',
                zIndex: 6,
                border: '1.5px solid #9E221C',
              }}
            >
              <span className="font-hand" style={{ fontSize: 18, color: '#7A201B' }}>
                Анонимная записка...
              </span>
            </button>
          )}

          {/* Compact bottom touch-friendly prop dock (helpful on Android/touch & keyboard hints) */}
          <div
            className="soviet-ledger"
            style={{
              position: 'absolute',
              left: 20,
              bottom: 16,
              padding: '7px 11px',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              zIndex: 28,
            }}
          >
            <button
              type="button"
              className="soviet-btn soviet-btn-paper-dark"
              style={{ fontSize: 13, padding: '5px 11px' }}
              onClick={() => {
                engine.onDeskPropClicked('book');
                onRefresh();
              }}
            >
              Журнал [N]
            </button>
            <button
              type="button"
              className="soviet-btn soviet-btn-paper-dark"
              style={{ fontSize: 13, padding: '5px 11px' }}
              onClick={() => {
                engine.onDeskPropClicked('map');
                onRefresh();
              }}
            >
              Карта [M]
            </button>
            <button
              type="button"
              className="soviet-btn soviet-btn-baize"
              style={{ fontSize: 13, padding: '5px 11px' }}
              onClick={() => {
                engine.onDeskPropClicked('phone');
                onRefresh();
              }}
            >
              Коммутатор [T]
            </button>
            <button
              type="button"
              className={`soviet-btn ${state.revolver_drawn ? 'soviet-btn-red' : 'soviet-btn-bakelite'}`}
              style={{ fontSize: 13, padding: '5px 11px' }}
              onClick={() => {
                engine.onDeskPropClicked('gun');
                onRefresh();
              }}
            >
              {state.revolver_drawn ? 'Убрать Наган' : 'Достать Наган'}
            </button>
          </div>

          {/* Hovered prop tooltip */}
          {hoveredProp && (
            <div
              className="soviet-ledger"
              style={{
                position: 'absolute',
                bottom: 18,
                right: drawerOpen ? 450 : 60,
                padding: '7px 14px',
                fontSize: 13.5,
                zIndex: 30,
              }}
            >
              {hoveredProp === 'ammo'
                ? `Боекомплект табельного нагана (${state.bullets} патр.)`
                : hoveredProp === 'note'
                  ? 'Прочесть анонимную записку'
                  : DESK_LAYOUT[hoveredProp]?.label}
            </div>
          )}

          <EvidenceDrawer
            state={state}
            open={drawerOpen}
            onToggle={() => setDrawerOpen((o) => !o)}
            onAfterOpen={onRefresh}
          />
        </div>
      )}

      {/* Picker Modal */}
      {pickerMode !== 'none' && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundColor: 'rgba(13, 11, 9, 0.82)',
            zIndex: 58,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
          onClick={() => setPickerMode('none')}
        >
          <div
            className="soviet-paper"
            style={{ width: 860, height: 500, padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1.5px solid #8C744A', paddingBottom: 8 }}>
              <span className="font-poster" style={{ fontSize: 18, color: '#7A201B' }}>
                {pickerMode === 'show_clue'
                  ? 'ПРЕДЪЯВИТЬ ИЛИ ПЕРЕДАТЬ УЛИКУ'
                  : pickerMode === 'show_lead'
                    ? 'РАЗОБРАТЬ ЗАЦЕПКУ С ПОСЕТИТЕЛЕМ'
                    : pickerMode === 'blackmail'
                      ? 'ВЫБЕРИТЕ КОМПРОМАТ ДЛЯ ШАНТАЖА'
                      : 'ПРЕДЪЯВИТЬ ЗАПИСЬ ИЗ ЖУРНАЛА ФАКТОВ'}
              </span>
              <button type="button" className="soviet-btn soviet-btn-red" onClick={() => setPickerMode('none')}>
                ОТМЕНА [ESC]
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: 14, flex: 1, minHeight: 0 }}>
              <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {pickerPageItems.length === 0 ? (
                    <div style={{ fontSize: 14, color: '#3A2F24', fontStyle: 'italic' }}>Нет доступных материалов.</div>
                  ) : (
                    pickerPageItems.map((item) => (
                      <div
                        key={item.id}
                        className={`soviet-action-item ${hoveredPickerItem?.id === item.id ? 'selected' : ''}`}
                        style={{ padding: '7px 10px' }}
                        onMouseEnter={() => setPickerHoverId(item.id)}
                        onClick={() => {
                          if (pickerMode === 'show_clue') {
                            engine.showOrGiveClue(item.id, false);
                            setPickerMode('none');
                            onRefresh();
                          } else if (pickerMode === 'blackmail') {
                            engine.applyTactic('blackmail', item.id);
                            setPickerMode('none');
                            onRefresh();
                          } else if (pickerMode === 'show_lead') {
                            engine.presentLead(item.id);
                            setPickerMode('none');
                            onRefresh();
                          } else if (pickerMode === 'confront') {
                            engine.confrontWithFact(item.id);
                            setPickerMode('none');
                            onRefresh();
                          }
                        }}
                      >
                        <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                          <strong style={{ fontSize: 14 }}>{item.title}</strong>
                          <span style={{ fontSize: 12.5, color: '#3A2F24', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {item.subtitle}
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                          {item.badge && (
                            <span className="font-mono" style={{ fontSize: 11.5, color: '#7A201B', fontWeight: 700 }}>
                              [{item.badge}]
                            </span>
                          )}
                          {pickerMode === 'show_clue' && (
                            <button
                              type="button"
                              className="soviet-btn soviet-btn-baize"
                              style={{ fontSize: 12, padding: '3px 8px' }}
                              onClick={(e) => {
                                e.stopPropagation();
                                engine.showOrGiveClue(item.id, true);
                                setPickerMode('none');
                                onRefresh();
                              }}
                            >
                              Передать
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {pickerItems.length > 6 && (
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="soviet-btn soviet-btn-paper-dark"
                      disabled={pickerPage === 0}
                      onClick={() => setPickerPage((p) => Math.max(0, p - 1))}
                    >
                      &lt;&lt; Пред.
                    </button>
                    <button
                      type="button"
                      className="soviet-btn soviet-btn-paper-dark"
                      disabled={(pickerPage + 1) * 6 >= pickerItems.length}
                      onClick={() => setPickerPage((p) => p + 1)}
                    >
                      След. &gt;&gt;
                    </button>
                  </div>
                )}
              </div>

              {/* Preview Box */}
              <div style={{ padding: 12, background: 'rgba(216,199,148,0.55)', border: '1px solid #C6B486', overflowY: 'auto' }}>
                {hoveredPickerItem ? (
                  <>
                    <div className="font-header" style={{ fontSize: 16, color: '#7A201B' }}>
                      {hoveredPickerItem.title}
                    </div>
                    <div className="font-body" style={{ fontSize: 14, marginTop: 8, lineHeight: 1.48 }}>
                      {hoveredPickerItem.subtitle}
                    </div>
                    <div className="font-body" style={{ fontSize: 13.5, marginTop: 10, color: '#3A2F24', fontStyle: 'italic' }}>
                      {hoveredPickerItem.detail}
                    </div>
                    {pickerMode === 'show_clue' && (
                      <div className="font-mono" style={{ fontSize: 12, marginTop: 12, color: '#24402F', lineHeight: 1.4 }}>
                        Клик по строке — предъявить (или проверить у профильного специалиста: генетик, фельдшер, библиотекарь). Кнопка «Передать» — отдать насовсем ради рычага в Совете.
                      </div>
                    )}
                  </>
                ) : (
                  <div style={{ fontSize: 14, color: '#3A2F24' }}>Наведите на запись для просмотра подробностей.</div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Overlays */}
      {activeOverlay === 'phone' && (
        <PhoneOverlay
          engine={engine}
          state={state}
          onClose={() => setActiveOverlay('none')}
          onAfterAction={onRefresh}
        />
      )}
      {activeOverlay === 'notebook' && (
        <NotebookOverlay
          engine={engine}
          state={state}
          initialTab={notebookTab}
          onClose={() => {
            setActiveOverlay('none');
            setNotebookTab('dossier');
          }}
          onAfterAction={onRefresh}
        />
      )}
      {activeOverlay === 'map' && (
        <MapOverlay
          state={state}
          onClose={() => setActiveOverlay('none')}
          onChanged={onRefresh}
        />
      )}
      {activeOverlay === 'note' && state.active_note && (
        <NoteOverlay
          note={state.active_note}
          onClose={() => setActiveOverlay('none')}
        />
      )}

      {/* Muzzle Flash */}
      {muzzleFlash && (
        <div
          className="muzzle-flash-anim"
          style={{
            position: 'absolute',
            inset: 0,
            backgroundColor: '#FFE8B0',
            pointerEvents: 'none',
            zIndex: 85,
          }}
        />
      )}

      <InkStampOverlay text={stampState.text} positive={stampState.positive} triggerKey={stampState.key} />
    </div>
  );
};
