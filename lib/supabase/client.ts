'use client';

import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { isAllowedSupabaseUrl } from '@/lib/supabase/url';

type MockQueryResult = { data: unknown[]; error: null; count: 0 };
type MockQueryBuilder = PromiseLike<MockQueryResult> & {
  select: (columns?: string, options?: { head?: boolean; count?: 'exact' | 'planned' | 'estimated' }) => MockQueryBuilder;
  insert: (values: unknown | unknown[], options?: { count?: 'exact' | 'planned' | 'estimated'; defaultToNull?: boolean }) => MockQueryBuilder;
  update: (values: Record<string, unknown>, options?: { count?: 'exact' | 'planned' | 'estimated' }) => MockQueryBuilder;
  delete: (options?: { count?: 'exact' | 'planned' | 'estimated' }) => MockQueryBuilder;
  eq: (column: string, value: unknown) => MockQueryBuilder;
  neq: (column: string, value: unknown) => MockQueryBuilder;
  gt: (column: string, value: unknown) => MockQueryBuilder;
  gte: (column: string, value: unknown) => MockQueryBuilder;
  lt: (column: string, value: unknown) => MockQueryBuilder;
  lte: (column: string, value: unknown) => MockQueryBuilder;
  like: (column: string, pattern: string) => MockQueryBuilder;
  ilike: (column: string, pattern: string) => MockQueryBuilder;
  is: (column: string, value: null | boolean) => MockQueryBuilder;
  in: (column: string, values: readonly unknown[]) => MockQueryBuilder;
  contains: (column: string, value: string | readonly unknown[] | Record<string, unknown>) => MockQueryBuilder;
  order: (column: string, options?: { ascending?: boolean; nullsFirst?: boolean; referencedTable?: string }) => MockQueryBuilder;
  limit: (count: number, options?: { referencedTable?: string }) => MockQueryBuilder;
  range: (from: number, to: number, options?: { referencedTable?: string }) => MockQueryBuilder;
  single: () => Promise<{ data: null; error: null }>;
  maybeSingle: () => Promise<{ data: null; error: null }>;
};

type DemoClient = {
  auth: {
    getUser: () => Promise<{ data: { user: null }; error: null }>;
    signOut: () => Promise<{ error: null }>;
    signInWithPassword: () => Promise<{ data: { user: null; session: null }; error: { message: string } }>;
    signUp: () => Promise<{ data: { user: null; session: null }; error: { message: string } }>;
    resetPasswordForEmail: () => Promise<{ data: null; error: { message: string } }>;
  };
  from: (relation: string) => MockQueryBuilder;
  rpc: (fn: string, args?: Record<string, unknown>, options?: { head?: boolean; get?: boolean; count?: 'exact' | 'planned' | 'estimated' }) => MockQueryBuilder;
};

function isDemoMode(): boolean {
  const url = normalizeEnvironmentValue(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const anonKey = normalizeEnvironmentValue(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  return !url || !anonKey || anonKey.includes('placeholder') || !isAllowedSupabaseUrl(url);
}

function normalizeEnvironmentValue(value: string | undefined): string {
  return (value ?? '').trim().replace(/\\n/g, '').replace(/\n/g, '');
}

function createMockQueryBuilder(): MockQueryBuilder {
  const result: MockQueryResult = { data: [], error: null, count: 0 };
  const builder: MockQueryBuilder = {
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
    then: (onfulfilled, onrejected) =>
      Promise.resolve(result).then(onfulfilled, onrejected),
  };
  return builder;
}

function createDemoClient(): DemoClient {
  const demoError = { message: 'Demo mode - authentication disabled' };
  return {
    auth: {
      getUser: async () => ({ data: { user: null }, error: null }),
      signOut: async () => ({ error: null }),
      signInWithPassword: async () => ({
        data: { user: null, session: null },
        error: demoError,
      }),
      signUp: async () => ({
        data: { user: null, session: null },
        error: demoError,
      }),
      resetPasswordForEmail: async () => ({ error: demoError, data: null }),
    },
    from: () => createMockQueryBuilder(),
    rpc: () => createMockQueryBuilder(),
  };
}

export function createClient(): SupabaseClient | DemoClient {
  if (isDemoMode()) return createDemoClient();

  return createBrowserClient(
    normalizeEnvironmentValue(process.env.NEXT_PUBLIC_SUPABASE_URL),
    normalizeEnvironmentValue(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  );
}
