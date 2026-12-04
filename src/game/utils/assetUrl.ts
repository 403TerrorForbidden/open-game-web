/**
 * Resolves a public asset path safely across:
 * - Vite dev server (BASE_URL = '/')
 * - GitHub Pages project subpath (BASE_URL = '/opengame/' or './')
 * - Electron file:// packaged desktop builds (BASE_URL = './')
 * - Node/tsx unit tests (import.meta.env may be undefined)
 */
export function resolveAssetUrl(relPath: string, baseUrl?: string): string {
  const clean = relPath.replace(/^\/+/, '');
  let base = baseUrl;
  if (base === undefined) {
    try {
      const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
      base = env?.BASE_URL ?? './';
    } catch {
      base = './';
    }
  }
  if (!base || base === './' || base === '.') {
    return `./${clean}`;
  }
  const normalized = base.endsWith('/') ? base : `${base}/`;
  return `${normalized}${clean}`;
}

export function assetUrl(relPath: string): string {
  return resolveAssetUrl(relPath);
}
