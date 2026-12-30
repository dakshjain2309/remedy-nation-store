import { createBrowserClient } from '@supabase/ssr';

function isValidSupabaseHttpUrl(url: string): boolean {
  if (!url || url === 'https://placeholder.supabase.co' || /placeholder|your_supabase/i.test(url)) {
    return false;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isDemoMode(): boolean {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '')
    .trim()
    .replace(/\\n/g, '')
    .replace(/\n/g, '');
  const anonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '')
    .trim()
    .replace(/\\n/g, '')
    .replace(/\n/g, '');

  const anonKeyLooksPlaceholder =
    !anonKey || anonKey === 'anon_placeholder' || /placeholder|your_supabase/i.test(anonKey);

  // Treat any missing/invalid/placeholder config as demo mode to avoid crashing the app bundle.
  return !isValidSupabaseHttpUrl(url) || anonKeyLooksPlaceholder;
}

// Create a chainable mock query builder
function createMockQueryBuilder() {
  const result = { data: [], error: null, count: 0 };
  const builder: any = {
    select: () => builder,
    insert: () => builder,
    update: () => builder,
    delete: () => builder,
    eq: () => builder,
    neq: () => builder,
    gt: () => builder,
    gte: () => builder,
    lt: () => builder,
    lte: () => builder,
    like: () => builder,
    ilike: () => builder,
    is: () => builder,
    in: () => builder,
    contains: () => builder,
    order: () => builder,
    limit: () => builder,
    range: () => builder,
    single: async () => ({ data: null, error: null }),
    maybeSingle: async () => ({ data: null, error: null }),
    then: (resolve: any) => resolve(result),
    data: [],
    error: null,
    count: 0,
  };
  return builder;
}

export function createClient() {
  // In demo mode, return a mock client that does nothing
  if (isDemoMode()) {
    return {
      auth: {
        getUser: async () => ({ data: { user: null }, error: null }),
        signOut: async () => ({ error: null }),
        signInWithPassword: async () => ({ data: { user: null, session: null }, error: { message: 'Account service is not configured in this environment yet.' } }),
        signUp: async () => ({ data: { user: null, session: null }, error: { message: 'Account service is not configured in this environment yet.' } }),
        resetPasswordForEmail: async () => ({ error: { message: 'Account service is not configured in this environment yet.' } }),
        updateUser: async () => ({ data: { user: null }, error: { message: 'Account service is not configured in this environment yet.' } }),
      },
      from: () => createMockQueryBuilder(),
      rpc: async () => ({ data: null, error: { message: 'Demo mode - RPC unavailable' } }),
    } as any;
  }

  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
