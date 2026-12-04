import { soundEngine } from './audio';
import { AVAILABLE_EMOTIONS, BED_SCENES, DESK_LAYOUT, resolveBedPortrait, resolveCharacterPortrait } from './data/configs';
import { assetUrl } from './utils/assetUrl';

export interface PreloadProgress {
  percent: number;
  stageText: string;
  loadedImages: number;
  totalImages: number;
  audioBytesLoaded: number;
  audioBytesTotal: number;
  done: boolean;
}

const loadedUrls = new Set<string>();
const inFlightUrls = new Set<string>();

function preloadSingleImage(url: string): Promise<void> {
  if (loadedUrls.has(url)) return Promise.resolve();
  if (inFlightUrls.has(url)) {
    return new Promise((resolve) => {
      const check = () => {
        if (!inFlightUrls.has(url)) {
          resolve();
        } else {
          window.setTimeout(check, 25);
        }
      };
      check();
    });
  }
  inFlightUrls.add(url);
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    let settled = false;
    let timer = 0;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      if (timer) window.clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      inFlightUrls.delete(url);
      if (ok) loadedUrls.add(url);
      resolve();
    };
    timer = window.setTimeout(() => finish(false), 6000);
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(
          () => finish(true),
          () => finish(true),
        );
      } else {
        finish(true);
      }
    };
    img.onerror = () => finish(false);
    img.src = url;
  });
}

async function preloadImageList(
  urls: string[],
  concurrency: number,
  onEach?: (completed: number, total: number) => void,
): Promise<void> {
  const unique = Array.from(new Set(urls));
  const pending = unique.filter((u) => !loadedUrls.has(u));
  let completed = unique.length - pending.length;
  onEach?.(completed, unique.length);
  if (pending.length === 0) return;

  let idx = 0;
  const worker = async () => {
    while (idx < pending.length) {
      const next = pending[idx++];
      if (next) {
        await preloadSingleImage(next);
        completed += 1;
        onEach?.(completed, unique.length);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, pending.length) }, worker));
}

function getAllStaticImageUrls(): string[] {
  const bedUrls = Object.keys(BED_SCENES.characters).map((cid) => resolveBedPortrait(cid));
  return [
    assetUrl('assets/desk_ready/intro_1.png'),
    assetUrl('assets/desk_ready/intro_2.png'),
    assetUrl('assets/desk_ready/intro_3.png'),
    assetUrl('assets/desk_ready/intro_4.png'),
    assetUrl('assets/desk_ready/court_bg.png'),
    assetUrl('assets/props_ready/TIcket_WIndow_209.png'),
    assetUrl(`assets/${DESK_LAYOUT.desk.file}`),
    assetUrl(`assets/${DESK_LAYOUT.map.file}`),
    assetUrl(`assets/${DESK_LAYOUT.book.file}`),
    assetUrl(`assets/${DESK_LAYOUT.gun.file}`),
    assetUrl(`assets/${DESK_LAYOUT.phone.file}`),
    assetUrl('assets/desk_ready/map_final.png'),
    assetUrl('assets/desk_ready/evidence_drawer.png'),
    assetUrl('assets/desk_ready/hayloft_bg.png'),
    assetUrl('assets/desk_ready/clue_ambiguous_book.png'),
    assetUrl('assets/desk_ready/clue_ambiguous_flour.png'),
    assetUrl('assets/desk_ready/clue_cult_direct.png'),
    assetUrl('assets/desk_ready/clue_intel.png'),
    assetUrl('assets/desk_ready/clue_moonshine.png'),
    assetUrl('assets/desk_ready/clue_report.png'),
    assetUrl('icon.svg'),
    ...bedUrls,
  ];
}

function getAllPortraitUrls(): string[] {
  const urls: string[] = [];
  for (const [cid, emos] of Object.entries(AVAILABLE_EMOTIONS)) {
    for (const emo of emos) {
      urls.push(resolveCharacterPortrait(cid, emo));
    }
  }
  return urls;
}

async function preloadFonts(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  const specs = [
    '400 20px "Russo One"',
    '400 18px "Oranienbaum"',
    '700 16px "PT Sans Narrow"',
    '400 14px "PT Sans"',
    '700 14px "PT Sans"',
    '400 15px "PT Serif"',
    '700 15px "PT Serif"',
    'italic 15px "PT Serif"',
    '400 13px "PT Mono"',
    '400 22px "Marck Script"',
  ];
  await Promise.race([
    Promise.all([
      Promise.allSettled(specs.map((s) => document.fonts.load(s))),
      document.fonts.ready,
    ]),
    new Promise((resolve) => window.setTimeout(resolve, 2500)),
  ]);
}

let cachedIntroBlobUrl: string | null = null;

async function preloadIntroSoundtrack(
  onByteProgress: (loaded: number, total: number) => void,
): Promise<void> {
  if (cachedIntroBlobUrl) {
    await soundEngine.preloadIntroAudio(cachedIntroBlobUrl);
    onByteProgress(1, 1);
    return;
  }
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const abortTimer = window.setTimeout(() => controller?.abort(), 15000);
  try {
    const resp = await fetch(assetUrl('assets/audio/intro_sad.mp3'), {
      signal: controller?.signal,
    });
    if (!resp.ok) {
      onByteProgress(1, 1);
      return;
    }
    const contentLen = Number(resp.headers.get('content-length') ?? 0);
    const totalEstimate = contentLen > 0 ? contentLen : 7800000;

    if (resp.body && typeof resp.body.getReader === 'function') {
      const reader = resp.body.getReader();
      const chunks: BlobPart[] = [];
      let received = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          const copy = new Uint8Array(value.byteLength);
          copy.set(value);
          chunks.push(copy);
          received += value.byteLength;
          onByteProgress(received, Math.max(received, totalEstimate));
        }
      }
      const blob = new Blob(chunks, { type: resp.headers.get('content-type') || 'audio/mpeg' });
      cachedIntroBlobUrl = URL.createObjectURL(blob);
      await soundEngine.preloadIntroAudio(cachedIntroBlobUrl);
      onByteProgress(blob.size || 1, blob.size || 1);
    } else {
      const blob = await resp.blob();
      cachedIntroBlobUrl = URL.createObjectURL(blob);
      await soundEngine.preloadIntroAudio(cachedIntroBlobUrl);
      onByteProgress(blob.size || 1, blob.size || 1);
    }
  } catch {
    onByteProgress(1, 1);
  } finally {
    window.clearTimeout(abortTimer);
  }
}

const progressListeners = new Set<(progress: PreloadProgress) => void>();
let latestProgress: PreloadProgress = {
  percent: 0,
  stageText: 'Подготовка шрифтов архива...',
  loadedImages: 0,
  totalImages: 0,
  audioBytesLoaded: 0,
  audioBytesTotal: 0,
  done: false,
};

let fullPreloadPromise: Promise<void> | null = null;

export function subscribePreloadProgress(
  listener: (progress: PreloadProgress) => void,
): () => void {
  progressListeners.add(listener);
  listener({ ...latestProgress });
  return () => {
    progressListeners.delete(listener);
  };
}

export function preloadAllGameAssets(
  onProgress?: (progress: PreloadProgress) => void,
): Promise<void> {
  if (onProgress) {
    progressListeners.add(onProgress);
    onProgress({ ...latestProgress });
  }
  if (fullPreloadPromise) {
    return fullPreloadPromise;
  }

  const allImages = Array.from(new Set([...getAllStaticImageUrls(), ...getAllPortraitUrls()]));
  latestProgress = {
    percent: 0,
    stageText: 'Подготовка шрифтов архива...',
    loadedImages: 0,
    totalImages: allImages.length,
    audioBytesLoaded: 0,
    audioBytesTotal: 0,
    done: false,
  };

  let fontRatio = 0;
  let audioRatio = 0;
  let imageRatio = 0;

  const emit = () => {
    const pct = latestProgress.done
      ? 100
      : Math.min(99, Math.round((fontRatio * 0.1 + audioRatio * 0.35 + imageRatio * 0.55) * 100));
    latestProgress = { ...latestProgress, percent: pct };
    const snapshot = { ...latestProgress };
    progressListeners.forEach((cb) => cb(snapshot));
  };

  emit();

  fullPreloadPromise = (async () => {
    await preloadFonts();
    fontRatio = 1;
    latestProgress.stageText = 'Буферизация фонограммы дела...';
    emit();

    const audioTask = preloadIntroSoundtrack((loaded, total) => {
      latestProgress.audioBytesLoaded = loaded;
      latestProgress.audioBytesTotal = total;
      audioRatio = total > 0 ? Math.min(1, loaded / total) : 1;
      emit();
    });

    const imagesTask = preloadImageList(allImages, 6, (completed, total) => {
      latestProgress.loadedImages = completed;
      latestProgress.totalImages = total;
      imageRatio = total > 0 ? completed / total : 1;
      if (audioRatio >= 1 && completed < total) {
        latestProgress.stageText = `Проявка фотокарточек и схем (${completed} / ${total})...`;
      }
      emit();
    });

    await Promise.all([audioTask, imagesTask]);
    latestProgress.loadedImages = allImages.length;
    latestProgress.stageText = 'Материалы дела полностью рассекречены';
    latestProgress.done = true;
    emit();
  })();

  return fullPreloadPromise;
}

export function preloadCharacterEmotions(charId: string): void {
  const emotions = AVAILABLE_EMOTIONS[charId] ?? ['neutral'];
  const urls = emotions.map((e) => resolveCharacterPortrait(charId, e));
  void preloadImageList(urls, 4);
}

export function preloadCoreAssets(): void {
  void preloadAllGameAssets();
}
