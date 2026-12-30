const DEFAULT_LIVE_STORE_ORIGIN = 'https://remedy-nation-store.dakshjain5737.workers.dev';

export function getLiveStoreOrigin(): string | null {
  const raw = (process.env.LIVE_STORE_ORIGIN || DEFAULT_LIVE_STORE_ORIGIN).trim();
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}
