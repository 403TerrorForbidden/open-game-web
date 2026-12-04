import React, { useEffect, useState } from 'react';
import { soundEngine } from '../../game/audio';
import {
  getBedSceneSpec,
  resolveBedPortrait,
  resolveCharacterPortrait,
} from '../../game/data/configs';
import { assetUrl } from '../../game/utils/assetUrl';
import { TypewriterText } from '../components/Primitives';

interface HayloftViewProps {
  targetId: string;
  targetName: string;
  sceneText: string;
  onFinish: () => void;
}

export const HayloftView: React.FC<HayloftViewProps> = ({
  targetId,
  targetName,
  sceneText,
  onFinish,
}) => {
  const bedSpec = getBedSceneSpec(targetId);
  const [phase, setPhase] = useState<'bed' | 'pages'>(bedSpec ? 'bed' : 'pages');
  const [bobOffset, setBobOffset] = useState(0);
  const [captionSide, setCaptionSide] = useState<'left' | 'right'>('left');
  const [captionTick, setCaptionTick] = useState(0);
  const [skipSig, setSkipSig] = useState(0);
  const [typing, setTyping] = useState(true);

  useEffect(() => {
    if (phase !== 'bed' || !bedSpec) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const elapsedSec = (now - start) / 1000;
      const offset = Math.sin((elapsedSec / bedSpec.period) * Math.PI * 2) * bedSpec.amp;
      setBobOffset(offset);
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);

    const timer = window.setInterval(() => {
      setCaptionSide((s) => (s === 'left' ? 'right' : 'left'));
      setCaptionTick((t) => t + 1);
    }, 1200);

    return () => {
      window.cancelAnimationFrame(raf);
      window.clearInterval(timer);
    };
  }, [phase, bedSpec]);

  const handleAdvance = () => {
    soundEngine.play('paper');
    if (phase === 'bed') {
      setPhase('pages');
      return;
    }
    if (typing) {
      setSkipSig((s) => s + 1);
      return;
    }
    onFinish();
  };

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === ' ' || ev.key === 'Enter') {
        ev.preventDefault();
        handleAdvance();
      } else if (ev.key === 'Escape') {
        onFinish();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const captionLen = ((captionTick % 3) + 1) * 2 + 2;
  const captionDisplay = bedSpec
    ? bedSpec.text.slice(0, Math.max(2, Math.min(bedSpec.text.length, captionLen)))
    : '';

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        backgroundColor: '#110D0A',
        cursor: 'pointer',
      }}
      onClick={handleAdvance}
    >
      <img
        src={assetUrl('assets/desk_ready/hayloft_bg.png')}
        alt="Сеновал"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          opacity: phase === 'bed' ? 0.92 : 0.78,
        }}
      />

      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            phase === 'bed'
              ? 'radial-gradient(circle at 50% 45%, rgba(232, 178, 84, 0.08) 0%, rgba(13, 11, 9, 0.55) 92%)'
              : 'radial-gradient(circle at 50% 45%, rgba(232, 178, 84, 0.14) 0%, rgba(13, 11, 9, 0.88) 88%)',
        }}
      />

      {phase === 'bed' && bedSpec ? (
        <>
          <img
            src={resolveBedPortrait(targetId)}
            alt={targetName}
            style={{
              position: 'absolute',
              left: bedSpec.x,
              top: 720 - bedSpec.y + bobOffset,
              transform: `translate(-50%, -50%) scale(${bedSpec.scale})`,
              maxHeight: 540,
              objectFit: 'contain',
              filter: 'drop-shadow(0 14px 32px rgba(0,0,0,0.9))',
            }}
          />

          <div
            className="font-hand"
            style={{
              position: 'absolute',
              bottom: 120,
              left: captionSide === 'left' ? 180 : undefined,
              right: captionSide === 'right' ? 180 : undefined,
              fontSize: 34,
              color: '#EAE0B8',
              textShadow: '0 3px 12px rgba(0, 0, 0, 0.95)',
              pointerEvents: 'none',
            }}
          >
            {captionDisplay}
          </div>

          <div
            className="font-mono"
            style={{
              position: 'absolute',
              left: '50%',
              bottom: 24,
              transform: 'translateX(-50%)',
              padding: '6px 14px',
              backgroundColor: 'rgba(13, 11, 9, 0.78)',
              border: '1px solid #B68934',
              color: '#EAE0B8',
              fontSize: 13,
              fontWeight: 700,
            }}
          >
            ПРОБЕЛ / КЛИК — продолжить
          </div>
        </>
      ) : (
        <>
          <img
            src={resolveCharacterPortrait(targetId, 'happy')}
            alt={targetName}
            style={{
              position: 'absolute',
              left: '50%',
              bottom: 145,
              transform: 'translateX(-50%)',
              width: Math.round(562 * 0.68),
              height: Math.round(762 * 0.68),
              objectFit: 'contain',
              filter: 'drop-shadow(0 12px 28px rgba(0,0,0,0.85))',
            }}
          />

          <div
            className="soviet-paper"
            style={{
              position: 'absolute',
              left: 80,
              right: 80,
              bottom: 26,
              minHeight: 168,
              padding: '18px 26px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: 10,
            }}
          >
            <div>
              <div className="font-poster" style={{ fontSize: 18, color: '#7A201B', marginBottom: 6 }}>
                НОЧЬ НА СЕНОВАЛЕ · {targetName.toUpperCase()}
              </div>
              <div className="font-body" style={{ fontSize: 16, lineHeight: 1.54 }}>
                <TypewriterText
                  text={sceneText}
                  speedCharsPerSec={65}
                  skipSignal={skipSig}
                  onTypingStateChange={setTyping}
                />
              </div>
            </div>
            <div className="font-mono" style={{ fontSize: 12.5, color: '#3A2F24', textAlign: 'right', fontWeight: 700 }}>
              {typing ? '[Клик или Пробел — ускорить текст]' : '[Клик или Пробел — вернуться в дежурную часть]'}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
