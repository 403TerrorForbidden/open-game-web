import React, { useEffect, useState } from 'react';
import { soundEngine } from '../../game/audio';
import { GameEngine } from '../../game/controllers/GameEngine';
import { INTRO_SLIDES } from '../../game/data/roster';
import { AudioMuteButton } from '../components/Primitives';

interface IntroViewProps {
  engine: GameEngine;
  onRefresh: () => void;
}

export const IntroView: React.FC<IntroViewProps> = ({ engine, onRefresh }) => {
  const [idx, setIdx] = useState(0);

  const advance = () => {
    soundEngine.unlock();
    soundEngine.play('paper');
    if (idx + 1 < INTRO_SLIDES.length) {
      setIdx((i) => i + 1);
    } else {
      engine.finishIntro();
      onRefresh();
    }
  };

  const skip = (e: React.MouseEvent) => {
    e.stopPropagation();
    soundEngine.unlock();
    engine.finishIntro();
    onRefresh();
  };

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === ' ' || ev.key === 'Enter') {
        ev.preventDefault();
        advance();
      } else if (ev.key === 'Escape') {
        engine.finishIntro();
        onRefresh();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const slide = INTRO_SLIDES[idx] ?? INTRO_SLIDES[0];

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        backgroundColor: '#0E0B09',
        cursor: 'pointer',
      }}
      onClick={advance}
    >
      <img
        src={slide.file}
        alt={slide.title}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          opacity: 0.84,
        }}
      />

      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: 'linear-gradient(180deg, rgba(14,11,9,0.25) 0%, rgba(14,11,9,0.12) 48%, rgba(14,11,9,0.92) 100%)',
        }}
      />

      <div style={{ position: 'absolute', top: 18, right: 20, display: 'flex', gap: 10, zIndex: 5 }}>
        <div onClick={(e) => e.stopPropagation()}>
          <AudioMuteButton />
        </div>
        <button type="button" className="soviet-btn soviet-btn-bakelite" onClick={skip}>
          Пропустить &gt;&gt;
        </button>
      </div>

      {/* Bottom caption card */}
      <div
        className="soviet-paper"
        style={{
          position: 'absolute',
          left: 80,
          right: 80,
          bottom: 36,
          padding: '18px 26px',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="font-poster" style={{ fontSize: 22, color: '#7A201B' }}>
            {slide.title}
          </span>
          <span className="font-mono" style={{ fontSize: 13, color: '#3A2F24', fontWeight: 700 }}>
            КАДР {idx + 1} / {INTRO_SLIDES.length}
          </span>
        </div>
        <div className="font-body" style={{ fontSize: 17, lineHeight: 1.54, whiteSpace: 'pre-wrap' }}>
          {slide.text}
        </div>
        <div className="font-mono" style={{ fontSize: 12.5, color: '#3A2F24', textAlign: 'right' }}>
          [Клик или Пробел — {idx + 1 < INTRO_SLIDES.length ? 'дальше' : 'приступить к делу'}]
        </div>
      </div>
    </div>
  );
};
