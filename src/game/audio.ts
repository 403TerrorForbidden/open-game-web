import { assetUrl } from './utils/assetUrl';

export type SoundName =
  | 'paper'
  | 'stamp'
  | 'bell'
  | 'cell_bell'
  | 'cock'
  | 'gunshot'
  | 'radio_static'
  | 'typewriter'
  | 'phone_dial'
  | 'drawer'
  | 'window_knock';

export type AmbientName = 'none' | 'intro' | 'day' | 'night';

class SovietAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private volume = 0.45;
  private activeAmbient: AmbientName = 'none';
  private ambientTimer: number | null = null;
  private introAudio: HTMLAudioElement | null = null;
  private introSourceUrl = assetUrl('assets/audio/intro_sad.mp3');

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createOrUpdateIntroAudio(srcUrl: string): HTMLAudioElement {
    if (!this.introAudio) {
      this.introAudio = new Audio(srcUrl);
      this.introAudio.loop = true;
      this.introAudio.preload = 'auto';
    } else if (this.introAudio.src !== srcUrl && !this.introAudio.src.endsWith(srcUrl)) {
      const wasPlaying = !this.introAudio.paused;
      this.introAudio.pause();
      this.introAudio.src = srcUrl;
      this.introAudio.load();
      if (wasPlaying && !this.muted && this.activeAmbient === 'intro') {
        this.introAudio.play().catch(() => {});
      }
    }
    this.introAudio.volume = Math.min(1, this.volume * 0.6);
    this.introAudio.muted = this.muted;
    return this.introAudio;
  }

  preloadIntroAudio(blobUrl: string): Promise<void> {
    this.introSourceUrl = blobUrl;
    if (typeof window === 'undefined' || typeof Audio === 'undefined') {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const audio = this.createOrUpdateIntroAudio(blobUrl);
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        audio.removeEventListener('canplaythrough', finish);
        audio.removeEventListener('loadeddata', finish);
        audio.removeEventListener('error', finish);
        resolve();
      };
      if (audio.readyState >= 3) {
        finish();
        return;
      }
      audio.addEventListener('canplaythrough', finish, { once: true });
      audio.addEventListener('loadeddata', finish, { once: true });
      audio.addEventListener('error', finish, { once: true });
      try {
        audio.load();
      } catch {
        finish();
      }
      window.setTimeout(finish, 1500);
    });
  }

  unlock(): void {
    this.ensureContext();
    if (!this.muted && this.activeAmbient === 'intro') {
      const audio = this.createOrUpdateIntroAudio(this.introSourceUrl);
      if (audio.paused) {
        audio
          .play()
          .then(() => {
            if (this.ambientTimer !== null) {
              window.clearInterval(this.ambientTimer);
              this.ambientTimer = null;
            }
          })
          .catch(() => {});
      }
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.introAudio) {
      this.introAudio.muted = mute;
    }
    if (mute) {
      this.stopAmbientLoop();
    } else if (this.activeAmbient !== 'none') {
      const current = this.activeAmbient;
      this.activeAmbient = 'none';
      this.setAmbient(current);
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  play(name: SoundName): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      switch (name) {
        case 'typewriter':
          this.playTypewriter(ctx);
          break;
        case 'stamp':
          this.playStamp(ctx);
          break;
        case 'paper':
          this.playPaper(ctx);
          break;
        case 'bell':
          this.playBell(ctx, 660);
          break;
        case 'cell_bell':
          this.playBell(ctx, 880);
          break;
        case 'cock':
          this.playCock(ctx);
          break;
        case 'gunshot':
          this.playGunshot(ctx);
          break;
        case 'radio_static':
          this.playRadioStatic(ctx);
          break;
        case 'phone_dial':
          this.playPhoneDial(ctx);
          break;
        case 'drawer':
          this.playDrawer(ctx);
          break;
        case 'window_knock':
          this.playWindowKnock(ctx);
          break;
      }
    } catch {
      // ignore audio errors cleanly
    }
  }

  setAmbient(mode: AmbientName): void {
    if (mode === this.activeAmbient) return;
    this.activeAmbient = mode;
    this.stopAmbientLoop();

    if (this.muted || mode === 'none') return;

    if (mode === 'intro') {
      try {
        const audio = this.createOrUpdateIntroAudio(this.introSourceUrl);
        audio
          .play()
          .then(() => {
            if (this.ambientTimer !== null) {
              window.clearInterval(this.ambientTimer);
              this.ambientTimer = null;
            }
          })
          .catch(() => {
            this.startAmbientChords('intro');
          });
        return;
      } catch {
        this.startAmbientChords('intro');
        return;
      }
    }

    if (this.introAudio) {
      this.introAudio.pause();
      this.introAudio.currentTime = 0;
    }
    this.startAmbientChords(mode);
  }

  private stopAmbientLoop(): void {
    if (this.ambientTimer !== null) {
      window.clearInterval(this.ambientTimer);
      this.ambientTimer = null;
    }
    if (this.introAudio && this.activeAmbient !== 'intro') {
      this.introAudio.pause();
      this.introAudio.currentTime = 0;
    }
  }

  private startAmbientChords(mode: 'intro' | 'day' | 'night'): void {
    if (typeof window === 'undefined') return;
    let step = 0;
    const playBar = () => {
      if (this.muted || this.activeAmbient !== mode) return;
      const ctx = this.ensureContext();
      if (!ctx) return;

      const chords =
        mode === 'day'
          ? [
              [130.81, 196.0, 261.63],
              [110.0, 164.81, 220.0],
              [87.31, 174.61, 220.0],
              [98.0, 146.83, 196.0],
            ]
          : [
              [110.0, 164.81, 220.0],
              [87.31, 130.81, 174.61],
              [73.42, 110.0, 146.83],
              [82.41, 123.47, 164.81],
            ];
      const freqs = chords[step % chords.length];
      step += 1;

      const now = ctx.currentTime;
      for (let i = 0; i < freqs.length; i++) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freqs[i], now);
        const peak = this.volume * (i === 0 ? 0.045 : 0.025);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(peak, now + 0.8);
        gain.gain.linearRampToValueAtTime(0.0001, now + 3.2);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 3.3);
      }

      if (mode === 'day') {
        for (let k = 0; k < 3; k++) {
          const tickTime = now + k * 0.9;
          const tickOsc = ctx.createOscillator();
          const tickGain = ctx.createGain();
          tickOsc.type = 'triangle';
          tickOsc.frequency.setValueAtTime(k % 2 === 0 ? 1650 : 1320, tickTime);
          tickGain.gain.setValueAtTime(this.volume * 0.03, tickTime);
          tickGain.gain.exponentialRampToValueAtTime(0.0001, tickTime + 0.025);
          tickOsc.connect(tickGain);
          tickGain.connect(ctx.destination);
          tickOsc.start(tickTime);
          tickOsc.stop(tickTime + 0.03);
        }
      }
    };

    playBar();
    this.ambientTimer = window.setInterval(playBar, 3200);
  }

  private playNoiseBurst(ctx: AudioContext, duration: number, freq: number, q: number, vol: number): void {
    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;

    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(vol * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration);
  }

  private playTypewriter(ctx: AudioContext): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1450 + Math.random() * 240, now);
    gain.gain.setValueAtTime(this.volume * 0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  private playStamp(ctx: AudioContext): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.12);
    gain.gain.setValueAtTime(this.volume * 0.55, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
    this.playNoiseBurst(ctx, 0.06, 900, 1.5, 0.28);
  }

  private playPaper(ctx: AudioContext): void {
    this.playNoiseBurst(ctx, 0.14, 2400, 0.8, 0.25);
  }

  private playBell(ctx: AudioContext, baseFreq: number): void {
    const now = ctx.currentTime;
    for (const [mult, weight] of [
      [1, 0.35],
      [2, 0.18],
      [3, 0.09],
    ]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq * mult, now);
      gain.gain.setValueAtTime(this.volume * weight, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.6);
    }
  }

  private playCock(ctx: AudioContext): void {
    const now = ctx.currentTime;
    for (const [offset, freq] of [
      [0.0, 2100],
      [0.065, 2850],
    ]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + offset);
      gain.gain.setValueAtTime(this.volume * 0.28, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.03);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.035);
    }
  }

  private playGunshot(ctx: AudioContext): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.35);
    gain.gain.setValueAtTime(this.volume * 0.65, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.48);
    this.playNoiseBurst(ctx, 0.55, 700, 0.4, 0.85);
  }

  private playRadioStatic(ctx: AudioContext): void {
    this.playNoiseBurst(ctx, 0.2, 1600, 1.0, 0.35);
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1040, now);
    gain.gain.setValueAtTime(this.volume * 0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  private playPhoneDial(ctx: AudioContext): void {
    const now = ctx.currentTime;
    for (const offset of [0.02, 0.08, 0.14, 0.2]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1180, now + offset);
      gain.gain.setValueAtTime(this.volume * 0.22, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.025);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.03);
    }
  }

  private playDrawer(ctx: AudioContext): void {
    this.playNoiseBurst(ctx, 0.22, 420, 0.9, 0.32);
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(92, now + 0.15);
    gain.gain.setValueAtTime(this.volume * 0.3, now + 0.15);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + 0.15);
    osc.stop(now + 0.25);
  }

  private playWindowKnock(ctx: AudioContext): void {
    const now = ctx.currentTime;
    for (const [offset, amp] of [
      [0.01, 0.42],
      [0.14, 0.36],
    ]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(175, now + offset);
      osc.frequency.exponentialRampToValueAtTime(85, now + offset + 0.06);
      gain.gain.setValueAtTime(this.volume * amp, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.07);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.075);
    }
  }
}

export const soundEngine = new SovietAudioEngine();
