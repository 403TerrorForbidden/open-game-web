import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../../game/audio';

const WEEKDAYS_OCT_1986 = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

export const Stage1280x720: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => {
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const updateScale = () => {
      const vw = window.visualViewport?.width ?? window.innerWidth;
      const vh = window.visualViewport?.height ?? window.innerHeight;
      const next = Math.min(vw / 1280, vh / 720);
      setScale(next > 0 ? next : 1);
    };
    updateScale();
    window.addEventListener('resize', updateScale);
    window.addEventListener('orientationchange', updateScale);
    window.visualViewport?.addEventListener('resize', updateScale);
    return () => {
      window.removeEventListener('resize', updateScale);
      window.removeEventListener('orientationchange', updateScale);
      window.visualViewport?.removeEventListener('resize', updateScale);
    };
  }, []);

  return (
    <div className="stage-viewport">
      <div
        className={`stage-1280 ${className}`}
        style={{ transform: `scale(${scale})` }}
      >
        {children}
      </div>
    </div>
  );
};

export const TearOffCalendar: React.FC<{
  day: number;
  className?: string;
  style?: React.CSSProperties;
}> = ({ day, className = '', style }) => {
  const octDate = 11 + Math.max(1, day);
  // 12 Oct 1986 was Sunday (0)
  const weekday = WEEKDAYS_OCT_1986[(octDate - 12) % 7] ?? 'Пн';

  return (
    <div
      className={`soviet-paper ${className}`}
      style={{
        width: 86,
        height: 100,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '4px 6px 6px',
        border: '2px solid #6E5E48',
        boxShadow: '3px 4px 12px rgba(0,0,0,0.65)',
        ...style,
      }}
    >
      <div
        className="font-header"
        style={{
          width: '100%',
          textAlign: 'center',
          backgroundColor: '#8E1D18',
          color: '#EAE0B8',
          fontSize: 11,
          letterSpacing: '0.05em',
          padding: '2px 0',
        }}
      >
        ОКТЯБРЬ 1986
      </div>
      <div
        className="font-poster"
        style={{
          fontSize: 34,
          lineHeight: 1,
          color: '#1C1611',
          marginTop: 2,
        }}
      >
        {octDate}
      </div>
      <div
        className="font-mono"
        style={{
          fontSize: 11,
          color: '#7A201B',
          fontWeight: 700,
          borderTop: '1px solid #C6B486',
          width: '100%',
          textAlign: 'center',
          paddingTop: 2,
        }}
      >
        {weekday} · СМ.{day}
      </div>
    </div>
  );
};

export const RitualGauge: React.FC<{
  progress: number;
  max?: number;
}> = ({ progress, max = 100 }) => {
  const pct = Math.max(0, Math.min(100, Math.round((progress / Math.max(1, max)) * 100)));
  const danger = pct >= 70;
  return (
    <div style={{ width: '100%' }}>
      <div
        className="font-mono"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: 12.5,
          color: danger ? '#E8B254' : '#EAE0B8',
          marginBottom: 4,
        }}
      >
        <span>УГРОЗА ОБРЯДА</span>
        <span>{pct}%</span>
      </div>
      <div
        style={{
          width: '100%',
          height: 12,
          backgroundColor: '#120F0C',
          border: '1px solid #8C744A',
          padding: 1,
        }}
      >
        <div
          style={{
            width: `${pct}%`,
            height: '100%',
            backgroundColor: danger ? '#9E221C' : pct >= 45 ? '#B68934' : '#2F553E',
            transition: 'width 0.3s ease',
          }}
        />
      </div>
    </div>
  );
};

export const InkStampOverlay: React.FC<{
  text: string | null;
  positive?: boolean;
  triggerKey: number;
}> = ({ text, positive = false, triggerKey }) => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!text || triggerKey <= 0) return;
    setVisible(true);
    const t = window.setTimeout(() => setVisible(false), 1850);
    return () => window.clearTimeout(t);
  }, [text, triggerKey]);

  if (!visible || !text) return null;
  const col = positive ? '#24402F' : '#9E221C';

  return (
    <div
      key={triggerKey}
      className="stamp-overlay-anim font-poster"
      style={{
        position: 'absolute',
        left: '50%',
        top: '44%',
        zIndex: 90,
        pointerEvents: 'none',
        padding: '12px 28px',
        border: `4px solid ${col}`,
        outline: `2px solid ${col}`,
        outlineOffset: 4,
        backgroundColor: 'rgba(234, 224, 184, 0.9)',
        color: col,
        fontSize: 28,
        letterSpacing: '0.08em',
        textTransform: 'uppercase',
        boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
      }}
    >
      {text}
    </div>
  );
};

export const TypewriterText: React.FC<{
  text: string;
  speedCharsPerSec?: number;
  className?: string;
  style?: React.CSSProperties;
  playSound?: boolean;
  skipSignal?: number;
  onTypingStateChange?: (typing: boolean) => void;
}> = ({
  text,
  speedCharsPerSec = 58,
  className = '',
  style,
  playSound = false,
  skipSignal = 0,
  onTypingStateChange,
}) => {
  const [shown, setShown] = useState(0);
  const lastSoundRef = useRef(0);
  const onStateRef = useRef(onTypingStateChange);
  onStateRef.current = onTypingStateChange;

  useEffect(() => {
    setShown(0);
    if (!text) {
      onStateRef.current?.(false);
      return;
    }
    onStateRef.current?.(true);
    let rafId = 0;
    let startTime = 0;
    let lastShown = 0;

    const tick = (now: number) => {
      if (!startTime) startTime = now;
      const elapsedSec = (now - startTime) / 1000;
      const next = Math.min(text.length, Math.floor(elapsedSec * speedCharsPerSec));
      if (next > lastShown) {
        lastShown = next;
        setShown(next);
        if (playSound && next < text.length && now - lastSoundRef.current > 85) {
          lastSoundRef.current = now;
          soundEngine.play('typewriter');
        }
      }
      if (next < text.length) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        onStateRef.current?.(false);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [text, speedCharsPerSec, playSound]);

  useEffect(() => {
    if (skipSignal > 0) {
      setShown(text.length);
      onStateRef.current?.(false);
    }
  }, [skipSignal, text.length]);

  return (
    <span className={className} style={{ whiteSpace: 'pre-wrap', ...style }}>
      {text.slice(0, shown)}
    </span>
  );
};

export const AudioMuteButton: React.FC<{
  className?: string;
  style?: React.CSSProperties;
}> = ({ className = '', style }) => {
  const [muted, setMuted] = useState(() => soundEngine.isMuted());
  return (
    <button
      type="button"
      className={`soviet-btn soviet-btn-bakelite ${className}`}
      style={{ fontSize: 12.5, padding: '5px 11px', ...style }}
      title="Включить или отключить звук"
      onClick={() => {
        soundEngine.unlock();
        setMuted(soundEngine.toggleMute());
      }}
    >
      {muted ? 'ЗВУК: ВЫКЛ' : 'ЗВУК: ВКЛ'}
    </button>
  );
};

export const WaxSealSvg: React.FC<{ size?: number; label?: string }> = ({
  size = 104,
  label = 'РОВД 1986',
}) => (
  <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
    <defs>
      <radialGradient id="waxGrad" cx="38%" cy="34%" r="68%">
        <stop offset="0%" stopColor="#B82C25" />
        <stop offset="65%" stopColor="#7A1814" />
        <stop offset="100%" stopColor="#4A0D0A" />
      </radialGradient>
    </defs>
    <path
      d="M60 4 C74 3, 86 11, 95 19 C106 28, 115 41, 114 57 C116 74, 107 89, 95 99 C83 109, 71 116, 56 114 C41 116, 26 107, 17 95 C7 83, 4 68, 7 53 C5 37, 16 23, 29 14 C40 7, 49 5, 60 4 Z"
      fill="url(#waxGrad)"
      stroke="#3B0907"
      strokeWidth="2.5"
    />
    <circle cx="60" cy="60" r="41" fill="none" stroke="#EAE0B8" strokeOpacity="0.45" strokeWidth="1.5" strokeDasharray="3 2" />
    <circle cx="60" cy="60" r="34" fill="none" stroke="#EAE0B8" strokeOpacity="0.6" strokeWidth="1.5" />
    <polygon
      points="60,34 64,46 77,46 67,53 71,65 60,58 49,65 53,53 43,46 56,46"
      fill="#EAE0B8"
      fillOpacity="0.72"
    />
    <text
      x="60"
      y="84"
      textAnchor="middle"
      fill="#EAE0B8"
      fillOpacity="0.82"
      fontSize="10"
      fontWeight="700"
      fontFamily="PT Mono, monospace"
    >
      {label}
    </text>
  </svg>
);
