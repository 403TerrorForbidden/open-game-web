import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import { registerSovietFonts } from './game/utils/fonts';
import './styles/soviet.css';

registerSovietFonts();

if (
  typeof window !== 'undefined' &&
  window.location.protocol !== 'file:' &&
  'serviceWorker' in navigator
) {
  registerSW({ immediate: true });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
