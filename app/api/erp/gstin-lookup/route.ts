import { NextRequest, NextResponse } from 'next/server';
import { requireStoreAdmin } from '@/lib/admin/authorization';
import { validateGSTIN } from '@/lib/erp/gst';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

interface NormalizedGstinDetails {
  gstin: string;
  legal_name: string;
  trade_name: string;
  status: string;
  taxpayer_type: string;
  registration_date: string;
  state_code: string;
  state_name: string;
  pan: string;
  address: string;
  city: string;
  pin_code: string;
  constitution: string;
}

const PRIVATE_HOST_PATTERN =
  /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?|0\.0\.0\.0)/i;

function isSafeExternalHttpsEndpoint(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (PRIVATE_HOST_PATTERN.test(parsed.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

function buildProviderUrl(gstin: string): { url: string; provider: string } | null {
  const apiKey = String(process.env.GSTIN_API_KEY || '').trim();
  const provider = String(process.env.GSTIN_API_PROVIDER || 'gstincheck')
    .trim()
    .toLowerCase();
  const customTemplate = String(process.env.GSTIN_API_URL_TEMPLATE || '').trim();

  if (!apiKey) return null;

  if (provider === 'custom' && customTemplate) {
    if (!customTemplate.includes('{GSTIN}')) return null;
    const built = customTemplate
      .replaceAll('{GSTIN}', encodeURIComponent(gstin))
      .replaceAll('{API_KEY}', encodeURIComponent(apiKey));
    return isSafeExternalHttpsEndpoint(built) ? { url: built, provider: 'custom' } : null;
  }

  if (provider === 'appyflow') {
    const url = `https://appyflow.in/api/verifyGST?key_secret=${encodeURIComponent(
      apiKey
    )}&gstNo=${encodeURIComponent(gstin)}`;
    return { url, provider: 'appyflow' };
  }

  // Default: GSTINCheck (https://gstincheck.co.in)
  const url = `https://sheet.gstincheck.co.in/check/${encodeURIComponent(
    apiKey
  )}/${encodeURIComponent(gstin)}`;
  return { url, provider: 'gstincheck' };
}

function pickString(obj: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim()) return val.trim();
  }
  return '';
}

function formatAddressObject(addr: unknown): { address: string; city: string; pin: string } {
  if (!addr || typeof addr !== 'object' || Array.isArray(addr)) {
    return {
      address: typeof addr === 'string' ? addr.trim() : '',
      city: '',
      pin: '',
    };
  }
  const rec = addr as Record<string, unknown>;
  const nested =
    rec.addr && typeof rec.addr === 'object' && !Array.isArray(rec.addr)
      ? (rec.addr as Record<string, unknown>)
      : rec;

  const parts = [
    pickString(nested, 'bnm', 'bno', 'flno'),
    pickString(nested, 'st', 'street'),
    pickString(nested, 'loc', 'locality'),
    pickString(nested, 'dst', 'district'),
    pickString(nested, 'stcd', 'state'),
  ].filter(Boolean);

  const city = pickString(nested, 'loc', 'dst', 'city');
  const pin = pickString(nested, 'pncd', 'pincode', 'pin_code');
  const combined = pickString(rec, 'adr') || parts.join(', ');

  return {
    address: combined,
    city,
    pin,
  };
}

function normalizePayload(
  payload: unknown,
  offline: ReturnType<typeof validateGSTIN>
): NormalizedGstinDetails | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const root = payload as Record<string, unknown>;

  // Unwrap common provider envelopes: { data: {...} } or { taxpayerInfo: {...} }
  const inner =
    (root.taxpayerInfo && typeof root.taxpayerInfo === 'object'
      ? (root.taxpayerInfo as Record<string, unknown>)
      : null) ??
    (root.data && typeof root.data === 'object' && !Array.isArray(root.data)
      ? (root.data as Record<string, unknown>)
      : null) ??
    root;

  if (root.flag === false || root.error === true) {
    return null;
  }

  const legalName = pickString(inner, 'lgnm', 'legalName', 'legal_name');
  const tradeName = pickString(inner, 'tradeNam', 'tradeName', 'trade_name') || legalName;
  if (!legalName && !tradeName) return null;

  const addrInfo = formatAddressObject(inner.pradr ?? inner.address);

  return {
    gstin: pickString(inner, 'gstin', 'GSTIN') || offline.normalized,
    legal_name: legalName || tradeName,
    trade_name: tradeName || legalName,
    status: pickString(inner, 'sts', 'status') || 'Unknown',
    taxpayer_type: pickString(inner, 'dty', 'taxpayerType', 'taxpayer_type'),
    registration_date: pickString(inner, 'rgdt', 'registrationDate', 'registration_date'),
    state_code: offline.stateCode || offline.normalized.slice(0, 2),
    state_name: offline.stateName || pickString(inner, 'stcd', 'state'),
    pan: offline.pan || offline.normalized.slice(2, 12),
    address: addrInfo.address,
    city: addrInfo.city,
    pin_code: addrInfo.pin,
    constitution: pickString(inner, 'ctb', 'constitution'),
  };
}

export async function GET(request: NextRequest) {
  try {
    await requireStoreAdmin();
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unauthorized';
    const status = message.includes('authentication') ? 401 : 403;
    return NextResponse.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store' } });
  }

  const gstinParam = request.nextUrl.searchParams.get('gstin') || '';
  const offline = validateGSTIN(gstinParam);

  if (!offline.valid) {
    return NextResponse.json(
      {
        configured: Boolean(String(process.env.GSTIN_API_KEY || '').trim()),
        verifiedLive: false,
        offline,
        error: offline.errors[0] || 'Invalid GSTIN format or checksum.',
      },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const target = buildProviderUrl(offline.normalized);
  if (!target) {
    return NextResponse.json(
      {
        configured: false,
        verifiedLive: false,
        offline,
        message:
          'Offline checksum passed. Add GSTIN_API_KEY (and optional GSTIN_API_PROVIDER) in server environment variables to fetch live B2B business details.',
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const upstream = await fetch(target.url, {
      method: 'GET',
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
      headers: { Accept: 'application/json' },
    });

    if (!upstream.ok) {
      return NextResponse.json(
        {
          configured: true,
          verifiedLive: false,
          provider: target.provider,
          offline,
          error: `GSTIN provider returned HTTP ${upstream.status}. Verify your GSTIN_API_KEY and quota.`,
        },
        { status: 502, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const payload = (await upstream.json()) as unknown;
    const details = normalizePayload(payload, offline);

    if (!details) {
      return NextResponse.json(
        {
          configured: true,
          verifiedLive: false,
          provider: target.provider,
          offline,
          error: 'No active taxpayer record was returned for this GSTIN.',
        },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return NextResponse.json(
      {
        configured: true,
        verifiedLive: true,
        provider: target.provider,
        offline,
        details,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('GSTIN lookup request failed:', err);
    return NextResponse.json(
      {
        configured: true,
        verifiedLive: false,
        provider: target.provider,
        offline,
        error: 'Unable to reach the GSTIN lookup service right now. Please try again.',
      },
      { status: 502, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
