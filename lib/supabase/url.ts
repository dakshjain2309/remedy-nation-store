export function isAllowedSupabaseUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && url.hostname.endsWith('.supabase.co')) {
      return true;
    }

    if (process.env.NODE_ENV !== 'production') {
      return url.protocol === 'http:' &&
        ['127.0.0.1', 'localhost'].includes(url.hostname) &&
        url.port === '54321';
    }

    return false;
  } catch {
    return false;
  }
}
