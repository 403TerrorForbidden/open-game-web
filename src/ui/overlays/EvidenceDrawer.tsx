import React, { useEffect, useMemo, useState } from 'react';
import { soundEngine } from '../../game/audio';
import { getClueImagePath } from '../../game/data/configs';
import { saveGame } from '../../game/storage';
import type { Clue, GameState } from '../../game/types';

interface EvidenceDrawerProps {
  state: GameState;
  open: boolean;
  onToggle: () => void;
  onAfterOpen: () => void;
}

export const EvidenceDrawer: React.FC<EvidenceDrawerProps> = ({
  state,
  open,
  onToggle,
  onAfterOpen,
}) => {
  const clues = useMemo(
    () => Object.values(state.clues).filter((c) => c.discovered_by_player),
    [state.clues],
  );
  const [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState<string>('');

  useEffect(() => {
    if (open && state.unseen_clues_count > 0) {
      state.unseen_clues_count = 0;
      saveGame(state, 1);
      onAfterOpen();
    }
  }, [open, state, onAfterOpen]);

  const pageClues = clues.slice(page * 6, page * 6 + 6);
  const selected: Clue | undefined =
    clues.find((c) => c.clue_id === selectedId) ?? pageClues[0] ?? clues[0];

  return (
    <div
      style={{
        position: 'absolute',
        top: 56,
        right: 0,
        bottom: 18,
        width: open ? 430 : 0,
        zIndex: 42,
        transition: 'width 0.22s ease',
        pointerEvents: 'none',
      }}
    >
      {/* Protruding wood handle tab */}
      <button
        type="button"
        onClick={() => {
          soundEngine.play('drawer');
          onToggle();
        }}
        style={{
          position: 'absolute',
          left: -40,
          top: 90,
          width: 40,
          height: 170,
          backgroundColor: '#3E2D1E',
          border: '2px solid #8C744A',
          borderRight: 'none',
          color: '#EAE0B8',
          cursor: 'pointer',
          pointerEvents: 'auto',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          boxShadow: '-4px 4px 12px rgba(0,0,0,0.65)',
        }}
      >
        <span
          className="font-header"
          style={{
            writingMode: 'vertical-rl',
            transform: 'rotate(180deg)',
            fontSize: 13,
            letterSpacing: '0.08em',
          }}
        >
          ЯЩИК УЛИК ({clues.length})
        </span>
        {state.unseen_clues_count > 0 && (
          <span
            className="font-mono"
            style={{
              fontSize: 12,
              padding: '2px 5px',
              backgroundColor: '#9E221C',
              color: '#EAE0B8',
              fontWeight: 700,
            }}
          >
            +{state.unseen_clues_count}
          </span>
        )}
      </button>

      {/* Drawer interior */}
      {open && (
        <div
          style={{
            width: 430,
            height: '100%',
            backgroundColor: '#2B2016',
            backgroundImage: 'linear-gradient(180deg, rgba(62,45,30,0.4) 0%, rgba(22,16,12,0.9) 100%)',
            borderLeft: '2px solid #8C744A',
            borderTop: '2px solid #8C744A',
            borderBottom: '2px solid #8C744A',
            padding: 12,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            pointerEvents: 'auto',
            boxShadow: '-10px 0 28px rgba(0,0,0,0.8)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="font-poster" style={{ fontSize: 15, color: '#E8B254' }}>
              ВЕЩДОКИ ПО ДЕЛУ № 14/86
            </span>
            {clues.length > 6 && (
              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  type="button"
                  className="soviet-btn soviet-btn-paper-dark"
                  style={{ fontSize: 10, padding: '2px 7px' }}
                  disabled={page === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  &lt;
                </button>
                <button
                  type="button"
                  className="soviet-btn soviet-btn-paper-dark"
                  style={{ fontSize: 10, padding: '2px 7px' }}
                  disabled={(page + 1) * 6 >= clues.length}
                  onClick={() => setPage((p) => p + 1)}
                >
                  &gt;
                </button>
              </div>
            )}
          </div>

          {clues.length === 0 ? (
            <div className="soviet-paper" style={{ padding: 14, fontSize: 13 }}>
              Ящик вещественных доказательств пуст. Отправьте оперативников на ночной обыск или сопоставьте факты в журнале.
            </div>
          ) : (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                {pageClues.map((cl) => {
                  const active = selected?.clue_id === cl.clue_id;
                  return (
                    <button
                      key={cl.clue_id}
                      type="button"
                      onClick={() => {
                        soundEngine.play('paper');
                        setSelectedId(cl.clue_id);
                      }}
                      style={{
                        padding: 6,
                        backgroundColor: active ? '#4A3825' : '#1E1710',
                        border: `1.5px solid ${active ? '#E8B254' : '#6E5E48'}`,
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 4,
                        color: '#EAE0B8',
                      }}
                    >
                      <img
                        src={getClueImagePath(cl)}
                        alt={cl.title}
                        style={{ width: 64, height: 64, objectFit: 'contain' }}
                      />
                      <span
                        className="font-mono"
                        style={{
                          fontSize: 11.5,
                          textAlign: 'center',
                          lineHeight: 1.22,
                          maxHeight: 28,
                          overflow: 'hidden',
                        }}
                      >
                        {cl.title}
                      </span>
                    </button>
                  );
                })}
              </div>

              {selected && (
                <div className="soviet-paper" style={{ flex: 1, padding: 12, overflowY: 'auto', minHeight: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <span className="font-header" style={{ fontSize: 15 }}>
                      {selected.title}
                    </span>
                    <span
                      className="font-mono"
                      style={{
                        fontSize: 11.5,
                        fontWeight: 700,
                        color:
                          selected.verified_by_archivist === true
                            ? '#24402F'
                            : selected.verified_by_archivist === false
                              ? '#9E221C'
                              : '#3A2F24',
                      }}
                    >
                      {selected.verified_by_archivist === true
                        ? 'ПОДЛИННИК'
                        : selected.verified_by_archivist === false
                          ? 'ФАЛЬШИВКА'
                          : 'БЕЗ ЭКСПЕРТИЗЫ'}
                    </span>
                  </div>
                  <div className="font-body" style={{ fontSize: 13.5, marginTop: 6, lineHeight: 1.45 }}>
                    {selected.description}
                  </div>
                  <div className="font-body" style={{ fontSize: 13, marginTop: 8, color: '#3A2F24', fontStyle: 'italic' }}>
                    {selected.inspect_detail}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
