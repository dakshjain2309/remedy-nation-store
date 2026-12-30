import type { ErpDocumentType } from './types.ts';

export type DocNumberSeries = ErpDocumentType | 'purchase_invoice' | 'expense' | 'journal';

export function getIndianFinancialYear(dateInput: string | Date, startMonth: number = 4): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) {
    const now = new Date();
    return getIndianFinancialYear(now, startMonth);
  }
  const month = d.getMonth() + 1; // 1..12
  const year = d.getFullYear();
  const fyStart = month >= startMonth ? year : year - 1;
  const fyEndShort = String((fyStart + 1) % 100).padStart(2, '0');
  return `${fyStart}-${fyEndShort}`;
}

export function formatDocumentNumber(params: {
  prefix: string;
  financialYear: string;
  sequence: number;
  formatTemplate?: string;
  padLength?: number;
}): string {
  const template = (params.formatTemplate || '{PREFIX}/{FY}/{SEQ}').trim();
  const pad = Math.min(8, Math.max(2, params.padLength ?? 4));
  const seq = String(Math.max(1, Math.floor(params.sequence))).padStart(pad, '0');
  const fyShort = params.financialYear.replace(/^20/, '');
  return template
    .replaceAll('{PREFIX}', params.prefix.trim().toUpperCase())
    .replaceAll('{FY}', params.financialYear)
    .replaceAll('{FY_SHORT}', fyShort)
    .replaceAll('{SEQ}', seq);
}

/**
 * Generates the next unique sequential number in a series while preventing duplicates
 * even if historical numbers were manually inserted.
 */
export function getNextUniqueNumber(params: {
  prefix: string;
  date: string | Date;
  existingNumbers: string[];
  formatTemplate?: string;
  padLength?: number;
  startSequence?: number;
  fyStartMonth?: number;
}): { docNumber: string; financialYear: string; nextSequence: number } {
  const financialYear = getIndianFinancialYear(params.date, params.fyStartMonth ?? 4);
  const existingSet = new Set(params.existingNumbers.map((n) => n.trim().toUpperCase()));
  let seq = Math.max(1, Math.floor(params.startSequence ?? 1));

  let candidate = formatDocumentNumber({
    prefix: params.prefix,
    financialYear,
    sequence: seq,
    formatTemplate: params.formatTemplate,
    padLength: params.padLength,
  });

  // Avoid duplicates strictly
  let guard = 0;
  while (existingSet.has(candidate.toUpperCase()) && guard < 10000) {
    seq += 1;
    guard += 1;
    candidate = formatDocumentNumber({
      prefix: params.prefix,
      financialYear,
      sequence: seq,
      formatTemplate: params.formatTemplate,
      padLength: params.padLength,
    });
  }

  return {
    docNumber: candidate,
    financialYear,
    nextSequence: seq + 1,
  };
}

export type DateRangePreset =
  | 'today'
  | 'yesterday'
  | 'this_week'
  | 'this_month'
  | 'previous_month'
  | 'current_fy'
  | 'previous_fy'
  | 'all'
  | 'custom';

export function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function resolveDateRange(
  preset: DateRangePreset,
  customStart?: string,
  customEnd?: string,
  referenceDate: Date = new Date()
): { start: string; end: string; label: string } {
  const now = new Date(referenceDate);
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

  switch (preset) {
    case 'today': {
      const iso = toIsoDate(now);
      return { start: iso, end: iso, label: 'Today' };
    }
    case 'yesterday': {
      const y = startOfDay(now);
      y.setDate(y.getDate() - 1);
      const iso = toIsoDate(y);
      return { start: iso, end: iso, label: 'Yesterday' };
    }
    case 'this_week': {
      const d = startOfDay(now);
      const day = d.getDay();
      const diff = day === 0 ? -6 : 1 - day;
      d.setDate(d.getDate() + diff);
      return { start: toIsoDate(d), end: toIsoDate(now), label: 'This week' };
    }
    case 'this_month': {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      return { start: toIsoDate(start), end: toIsoDate(end), label: 'This month' };
    }
    case 'previous_month': {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const end = new Date(now.getFullYear(), now.getMonth(), 0);
      return { start: toIsoDate(start), end: toIsoDate(end), label: 'Previous month' };
    }
    case 'current_fy': {
      const month = now.getMonth() + 1;
      const fyStartYear = month >= 4 ? now.getFullYear() : now.getFullYear() - 1;
      return {
        start: `${fyStartYear}-04-01`,
        end: `${fyStartYear + 1}-03-31`,
        label: `FY ${fyStartYear}-${String((fyStartYear + 1) % 100).padStart(2, '0')}`,
      };
    }
    case 'previous_fy': {
      const month = now.getMonth() + 1;
      const fyStartYear = (month >= 4 ? now.getFullYear() : now.getFullYear() - 1) - 1;
      return {
        start: `${fyStartYear}-04-01`,
        end: `${fyStartYear + 1}-03-31`,
        label: `FY ${fyStartYear}-${String((fyStartYear + 1) % 100).padStart(2, '0')}`,
      };
    }
    case 'custom': {
      return {
        start: customStart || '2000-01-01',
        end: customEnd || '2099-12-31',
        label: customStart && customEnd ? `${customStart} to ${customEnd}` : 'Custom range',
      };
    }
    case 'all':
    default:
      return { start: '2000-01-01', end: '2099-12-31', label: 'All time' };
  }
}

export function isDateInRange(dateStr: string, start: string, end: string): boolean {
  const day = dateStr.slice(0, 10);
  return day >= start && day <= end;
}
