import { assetUrl } from './assetUrl';

const FONT_DEFINITIONS: Array<{
  family: string;
  file: string;
  weight: string;
  style: string;
}> = [
  { family: 'Russo One', file: 'assets/fonts/RussoOne-Regular.ttf', weight: '400', style: 'normal' },
  { family: 'Oranienbaum', file: 'assets/fonts/Oranienbaum-Regular.ttf', weight: '400', style: 'normal' },
  { family: 'PT Sans Narrow', file: 'assets/fonts/PTSansNarrow-Bold.ttf', weight: '700', style: 'normal' },
  { family: 'PT Sans', file: 'assets/fonts/PTSans-Regular.ttf', weight: '400', style: 'normal' },
  { family: 'PT Sans', file: 'assets/fonts/PTSans-Bold.ttf', weight: '700', style: 'normal' },
  { family: 'PT Serif', file: 'assets/fonts/PTSerif-Regular.ttf', weight: '400', style: 'normal' },
  { family: 'PT Serif', file: 'assets/fonts/PTSerif-Bold.ttf', weight: '700', style: 'normal' },
  { family: 'PT Serif', file: 'assets/fonts/PTSerif-Italic.ttf', weight: '400', style: 'italic' },
  { family: 'PT Mono', file: 'assets/fonts/PTMono-Regular.ttf', weight: '400', style: 'normal' },
  { family: 'Marck Script', file: 'assets/fonts/MarckScript-Regular.ttf', weight: '400', style: 'normal' },
];

let fontsInjected = false;

export function registerSovietFonts(): void {
  if (fontsInjected || typeof document === 'undefined') return;
  fontsInjected = true;
  const style = document.createElement('style');
  style.id = 'soviet-runtime-fonts';
  style.textContent = FONT_DEFINITIONS.map(
    (def) => `@font-face {
  font-family: '${def.family}';
  src: url('${assetUrl(def.file)}') format('truetype');
  font-weight: ${def.weight};
  font-style: ${def.style};
  font-display: swap;
}`,
  ).join('\n');
  document.head.appendChild(style);
}
