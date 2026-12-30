import crypto from 'node:crypto';

export type PhonePeEnv = 'sandbox' | 'production';

export interface PhonePeConfig {
  env: PhonePeEnv;
  clientId: string;
  clientSecret: string;
  clientVersion: string;
  webhookUsername: string;
  webhookPassword: string;
  oauthUrl: string;
  apiBaseUrl: string;
}

const SANDBOX_API_BASE = 'https://api-preprod.phonepe.com/apis/pg-sandbox';
const PROD_API_BASE = 'https://api.phonepe.com/apis/pg';
const PROD_IDENTITY_BASE = 'https://api.phonepe.com/apis/identity-manager';

export const PHONEPE_MERCHANT_ORDER_PATTERN = /^RNPP-[A-Z0-9-]{8,48}$/;

export function getPhonePeEnv(): PhonePeEnv {
  const raw = String(process.env.PHONEPE_ENV || 'sandbox').trim().toLowerCase();
  return raw === 'production' || raw === 'prod' || raw === 'live' ? 'production' : 'sandbox';
}

export function getPhonePeConfig(): PhonePeConfig | null {
  const clientId = String(process.env.PHONEPE_CLIENT_ID || '').trim();
  const clientSecret = String(process.env.PHONEPE_CLIENT_SECRET || '').trim();
  const clientVersion = String(process.env.PHONEPE_CLIENT_VERSION || '1').trim() || '1';
  const webhookUsername = String(process.env.PHONEPE_WEBHOOK_USERNAME || '').trim();
  const webhookPassword = String(process.env.PHONEPE_WEBHOOK_PASSWORD || '').trim();

  if (
    !clientId ||
    !clientSecret ||
    /placeholder/i.test(clientId) ||
    /placeholder/i.test(clientSecret)
  ) {
    return null;
  }

  const env = getPhonePeEnv();
  return {
    env,
    clientId,
    clientSecret,
    clientVersion,
    webhookUsername,
    webhookPassword,
    oauthUrl:
      env === 'production'
        ? `${PROD_IDENTITY_BASE}/v1/oauth/token`
        : `${SANDBOX_API_BASE}/v1/oauth/token`,
    apiBaseUrl: env === 'production' ? PROD_API_BASE : SANDBOX_API_BASE,
  };
}

export function isPhonePeConfigured(): boolean {
  return getPhonePeConfig() !== null;
}

/**
 * Generates an unguessable, URL-safe PhonePe merchantOrderId containing only
 * uppercase letters, digits, and hyphens (zero SQL LIKE wildcard characters).
 */
export function generateMerchantOrderId(): string {
  const stamp = Date.now().toString(36).toUpperCase();
  const nonce = crypto.randomBytes(6).toString('hex').toUpperCase();
  return `RNPP-${stamp}-${nonce}`;
}

export function extractPhonePeMerchantOrderId(notes: string | null | undefined): string {
  if (!notes) return '';
  const match = notes.match(/^PhonePe Merchant Order ID:\s*([A-Z0-9-]+)\s*$/im);
  return match?.[1]?.trim() || '';
}

export function isAllowedPhonePeRedirectUrl(rawUrl: unknown): rawUrl is string {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'phonepe.com' || host.endsWith('.phonepe.com');
  } catch {
    return false;
  }
}

export function resolveSiteOrigin(requestOriginHeader?: string | null, hostHeader?: string | null): string | null {
  const candidates = [
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.NEXT_PUBLIC_APP_URL,
    requestOriginHeader,
    hostHeader ? `https://${hostHeader}` : '',
  ];

  for (const raw of candidates) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && parsed.hostname === 'localhost')) {
        return parsed.origin;
      }
    } catch {
      continue;
    }
  }
  return null;
}

// Lightweight in-memory OAuth token cache scoped per environment/clientId.
let cachedToken: { key: string; token: string; expiresAtMs: number } | null = null;

export async function getPhonePeAccessToken(config: PhonePeConfig): Promise<string> {
  const cacheKey = `${config.env}:${config.clientId}:${config.clientVersion}`;
  if (cachedToken && cachedToken.key === cacheKey && cachedToken.expiresAtMs > Date.now() + 60_000) {
    return cachedToken.token;
  }

  const form = new URLSearchParams({
    client_id: config.clientId,
    client_version: config.clientVersion,
    client_secret: config.clientSecret,
    grant_type: 'client_credentials',
  });

  const response = await fetch(config.oauthUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
    cache: 'no-store',
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`PhonePe auth failed (${response.status}): ${errText.slice(0, 160)}`);
  }

  const data = (await response.json()) as {
    access_token?: string;
    expires_at?: number;
    expires_in?: number;
  };

  if (!data?.access_token || typeof data.access_token !== 'string') {
    throw new Error('PhonePe auth response did not include an access token.');
  }

  const expiresAtMs =
    typeof data.expires_at === 'number' && data.expires_at > 1_000_000_000
      ? data.expires_at * 1000
      : Date.now() + (typeof data.expires_in === 'number' ? data.expires_in * 1000 : 300_000);

  cachedToken = {
    key: cacheKey,
    token: data.access_token,
    expiresAtMs,
  };

  return data.access_token;
}

export interface PhonePePayResult {
  orderId?: string;
  state?: string;
  redirectUrl: string;
}

export async function createPhonePeCheckoutPayment(
  config: PhonePeConfig,
  params: {
    merchantOrderId: string;
    amountPaise: number;
    redirectUrl: string;
    message: string;
  }
): Promise<PhonePePayResult> {
  if (!PHONEPE_MERCHANT_ORDER_PATTERN.test(params.merchantOrderId)) {
    throw new Error('Invalid merchant order ID.');
  }
  if (!Number.isInteger(params.amountPaise) || params.amountPaise < 100) {
    throw new Error('Invalid payment amount.');
  }

  const token = await getPhonePeAccessToken(config);
  const response = await fetch(`${config.apiBaseUrl}/checkout/v2/pay`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `O-Bearer ${token}`,
    },
    body: JSON.stringify({
      merchantOrderId: params.merchantOrderId,
      amount: params.amountPaise,
      expireAfter: 1200,
      paymentFlow: {
        type: 'PG_CHECKOUT',
        message: params.message.slice(0, 100),
        merchantUrls: {
          redirectUrl: params.redirectUrl,
        },
      },
    }),
    cache: 'no-store',
  });

  const payload = (await response.json().catch(() => null)) as {
    orderId?: string;
    state?: string;
    redirectUrl?: string;
    message?: string;
    code?: string;
  } | null;

  if (!response.ok || !payload || !isAllowedPhonePeRedirectUrl(payload.redirectUrl)) {
    throw new Error(
      payload?.message || payload?.code || `PhonePe payment initiation failed (${response.status}).`
    );
  }

  return {
    orderId: payload.orderId,
    state: payload.state,
    redirectUrl: payload.redirectUrl,
  };
}

export interface PhonePeOrderStatusResult {
  orderId?: string;
  state: 'COMPLETED' | 'FAILED' | 'PENDING' | string;
  amountPaise: number;
  transactionId: string;
  paymentMode: string;
}

export async function fetchPhonePeOrderStatus(
  config: PhonePeConfig,
  merchantOrderId: string
): Promise<PhonePeOrderStatusResult> {
  if (!PHONEPE_MERCHANT_ORDER_PATTERN.test(merchantOrderId)) {
    throw new Error('Invalid merchant order ID.');
  }

  const token = await getPhonePeAccessToken(config);
  const response = await fetch(
    `${config.apiBaseUrl}/checkout/v2/order/${encodeURIComponent(merchantOrderId)}/status?details=true`,
    {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `O-Bearer ${token}`,
      },
      cache: 'no-store',
    }
  );

  const payload = (await response.json().catch(() => null)) as {
    orderId?: string;
    state?: string;
    amount?: number;
    paymentDetails?: Array<{
      transactionId?: string;
      paymentMode?: string;
      state?: string;
      amount?: number;
    }>;
    message?: string;
    code?: string;
  } | null;

  if (!response.ok || !payload) {
    throw new Error(
      payload?.message || payload?.code || `PhonePe status check failed (${response.status}).`
    );
  }

  const attempts = Array.isArray(payload.paymentDetails) ? payload.paymentDetails : [];
  const preferredAttempt =
    attempts.find((item) => item.state === 'COMPLETED') || attempts[attempts.length - 1];

  return {
    orderId: payload.orderId,
    state: String(payload.state || 'PENDING').toUpperCase(),
    amountPaise: Number(payload.amount || 0),
    transactionId: String(preferredAttempt?.transactionId || payload.orderId || '').trim(),
    paymentMode: String(preferredAttempt?.paymentMode || '').trim(),
  };
}

/**
 * Verifies PhonePe Standard Checkout v2 webhook Authorization header:
 * SHA256("<username>:<password>") in lowercase hex, compared in constant time.
 */
export function verifyPhonePeWebhookAuth(
  authorizationHeader: string | null,
  username: string,
  password: string
): boolean {
  if (!authorizationHeader || !username || !password) return false;
  const incoming = authorizationHeader.trim().toLowerCase();
  const expected = crypto
    .createHash('sha256')
    .update(`${username}:${password}`, 'utf8')
    .digest('hex')
    .toLowerCase();

  const a = Buffer.from(incoming, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Safely appends or updates a single key-value status line inside orders.notes
 * while preserving the existing guest email & order metadata lines.
 */
export function mergeOrderPaymentNote(
  existingNotes: string | null | undefined,
  updates: {
    optionLabel?: string;
    paymentReference?: string;
    phonePeOrderId?: string;
  }
): string {
  const lines = String(existingNotes || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const setLine = (prefix: string, fullLine: string) => {
    const idx = lines.findIndex((line) => line.toLowerCase().startsWith(prefix.toLowerCase()));
    if (idx >= 0) {
      lines[idx] = fullLine;
    } else {
      lines.push(fullLine);
    }
  };

  if (updates.optionLabel) {
    setLine('Payment Option:', `Payment Option: ${updates.optionLabel}`);
  }
  if (updates.phonePeOrderId) {
    setLine('PhonePe Order ID:', `PhonePe Order ID: ${updates.phonePeOrderId}`);
  }
  if (updates.paymentReference) {
    setLine('Payment Ref / UTR:', `Payment Ref / UTR: ${updates.paymentReference}`);
  }

  return lines.join('\n');
}
