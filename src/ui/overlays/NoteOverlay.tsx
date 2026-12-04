import React, { useEffect, useState } from 'react';
import { soundEngine } from '../../game/audio';
import type { AnonymousNote } from '../../game/types';

interface NoteOverlayProps {
  note: AnonymousNote;
  onClose: () => void;
}

export const NoteOverlay: React.FC<NoteOverlayProps> = ({ note, onClose }) => {
  const [stage, setStage] = useState(0);

  useEffect(() => {
    soundEngine.play('paper');
    const t1 = window.setTimeout(() => setStage(1), 160);
    const t2 = window.setTimeout(() => setStage(2), 340);
    const t3 = window.setTimeout(() => setStage(3), 520);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, []);

  const senderHint: Record<string, string> = {
    moonshiners: 'От артели без подписи',
    intelligentsia: 'Аккуратный почерк, фиолетовые чернила',
    cult: 'Угольным карандашом на обрывке газеты',
  };

  const handleClick = () => {
    if (stage < 3) {
      setStage(3);
      return;
    }
    onClose();
  };

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 70,
        backgroundColor: 'rgba(13, 11, 9, 0.82)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
      }}
      onClick={handleClick}
    >
      <div
        className="soviet-paper soviet-paper-ruled soviet-paper-margin"
        style={{
          width: 560,
          minHeight: 340,
          padding: '28px 34px 24px 52px',
          transform: stage === 0 ? 'scaleY(0.25)' : stage === 1 ? 'scaleY(0.55)' : stage === 2 ? 'scaleY(0.85)' : 'scaleY(1)',
          opacity: stage === 0 ? 0.4 : 1,
          transition: 'transform 0.18s ease-out, opacity 0.18s ease-out',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          boxShadow: '0 18px 46px rgba(0,0,0,0.85)',
        }}
      >
        <div>
          <div className="font-mono" style={{ fontSize: 12.5, color: '#7A201B', marginBottom: 10, fontWeight: 700 }}>
            АНОНИМНАЯ ЗАПИСКА ПОД ДВЕРЬ ДЕЖУРКИ · {senderHint[note.sender_faction] ?? 'Без обратного адреса'}
          </div>
          <div
            className="font-hand"
            style={{
              fontSize: 25,
              lineHeight: 1.45,
              color: '#1C1611',
              whiteSpace: 'pre-wrap',
            }}
          >
            {note.text}
          </div>
        </div>

        <div
          style={{
            marginTop: 22,
            paddingTop: 10,
            borderTop: '1px dashed #8C744A',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span className="font-mono" style={{ fontSize: 12.5, color: note.completed ? '#24402F' : '#9E221C', fontWeight: 700 }}>
            {note.completed ? 'УСЛОВИЕ ЗАПИСКИ ВЫПОЛНЕНО' : 'ОЖИДАЕТ ИСПОЛНЕНИЯ'}
          </span>
          <span className="font-mono" style={{ fontSize: 12.5, color: '#3A2F24' }}>
            [НАЖМИТЕ, ЧТОБЫ СВЕРНУТЬ]
          </span>
        </div>
      </div>
    </div>
  );
};
