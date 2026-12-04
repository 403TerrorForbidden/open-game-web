import React, { useMemo, useState } from 'react';
import { soundEngine } from '../../game/audio';
import { canBeHiredAsKiller } from '../../game/characterHelpers';
import { GameEngine } from '../../game/controllers/GameEngine';
import { GAME_CONFIG } from '../../game/data/configs';
import { EVENING_STAGE_NOTES } from '../../game/data/roster';
import { findContradictionPairsForChar, getRaidAllies, isRaidReady } from '../../game/rules';
import type { Character, GameState } from '../../game/types';
import { AudioMuteButton, TearOffCalendar } from '../components/Primitives';
import { RadioSwitchboardOverlay } from '../overlays/RadioSwitchboardOverlay';

interface EveningViewProps {
  engine: GameEngine;
  state: GameState;
  onRefresh: () => void;
  onOpenHayloft: (targetId: string, sceneText: string) => void;
}

export const EveningView: React.FC<EveningViewProps> = ({
  engine,
  state,
  onRefresh,
  onOpenHayloft,
}) => {
  const chars = useMemo(() => Object.values(state.characters), [state.characters]);
  const [selectedId, setSelectedId] = useState<string>(chars[0]?.char_id ?? 'chairman');
  const [radioOpen, setRadioOpen] = useState(false);
  const [confirmRaid, setConfirmRaid] = useState(false);
  const [toast, setToast] = useState<string>('');

  const stage =
    state.ritual_progress <= GAME_CONFIG.ritual_stages.stage_1_max
      ? 1
      : state.ritual_progress <= GAME_CONFIG.ritual_stages.stage_2_max
        ? 2
        : state.ritual_progress <= GAME_CONFIG.ritual_stages.stage_3_max
          ? 3
          : 4;

  const selected: Character | undefined = state.characters[selectedId];
  const [raidOk, raidReason] = useMemo(() => isRaidReady(state), [state]);
  const allies = useMemo(() => getRaidAllies(state), [state]);
  const ammoCost = engine.getAmmoCost();

  const canHayloft = Boolean(
    selected &&
      selected.alive &&
      !selected.exiled &&
      !selected.in_kpz &&
      selected.gender === 'F' &&
      selected.flirt_count >= 3 &&
      selected.player_relation >= 60 &&
      !state.hayloft_visited_tonight,
  );

  const handleBuy = (item: string) => {
    soundEngine.play('paper');
    const [, msg] = engine.buyInShopDetailed(item);
    setToast(msg);
    onRefresh();
  };

  const handleHayloft = () => {
    if (!selected) return;
    const text = engine.goToHayloft(selected.char_id);
    if (text) {
      soundEngine.play('paper');
      onRefresh();
      onOpenHayloft(selected.char_id, text);
    } else {
      setToast('Пока рано или уже навещали сегодня вечером.');
    }
  };

  const handlePsychoKill = () => {
    if (!selected) return;
    const [, msg] = engine.hirePsychoKiller(selected.char_id);
    soundEngine.play('cock');
    setToast(msg);
    onRefresh();
  };

  const handleStartRaid = () => {
    if (!raidOk) {
      setToast(raidReason);
      return;
    }
    if ((state.bullets === 0 || allies.length === 0) && !confirmRaid) {
      setConfirmRaid(true);
      setToast('ОПАСНОСТЬ: не хватает патронов или союзников! Нажмите ещё раз, чтобы всё равно выйти в рейд.');
      return;
    }
    soundEngine.play('cock');
    engine.startInteractiveRaid();
    onRefresh();
  };

  const vet = state.detectives.veteran;
  const rookie = state.detectives.rookie;

  const formatOrd = (label: string, ordMap: Record<number, { action: string; target_id: string }> | undefined, alive: boolean) => {
    if (!alive) return `${label}: выбыл`;
    if (!ordMap) return `${label}: ждёт приказа`;
    const entries = Object.entries(ordMap);
    if (entries.length === 0) return `${label}: без задания`;
    const [h, o] = entries[0];
    const tName = state.characters[o.target_id]?.name ?? o.target_id;
    return `${label}: ${h}-я пол. · ${o.action === 'search' ? 'Обыск' : 'Слежка'} (${tName})`;
  };

  return (
    <div
      className="soviet-lamp-bg"
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        padding: '18px 30px 20px',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      {/* Top Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <TearOffCalendar day={state.day} />
          <div>
            <div className="font-poster" style={{ fontSize: 25, color: '#EAE0B8' }}>
              ВЕЧЕРНЕЕ ПЛАНИРОВАНИЕ · ДЕЖУРНАЯ ЧАСТЬ
            </div>
            <div className="font-mono" style={{ fontSize: 13, color: '#E8B254', marginTop: 3 }}>
              ДЕНЬ {state.day}/{state.max_days} · АКТ {state.act} · ВОДКА: {state.vodka} · ПАТРОНЫ: {state.bullets} · ПОДАРКИ: {state.gifts.length} · РИТУАЛ: {state.ritual_progress}%
            </div>
            <div
              className="font-body"
              style={{
                marginTop: 5,
                padding: '4px 10px',
                backgroundColor: stage >= 3 ? 'rgba(142,29,24,0.45)' : 'rgba(36,64,47,0.4)',
                borderLeft: `3px solid ${stage >= 3 ? '#E8B254' : '#8AD694'}`,
                color: '#EAE0B8',
                fontSize: 14,
              }}
            >
              {EVENING_STAGE_NOTES[stage]}
            </div>
          </div>
        </div>
        <AudioMuteButton />
      </div>

      {toast && (
        <div className="soviet-paper" style={{ padding: '6px 14px', border: '1.5px solid #B68934', fontSize: 13, fontWeight: 700 }}>
          {toast}
        </div>
      )}

      {/* Main 3-column grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '340px 1fr 315px', gap: 16, flex: 1, minHeight: 0 }}>
        {/* Left: Resident Roster */}
        <div className="soviet-paper" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8, minHeight: 0 }}>
          <div className="font-header" style={{ fontSize: 16, borderBottom: '1.5px solid #8C744A', paddingBottom: 4 }}>
            СПИСОК ЖИТЕЛЕЙ «ЗАРИ-12»
          </div>
          <div className="soviet-scroll" style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 5, paddingRight: 4 }}>
            {chars.map((c) => {
              const active = c.char_id === selectedId;
              const hayloftReady =
                c.alive && !c.exiled && !c.in_kpz && c.gender === 'F' && c.flirt_count >= 3 && c.player_relation >= 60;
              const killerReady = canBeHiredAsKiller(c);
              const hasContra = findContradictionPairsForChar(state.facts, c.char_id, state.characters).length > 0;
              return (
                <button
                  key={c.char_id}
                  type="button"
                  className={`soviet-action-item ${active ? 'selected' : ''}`}
                  onClick={() => {
                    soundEngine.play('paper');
                    setSelectedId(c.char_id);
                    setConfirmRaid(false);
                  }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                    <span className="font-header" style={{ fontSize: 15 }}>{c.name}</span>
                    <span className="font-mono" style={{ fontSize: 12, color: '#3A2F24' }}>{c.profession}</span>
                  </div>
                  <div style={{ display: 'flex', gap: 3, flexShrink: 0 }}>
                    {c.has_key && <span className="font-mono" style={{ fontSize: 11.5, color: '#24402F', fontWeight: 700 }}>[КЛ]</span>}
                    {c.in_kpz && <span className="font-mono" style={{ fontSize: 11.5, color: '#7A201B', fontWeight: 700 }}>[КПЗ]</span>}
                    {hayloftReady && <span className="font-mono" style={{ fontSize: 11.5, color: '#B68934', fontWeight: 700 }}>[СЕН]</span>}
                    {killerReady && <span className="font-mono" style={{ fontSize: 11.5, color: '#9E221C', fontWeight: 700 }}>[СВЯЗЬ]</span>}
                    {hasContra && <span className="font-mono" style={{ fontSize: 11.5, color: '#9E221C', fontWeight: 700 }}>[!]</span>}
                    {(!c.alive || c.exiled) && <span className="font-mono" style={{ fontSize: 11.5, color: '#5A4D3B', fontWeight: 700 }}>[Х]</span>}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Center: Baize Operations Console */}
        <div className="soviet-baize" style={{ padding: 16, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ borderBottom: '1px solid rgba(182, 137, 52, 0.45)', paddingBottom: 8 }}>
              <div className="font-poster" style={{ fontSize: 19, color: '#E8B254' }}>
                {selected ? `${selected.name} · ${selected.house_label}` : 'ВЫБЕРИТЕ ЖИТЕЛЯ'}
              </div>
              {selected && (
                <div className="font-mono" style={{ fontSize: 12.5, color: '#EAE0B8', marginTop: 3 }}>
                  Сектор (луч {selected.house_ray}) · Отношение: {selected.player_relation} · Ключ от избы: {selected.has_key ? 'есть' : 'нет'}
                </div>
              )}
            </div>

            {/* Active Detective Radio Orders Summary */}
            <div className="soviet-vfd" style={{ padding: 10, fontSize: 13.5, lineHeight: 1.55 }}>
              <div>{formatOrd(vet?.name ?? 'Ветеран Илья', vet?.orders, Boolean(vet?.alive))}</div>
              <div>{formatOrd(rookie?.name ?? 'Стажёр Петя', rookie?.orders, Boolean(rookie?.alive))}</div>
            </div>

            <button
              type="button"
              className="soviet-btn soviet-btn-paper"
              style={{ width: '100%', padding: '11px 14px', fontSize: 15 }}
              onClick={() => {
                soundEngine.play('radio_static');
                setRadioOpen(true);
              }}
            >
              Радиостанция «Лён-В» (наряды на обыск / слежку)
            </button>

            <div style={{ display: 'grid', gridTemplateColumns: state.psycho_contact_unlocked ? '1fr 1fr' : '1fr', gap: 10 }}>
              <button
                type="button"
                disabled={!canHayloft}
                className="soviet-btn soviet-btn-paper-dark"
                style={{ padding: '10px 12px', fontSize: 13 }}
                onClick={handleHayloft}
              >
                {state.hayloft_visited_tonight ? 'Сеновал: уже побывали' : 'На сеновал (доверие)'}
              </button>

              {state.psycho_contact_unlocked && (
                <button
                  type="button"
                  disabled={!selected || !selected.alive || selected.exiled || state.vodka <= 0}
                  className="soviet-btn soviet-btn-red"
                  style={{ padding: '10px 12px', fontSize: 13 }}
                  onClick={handlePsychoKill}
                >
                  Тайное поручение (1 водка)
                </button>
              )}
            </div>
          </div>

          {/* Raid Launch Box */}
          <div style={{ padding: 12, background: 'rgba(13, 11, 9, 0.35)', border: '1px solid #B68934', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="font-mono" style={{ fontSize: 12.5, color: raidOk ? '#8AD694' : '#EAE0B8', lineHeight: 1.4 }}>
              {raidReason}
            </div>
            <button
              type="button"
              className={`soviet-btn ${raidOk ? 'soviet-btn-red' : 'soviet-btn-bakelite'}`}
              style={{ width: '100%', padding: '11px 14px', fontSize: 15 }}
              onClick={handleStartRaid}
            >
              {confirmRaid ? 'ПОДТВЕРДИТЬ ШТУРМ БЕЗ ПРИПАСОВ >>' : 'Начать ночной рейд на просеку'}
            </button>
          </div>
        </div>

        {/* Right: Village Shop (Сельпо) & Sleep */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="soviet-paper soviet-paper-ruled" style={{ flex: 1, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="font-header" style={{ fontSize: 16.5, color: '#7A201B', borderBottom: '1.5px solid #8C744A', paddingBottom: 4 }}>
              ЛАВКА СЕЛЬПО «ПОД ПРИЛАВКОМ»
            </div>
            <div className="font-mono" style={{ fontSize: 12.5, color: '#3A2F24', fontWeight: 700 }}>
              Обмен на казённую водку (в наличии: {state.vodka} бут.):
            </div>

            <button
              type="button"
              disabled={state.vodka <= 0}
              className="soviet-btn soviet-btn-paper-dark"
              style={{ width: '100%', padding: '9px 10px', justifyContent: 'space-between', fontSize: 14 }}
              onClick={() => handleBuy('Книга')}
            >
              <span>Редкая книга (подарок)</span>
              <span className="font-mono">1 бут.</span>
            </button>

            <button
              type="button"
              disabled={state.vodka <= 0}
              className="soviet-btn soviet-btn-paper-dark"
              style={{ width: '100%', padding: '9px 10px', justifyContent: 'space-between', fontSize: 14 }}
              onClick={() => handleBuy('Тушёнка')}
            >
              <span>Банка тушёнки (подарок)</span>
              <span className="font-mono">1 бут.</span>
            </button>

            <button
              type="button"
              disabled={state.ammo_bought_tonight || state.vodka < ammoCost}
              className="soviet-btn soviet-btn-red"
              style={{ width: '100%', padding: '9px 10px', justifyContent: 'space-between', fontSize: 14 }}
              onClick={() => handleBuy('Патроны')}
            >
              <span>{state.ammo_bought_tonight ? 'Патрон уже куплен' : 'Патрон 7.62 к нагану (+1)'}</span>
              <span className="font-mono">{ammoCost} бут.</span>
            </button>

            <div className="font-body" style={{ fontSize: 13.5, color: '#3A2F24', marginTop: 'auto', lineHeight: 1.45 }}>
              Подарки поднимают доверие у окошка. Патроны решают исход ночного рейда.
            </div>
          </div>

          <button
            type="button"
            className="soviet-btn soviet-btn-baize"
            style={{ width: '100%', padding: '14px 16px', fontSize: 15 }}
            onClick={() => {
              soundEngine.play('bell');
              engine.runNightAndNextMorning();
              onRefresh();
            }}
          >
            Завершить вечер и начать ночь &gt;&gt;
          </button>
        </div>
      </div>

      {radioOpen && (
        <RadioSwitchboardOverlay
          engine={engine}
          state={state}
          onClose={() => setRadioOpen(false)}
          onAfterAction={onRefresh}
        />
      )}
    </div>
  );
};
