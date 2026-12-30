const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isEmailIdentifier(value: string): boolean {
  return EMAIL_PATTERN.test(value.trim());
}

/**
 * Normalizes a phone number into E.164 format.
 * Defaults 10-digit Indian mobile numbers (e.g. 9876543210) to +919876543210.
 */
export function normalizePhoneToE164(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');

  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    return `+91${digits}`;
  }
  if (digits.length === 11 && digits.startsWith('0') && /^[6-9]\d{9}$/.test(digits.slice(1))) {
    return `+91${digits.slice(1)}`;
  }
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]\d{9}$/.test(digits.slice(2))) {
    return `+${digits}`;
  }
  if (hasPlus && digits.length >= 8 && digits.length <= 15) {
    return `+${digits}`;
  }
  if (!hasPlus && digits.length >= 10 && digits.length <= 15) {
    return `+${digits}`;
  }
  return null;
}

export function getPhoneLookupCandidates(e164: string): string[] {
  const digits = e164.replace(/\D/g, '');
  const set = new Set<string>([e164, digits]);
  if (digits.startsWith('91') && digits.length === 12) {
    const local10 = digits.slice(2);
    set.add(local10);
    set.add(`0${local10}`);
    set.add(`+91 ${local10}`);
  }
  return [...set];
}

export function sanitizeRedirectPath(
  rawRedirect: string | null | undefined,
  options?: { allowAdmin?: boolean }
): string {
  const fallback = '/account';
  if (!rawRedirect || typeof rawRedirect !== 'string') return fallback;
  if (!rawRedirect.startsWith('/') || rawRedirect.startsWith('//')) return fallback;
  if (!options?.allowAdmin && (rawRedirect.startsWith('/admin') || rawRedirect.startsWith('/dashboard'))) {
    return fallback;
  }
  return rawRedirect;
}
