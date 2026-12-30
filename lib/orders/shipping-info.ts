export type OrderShippingInfo = {
  carrier: string;
  tracking_number: string;
  tracking_url: string;
  estimated_delivery: string;
  shipping_notes: string;
  shipped_at: string;
};

const CARRIER_PREFIX = 'Shipping Carrier:';
const TRACKING_NUMBER_PREFIX = 'Tracking Number:';
const TRACKING_URL_PREFIX = 'Tracking URL:';
const ESTIMATED_DELIVERY_PREFIX = 'Estimated Delivery:';
const SHIPPING_NOTES_PREFIX = 'Shipping Notes:';
const SHIPPED_AT_PREFIX = 'Shipped At:';

const SHIPPING_PREFIXES = [
  CARRIER_PREFIX,
  TRACKING_NUMBER_PREFIX,
  TRACKING_URL_PREFIX,
  ESTIMATED_DELIVERY_PREFIX,
  SHIPPING_NOTES_PREFIX,
  SHIPPED_AT_PREFIX,
];

function sanitizeSingleLine(value: string, maxLength: number): string {
  return value
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

function encodeNotesValue(value: string, maxLength: number): string {
  return value
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]+/g, ' ')
    .trim()
    .slice(0, maxLength)
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n');
}

function decodeNotesValue(value: string): string {
  let result = '';
  for (let i = 0; i < value.length; i += 1) {
    if (value[i] === '\\' && i + 1 < value.length) {
      const next = value[i + 1];
      if (next === 'n') {
        result += '\n';
        i += 1;
        continue;
      }
      if (next === '\\') {
        result += '\\';
        i += 1;
        continue;
      }
    }
    result += value[i];
  }
  return result.trim();
}

export function isSafeHttpsTrackingUrl(value: string): boolean {
  if (!value) return true;
  if (value.length > 2048 || !/^[\x21-\x7e]+$/.test(value)) return false;
  try {
    const parsed = new URL(value);
    return (
      parsed.protocol === 'https:' &&
      Boolean(parsed.hostname) &&
      !parsed.username &&
      !parsed.password
    );
  } catch {
    return false;
  }
}

export function extractOrderShippingInfo(notes: string | null | undefined): OrderShippingInfo {
  const empty: OrderShippingInfo = {
    carrier: '',
    tracking_number: '',
    tracking_url: '',
    estimated_delivery: '',
    shipping_notes: '',
    shipped_at: '',
  };
  if (!notes) return empty;

  const lines = notes.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.startsWith(CARRIER_PREFIX)) {
      empty.carrier = line.slice(CARRIER_PREFIX.length).trim();
    } else if (line.startsWith(TRACKING_NUMBER_PREFIX)) {
      empty.tracking_number = line.slice(TRACKING_NUMBER_PREFIX.length).trim();
    } else if (line.startsWith(TRACKING_URL_PREFIX)) {
      const candidate = line.slice(TRACKING_URL_PREFIX.length).trim();
      empty.tracking_url = isSafeHttpsTrackingUrl(candidate) ? candidate : '';
    } else if (line.startsWith(ESTIMATED_DELIVERY_PREFIX)) {
      empty.estimated_delivery = line.slice(ESTIMATED_DELIVERY_PREFIX.length).trim();
    } else if (line.startsWith(SHIPPING_NOTES_PREFIX)) {
      empty.shipping_notes = decodeNotesValue(line.slice(SHIPPING_NOTES_PREFIX.length).trim());
    } else if (line.startsWith(SHIPPED_AT_PREFIX)) {
      empty.shipped_at = line.slice(SHIPPED_AT_PREFIX.length).trim();
    }
  }
  return empty;
}

export function hasOrderShippingInfo(info: OrderShippingInfo | null | undefined): boolean {
  if (!info) return false;
  return Boolean(
    info.carrier.trim() ||
      info.tracking_number.trim() ||
      info.tracking_url.trim() ||
      info.estimated_delivery.trim() ||
      info.shipping_notes.trim()
  );
}

export function mergeOrderShippingInfo(
  existingNotes: string | null | undefined,
  input: Partial<OrderShippingInfo>
): string {
  const preservedLines = (existingNotes || '')
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => {
      const trimmed = line.trim();
      if (!trimmed) return false;
      return !SHIPPING_PREFIXES.some((prefix) => trimmed.startsWith(prefix));
    });

  const carrier = sanitizeSingleLine(input.carrier || '', 80);
  const trackingNumber = sanitizeSingleLine(input.tracking_number || '', 80);
  const trackingUrl = sanitizeSingleLine(input.tracking_url || '', 2048);
  const estimatedDelivery = sanitizeSingleLine(input.estimated_delivery || '', 80);
  const shippingNotes = encodeNotesValue(input.shipping_notes || '', 500);
  const shippedAt = sanitizeSingleLine(input.shipped_at || '', 40);

  const shippingLines: string[] = [];
  if (carrier) shippingLines.push(`${CARRIER_PREFIX} ${carrier}`);
  if (trackingNumber) shippingLines.push(`${TRACKING_NUMBER_PREFIX} ${trackingNumber}`);
  if (trackingUrl && isSafeHttpsTrackingUrl(trackingUrl)) {
    shippingLines.push(`${TRACKING_URL_PREFIX} ${trackingUrl}`);
  }
  if (estimatedDelivery) {
    shippingLines.push(`${ESTIMATED_DELIVERY_PREFIX} ${estimatedDelivery}`);
  }
  if (shippingNotes) {
    shippingLines.push(`${SHIPPING_NOTES_PREFIX} ${shippingNotes}`);
  }
  if (shippedAt && shippingLines.length > 0) {
    shippingLines.push(`${SHIPPED_AT_PREFIX} ${shippedAt}`);
  }

  return [...preservedLines, ...shippingLines].join('\n');
}
