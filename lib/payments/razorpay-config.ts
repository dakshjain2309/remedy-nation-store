import 'server-only';

import { getCloudflareContext } from '@opennextjs/cloudflare';

export interface RazorpayRuntimeConfig {
  keyId: string;
  keySecret: string;
  webhookSecret: string;
  supabaseUrl: string;
  serviceRoleKey: string;
}

export async function getRazorpayRuntimeConfig(): Promise<RazorpayRuntimeConfig> {
  let bindings: Record<string, unknown> = {};
  try {
    const context = await getCloudflareContext({ async: true });
    bindings = context.env as Record<string, unknown>;
  } catch {
    // Local Next.js development does not always have a Cloudflare context.
  }

  const getValue = (key: string) =>
    String(bindings[key] ?? process.env[key] ?? '').trim();
  return {
    keyId: getValue('RAZORPAY_KEY_ID'),
    keySecret: getValue('RAZORPAY_KEY_SECRET'),
    webhookSecret: getValue('RAZORPAY_WEBHOOK_SECRET'),
    supabaseUrl: getValue('NEXT_PUBLIC_SUPABASE_URL'),
    serviceRoleKey: getValue('SUPABASE_SERVICE_ROLE_KEY'),
  };
}
