import React, { useEffect, useState } from 'react';

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return isOnline;
}

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      className="soviet-ledger font-mono"
      style={{
        position: 'absolute',
        bottom: 12,
        left: 14,
        zIndex: 95,
        padding: '6px 12px',
        fontSize: 12.5,
        color: '#E8B254',
        border: '1px solid #9E221C',
        pointerEvents: 'none',
      }}
    >
      АВТОНОМНЫЙ РЕЖИМ · ИГРА ИЗ КЭША
    </div>
  );
};
