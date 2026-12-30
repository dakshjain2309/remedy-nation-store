import { round2 } from './gst.ts';
import type { ErpReconciliationItem, ReconciliationStatus } from './types.ts';

export interface ReconciliationRecord {
  gstin: string;
  invoice_number: string;
  invoice_date: string;
  taxable_value: number;
  gst_amount: number;
}

function normalizeInvNumber(inv: string): string {
  return inv.trim().toUpperCase().replace(/[\s\-_/]+/g, '');
}

function normalizeGstin(gstin: string): string {
  return gstin.trim().toUpperCase().replace(/\s+/g, '');
}

/**
 * Reconciles internal register rows against imported external supplier / GSTR-2B rows.
 * Flags matched, partially matched, mismatched, missing, and duplicate invoices without
 * automatically declaring Input Tax Credit (ITC) eligibility.
 */
export function reconcileGstRecords(
  internalRows: ReconciliationRecord[],
  externalRows: ReconciliationRecord[],
  tolerance: number = 1
): {
  items: ErpReconciliationItem[];
  summary: {
    matched_count: number;
    partial_count: number;
    mismatched_count: number;
    missing_count: number;
    duplicate_count: number;
  };
} {
  const items: ErpReconciliationItem[] = [];
  const extSeen = new Map<string, number>();
  const extByKey = new Map<string, ReconciliationRecord[]>();

  for (const row of externalRows) {
    const key = normalizeInvNumber(row.invoice_number);
    extSeen.set(key, (extSeen.get(key) || 0) + 1);
    const list = extByKey.get(key) || [];
    list.push(row);
    extByKey.set(key, list);
  }

  const matchedExtKeys = new Set<string>();
  let seq = 1;

  for (const intRow of internalRows) {
    const key = normalizeInvNumber(intRow.invoice_number);
    const extMatches = extByKey.get(key) || [];

    if (extMatches.length === 0) {
      items.push({
        id: `rec-${seq++}`,
        gstin: intRow.gstin,
        invoice_number: intRow.invoice_number,
        invoice_date: intRow.invoice_date,
        internal_taxable: round2(intRow.taxable_value),
        external_taxable: null,
        internal_gst: round2(intRow.gst_amount),
        external_gst: null,
        status: 'missing',
        notes: 'Present in internal books, missing in uploaded external/GSTR-2B file.',
      });
      continue;
    }

    matchedExtKeys.add(key);

    if (extMatches.length > 1) {
      const first = extMatches[0];
      items.push({
        id: `rec-${seq++}`,
        gstin: intRow.gstin || first.gstin,
        invoice_number: intRow.invoice_number,
        invoice_date: intRow.invoice_date,
        internal_taxable: round2(intRow.taxable_value),
        external_taxable: round2(first.taxable_value),
        internal_gst: round2(intRow.gst_amount),
        external_gst: round2(first.gst_amount),
        status: 'duplicate',
        notes: `Appears ${extMatches.length} times in uploaded file. Review before taking any ITC action.`,
      });
      continue;
    }

    const ext = extMatches[0];
    const gstinMatch =
      !intRow.gstin || !ext.gstin
        ? true
        : normalizeGstin(intRow.gstin) === normalizeGstin(ext.gstin);
    const taxableDiff = Math.abs(round2(intRow.taxable_value - ext.taxable_value));
    const gstDiff = Math.abs(round2(intRow.gst_amount - ext.gst_amount));

    let status: ReconciliationStatus = 'matched';
    const notes: string[] = [];

    if (!gstinMatch) {
      status = 'mismatched';
      notes.push(`GSTIN mismatch (internal ${intRow.gstin} vs external ${ext.gstin}).`);
    }
    if (taxableDiff > tolerance || gstDiff > tolerance) {
      if (taxableDiff <= 50 && gstDiff <= 10 && gstinMatch) {
        status = 'partially_matched';
        notes.push(
          `Minor value variance: taxable Δ₹${taxableDiff.toFixed(2)}, GST Δ₹${gstDiff.toFixed(2)}.`
        );
      } else {
        status = 'mismatched';
        notes.push(
          `Value mismatch: taxable Δ₹${taxableDiff.toFixed(2)}, GST Δ₹${gstDiff.toFixed(2)}.`
        );
      }
    } else if (gstinMatch) {
      notes.push('Invoice number, GSTIN, taxable value, and GST match within tolerance.');
    }

    items.push({
      id: `rec-${seq++}`,
      gstin: intRow.gstin || ext.gstin,
      invoice_number: intRow.invoice_number,
      invoice_date: intRow.invoice_date || ext.invoice_date,
      internal_taxable: round2(intRow.taxable_value),
      external_taxable: round2(ext.taxable_value),
      internal_gst: round2(intRow.gst_amount),
      external_gst: round2(ext.gst_amount),
      status,
      notes: notes.join(' '),
    });
  }

  // Flag external invoices missing from internal books
  for (const ext of externalRows) {
    const key = normalizeInvNumber(ext.invoice_number);
    if (matchedExtKeys.has(key)) continue;
    const isDup = (extSeen.get(key) || 0) > 1;
    items.push({
      id: `rec-${seq++}`,
      gstin: ext.gstin,
      invoice_number: ext.invoice_number,
      invoice_date: ext.invoice_date,
      internal_taxable: null,
      external_taxable: round2(ext.taxable_value),
      internal_gst: null,
      external_gst: round2(ext.gst_amount),
      status: isDup ? 'duplicate' : 'missing',
      notes: isDup
        ? 'Duplicate invoice found in uploaded file and absent in internal books.'
        : 'Present in uploaded external/GSTR-2B file, missing in internal register.',
    });
  }

  return {
    items,
    summary: {
      matched_count: items.filter((i) => i.status === 'matched').length,
      partial_count: items.filter((i) => i.status === 'partially_matched').length,
      mismatched_count: items.filter((i) => i.status === 'mismatched').length,
      missing_count: items.filter((i) => i.status === 'missing').length,
      duplicate_count: items.filter((i) => i.status === 'duplicate').length,
    },
  };
}
