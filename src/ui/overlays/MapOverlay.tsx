import React, { useMemo, useState } from 'react';
import { soundEngine } from '../../game/audio';
import { VILLAGE_MAP, type MapObjectDef } from '../../game/data/configs';
import { assetUrl } from '../../game/utils/assetUrl';
import { saveGame } from '../../game/storage';
import type { GameState } from '../../game/types';

interface MapOverlayProps {
  state: GameState;
  onClose: () => void;
  onChanged: () => void;
}

export const MapOverlay: React.FC<MapOverlayProps> = ({ state, onClose, onChanged }) => {
  const [hoveredObj, setHoveredObj] = useState<MapObjectDef | null>(null);
  const [linkMode, setLinkMode] = useState(false);
  const [linkFrom, setLinkFrom] = useState<string | null>(null);

  const objectByLabel = useMemo(() => {
    const map: Record<string, MapObjectDef> = {};
    for (const o of VILLAGE_MAP.objects) map[o.label] = o;
    return map;
  }, []);

  const findResidentForPin = (o: MapObjectDef) => {
    if (!o.resident) return null;
    return Object.values(state.characters).find((c) => c.name === o.resident) ?? null;
  };

  const getPinColor = (o: MapObjectDef): string => {
    if (o.type === 'station') return '#2B5B84';
    const ch = findResidentForPin(o);
    if (ch) {
      if (!ch.alive || ch.exiled) return '#665E57';
      if (state.proven_cult_ids.includes(ch.char_id) || ch.player_tag === 'cult') return '#9E221C';
      if (ch.player_tag === 'suspect') return '#E8B254';
      if (ch.player_tag === 'cleared' || ch.cleared_by_alibi) return '#2F553E';
    }
    if (o.group === 'cult') return '#7A201B';
    if (o.group === 'moonshiners') return '#B68934';
    if (o.group === 'intelligentsia') return '#3A6B5C';
    return '#D8C794';
  };

  const handlePinClick = (o: MapObjectDef) => {
    setHoveredObj(o);
    if (!linkMode) {
      soundEngine.play('paper');
      return;
    }
    if (!linkFrom) {
      soundEngine.play('paper');
      setLinkFrom(o.label);
      return;
    }
    if (linkFrom === o.label) {
      setLinkFrom(null);
      return;
    }
    const exists = state.manual_map_links.some(
      ([a, b]) => (a === linkFrom && b === o.label) || (a === o.label && b === linkFrom),
    );
    if (!exists) {
      state.manual_map_links.push([linkFrom, o.label]);
      saveGame(state, 1);
      soundEngine.play('stamp');
      onChanged();
    }
    setLinkFrom(null);
  };

  const removeLink = (idx: number) => {
    state.manual_map_links.splice(idx, 1);
    saveGame(state, 1);
    soundEngine.play('paper');
    onChanged();
  };

  const cx = VILLAGE_MAP.cx;
  const cyCss = 720 - VILLAGE_MAP.cy;

  // Compute representative endpoints for the 3 sector rays
  const rayEndpoints: Record<number, { x: number; y: number }> = {
    1: { x: 160, y: 720 - 540 },
    2: { x: 780, y: 720 - 545 },
    3: { x: 525, y: 720 - 90 },
  };

  const hoveredChar = hoveredObj ? findResidentForPin(hoveredObj) : null;

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 60,
        backgroundColor: 'rgba(10, 8, 6, 0.88)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
      onClick={onClose}
    >
      <div
        style={{
          position: 'relative',
          width: 1280,
          height: 720,
          overflow: 'hidden',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <img
          src={assetUrl('assets/desk_ready/map_final.png')}
          alt="Топографическая карта совхоза Заря-12"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            backgroundColor: '#161310',
          }}
        />

        {/* SVG overlay for sector rays, cult highlight & manual thread links */}
        <svg
          width={1280}
          height={720}
          viewBox="0 0 1280 720"
          style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
        >
          {[1, 2, 3].map((r) => {
            const end = rayEndpoints[r];
            const isCultRay = state.known_cult_site_ray === r;
            const isPatrolRay = state.patrol_boost_ray === r;
            return (
              <line
                key={r}
                x1={cx}
                y1={cyCss}
                x2={end.x}
                y2={end.y}
                stroke={isCultRay ? '#9E221C' : isPatrolRay ? '#8AD694' : 'rgba(182, 137, 52, 0.35)'}
                strokeWidth={isCultRay ? 3.5 : 1.5}
                strokeDasharray={isCultRay ? '8 5' : '4 4'}
              />
            );
          })}

          {state.known_cult_site_ray > 0 &&
            VILLAGE_MAP.objects
              .filter((o) => o.group === 'cult' && o.ray === state.known_cult_site_ray)
              .map((o) => (
                <circle
                  key={`cult-ring-${o.label}`}
                  cx={o.x}
                  cy={720 - o.y}
                  r={22}
                  fill="rgba(158, 34, 28, 0.22)"
                  stroke="#9E221C"
                  strokeWidth={2.5}
                  strokeDasharray="4 3"
                />
              ))}

          {state.manual_map_links.map(([aLbl, bLbl], idx) => {
            const oa = objectByLabel[aLbl];
            const ob = objectByLabel[bLbl];
            if (!oa || !ob) return null;
            return (
              <line
                key={`${aLbl}-${bLbl}-${idx}`}
                x1={oa.x}
                y1={720 - oa.y}
                x2={ob.x}
                y2={720 - ob.y}
                stroke="#9E221C"
                strokeWidth={2.4}
                strokeOpacity={0.85}
                style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
                onClick={() => removeLink(idx)}
              />
            );
          })}
        </svg>

        {/* Map pins */}
        {VILLAGE_MAP.objects.map((o) => {
          const pinColor = getPinColor(o);
          const isStart = linkFrom === o.label;
          const isHovered = hoveredObj?.label === o.label;
          return (
            <button
              key={o.label}
              type="button"
              onMouseEnter={() => setHoveredObj(o)}
              onMouseLeave={() => setHoveredObj((prev) => (prev?.label === o.label ? null : prev))}
              onClick={() => handlePinClick(o)}
              style={{
                position: 'absolute',
                left: o.x,
                top: 720 - o.y,
                transform: 'translate(-50%, -50%)',
                width: isHovered || isStart ? 20 : 15,
                height: isHovered || isStart ? 20 : 15,
                borderRadius: '50%',
                backgroundColor: pinColor,
                border: `2.5px solid ${isStart ? '#8AD694' : '#EAE0B8'}`,
                boxShadow: '0 2px 8px rgba(0,0,0,0.85)',
                cursor: linkMode ? 'crosshair' : 'pointer',
                transition: 'width 0.1s ease, height 0.1s ease',
              }}
              aria-label={o.label}
            />
          );
        })}

        {/* Top Header */}
        <div
          className="soviet-ledger"
          style={{
            position: 'absolute',
            top: 12,
            left: 16,
            right: 16,
            padding: '8px 14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <span className="font-poster" style={{ fontSize: 16, color: '#E8B254' }}>
              {state.known_cult_site_ray > 0
                ? `ОЧАГ ОБРЯДА ВЫЧИСЛЕН: ЛУЧ ${state.known_cult_site_ray}`
                : 'ТОПОГРАФИЧЕСКАЯ СХЕМА СОВХОЗА «ЗАРЯ-12»'}
            </span>
            {state.patrol_boost_ray > 0 && (
              <span className="font-mono" style={{ fontSize: 12.5, color: '#8AD694' }}>
                ДОЗОР УСИЛЕН: ЛУЧ {state.patrol_boost_ray}
              </span>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className={`soviet-btn ${linkMode ? 'soviet-btn-baize' : 'soviet-btn-bakelite'}`}
              style={{ fontSize: 13 }}
              onClick={() => {
                setLinkMode((v) => !v);
                setLinkFrom(null);
              }}
            >
              СВЯЗИ ДЕЛА: {linkMode ? 'ВКЛ' : 'ВЫКЛ'}
            </button>
            <button type="button" className="soviet-btn soviet-btn-red" onClick={onClose}>
              ЗАКРЫТЬ [ESC]
            </button>
          </div>
        </div>

        {/* Manual Links Quick List if any */}
        {state.manual_map_links.length > 0 && (
          <div
            className="soviet-paper"
            style={{
              position: 'absolute',
              left: 16,
              bottom: 16,
              maxWidth: 340,
              padding: '8px 10px',
              fontSize: 11,
            }}
          >
            <div className="font-header" style={{ fontSize: 13.5, marginBottom: 5 }}>
              НИТИ СЛЕДСТВИЯ (НАЖМИТЕ ДЛЯ СНЯТИЯ):
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              {state.manual_map_links.map(([a, b], i) => (
                <button
                  key={`${a}-${b}-${i}`}
                  type="button"
                  className="soviet-btn soviet-btn-paper-dark"
                  style={{ fontSize: 12, padding: '3px 7px' }}
                  onClick={() => removeLink(i)}
                >
                  {a} — {b} ×
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Hover Info Card */}
        {hoveredObj && (
          <div
            className="soviet-paper"
            style={{
              position: 'absolute',
              right: 16,
              bottom: 16,
              width: 360,
              padding: 13,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="font-poster" style={{ fontSize: 16 }}>
                {hoveredObj.label}
              </span>
              <span className="font-mono" style={{ fontSize: 12.5, color: '#7A201B', fontWeight: 700 }}>
                ЛУЧ {hoveredObj.ray}
              </span>
            </div>
            {hoveredObj.resident && (
              <div className="font-header" style={{ fontSize: 14.5, color: '#24402F', marginTop: 2 }}>
                {hoveredObj.resident}
                {hoveredChar && !hoveredChar.alive && ' (ПОГИБ)'}
                {hoveredChar && hoveredChar.exiled && ' (ИЗГНАН)'}
                {hoveredChar && hoveredChar.in_kpz && ' (КПЗ)'}
              </div>
            )}
            <div className="font-body" style={{ fontSize: 13.5, marginTop: 6, color: '#1C1611', lineHeight: 1.44 }}>
              {hoveredObj.desc}
            </div>
            {linkMode && (
              <div className="font-mono" style={{ fontSize: 12, color: '#7A201B', marginTop: 6, fontWeight: 700 }}>
                {linkFrom
                  ? `Нажмите, чтобы провести нить от «${linkFrom}»`
                  : 'Нажмите на метку, чтобы начать нить связи'}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
