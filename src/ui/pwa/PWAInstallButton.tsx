import React, { useState } from 'react';
import { usePWAInstall } from './usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        className="soviet-btn soviet-btn-baize"
        style={{ width: '100%', padding: '9px 14px', fontSize: 13 }}
        onClick={install}
      >
        Установить приложение (Android / ПК)
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          className="soviet-btn soviet-btn-bakelite"
          style={{ width: '100%', padding: '8px 12px', fontSize: 12 }}
          onClick={() => setShowIOSGuide(true)}
        >
          Установить на iPhone / iPad
        </button>

        {showIOSGuide && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 70,
              backgroundColor: 'rgba(10, 8, 6, 0.82)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="soviet-paper"
              style={{ width: 440, padding: 20, display: 'flex', flexDirection: 'column', gap: 10 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="font-poster" style={{ fontSize: 16, color: '#7A201B' }}>
                УСТАНОВКА НА ЭКРАН «ДОМОЙ»
              </div>
              <div className="font-body" style={{ fontSize: 13, lineHeight: 1.5 }}>
                1. Нажмите кнопку <strong>«Поделиться»</strong> в нижней панели Safari.
                <br />
                2. Выберите пункт <strong>«На экран „Домой“»</strong>.
              </div>
              <button
                type="button"
                className="soviet-btn soviet-btn-baize"
                onClick={() => setShowIOSGuide(false)}
              >
                Понятно
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
