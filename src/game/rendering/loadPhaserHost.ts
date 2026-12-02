/**
 * Phaser (~318 KB gzipped) is lazy-loaded so the lobby appears quickly. To keep the
 * first match from waiting on that download, the menu prefetches it while the
 * browser is idle. Both paths share one promise, so the chunk is fetched once.
 */
type HostModule = typeof import('./PhaserHost');

let pending: Promise<HostModule> | null = null;

export function loadPhaserHost(): Promise<HostModule> {
  pending ??= import('./PhaserHost').catch((e: unknown) => {
    pending = null; // allow a retry (e.g. after a flaky network)
    throw e;
  });
  return pending;
}

/** Start downloading the renderer in the background, unless the user asked to save data. */
export function prefetchPhaserHost(): void {
  if (typeof window === 'undefined') return;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (conn?.saveData) return;
  const run = (): void => void loadPhaserHost().catch(() => undefined);
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 3000 });
  else setTimeout(run, 1500);
}
