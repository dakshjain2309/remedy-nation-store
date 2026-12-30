'use client';

import { useState } from 'react';
import { reconcileGstRecords, type ReconciliationRecord } from '@/lib/erp/reconciliation';
import { downloadExcelSheet, formatINR, parseSpreadsheetFile } from '@/lib/erp/export-excel';
import { useErpStore } from '@/lib/store/erp-store';
import {
  ErpEmptyState,
  ErpKpiGrid,
  ErpNotice,
  ErpPageHeader,
  erpBtnPrimary,
  erpBtnSecondary,
  erpInputCls,
  erpLabelCls,
  useMounted,
} from '@/components/erp/ErpUI';

export default function GstReconciliationPage() {
  const mounted = useMounted();
  const purchases = useErpStore((s) => s.purchases);
  const documents = useErpStore((s) => s.documents);
  const batches = useErpStore((s) => s.reconciliationBatches);
  const saveBatch = useErpStore((s) => s.saveReconciliationBatch);

  const [sourceType, setSourceType] = useState<'gstr2b' | 'supplier_register' | 'sales_register'>('gstr2b');
  const [periodLabel, setPeriodLabel] = useState(new Date().toISOString().slice(0, 7));
  const [activeBatchId, setActiveBatchId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ msg: string; tone: 'success' | 'error' } | null>(null);

  const activeBatch = batches.find((b) => b.id === activeBatchId) || batches[0] || null;

  const handleDownloadSample = async () => {
    await downloadExcelSheet(
      'GST-Reconciliation-Template',
      'External Invoices',
      [
        { header: 'GSTIN', key: 'gstin', width: 20 },
        { header: 'Invoice Number', key: 'invoice_number', width: 22 },
        { header: 'Invoice Date', key: 'invoice_date', width: 15 },
        { header: 'Taxable Value', key: 'taxable_value', width: 16 },
        { header: 'GST Amount', key: 'gst_amount', width: 16 },
      ],
      []
    );
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseSpreadsheetFile(file);
      if (parsed.rows.length === 0) {
        setNotice({ msg: 'The uploaded file has no invoice rows.', tone: 'error' });
        return;
      }

      const pick = (row: Record<string, string>, keys: string[]) => {
        for (const k of keys) {
          const found = Object.keys(row).find((rk) => rk.toLowerCase().includes(k));
          if (found && row[found]) return row[found];
        }
        return '';
      };

      const externalRows: ReconciliationRecord[] = parsed.rows
        .map((r) => ({
          gstin: pick(r, ['gstin']),
          invoice_number: pick(r, ['invoice number', 'invoice no', 'inv', 'bill']),
          invoice_date: pick(r, ['date']),
          taxable_value: Number(pick(r, ['taxable', 'base', 'value']).replace(/[^0-9.-]/g, '')) || 0,
          gst_amount: Number(pick(r, ['gst amount', 'tax', 'gst']).replace(/[^0-9.-]/g, '')) || 0,
        }))
        .filter((r) => r.invoice_number.trim().length > 0);

      const internalRows: ReconciliationRecord[] =
        sourceType === 'sales_register'
          ? documents
              .filter((d) => (d.doc_type === 'tax_invoice' || d.doc_type === 'bill_of_supply') && d.status !== 'cancelled')
              .map((d) => ({
                gstin: d.party_gstin,
                invoice_number: d.doc_number,
                invoice_date: d.issue_date,
                taxable_value: d.taxable_value,
                gst_amount: d.cgst_total + d.sgst_total + d.igst_total,
              }))
          : purchases
              .filter((p) => p.status !== 'cancelled' && p.status !== 'returned')
              .map((p) => ({
                gstin: p.supplier_gstin,
                invoice_number: p.supplier_invoice_number,
                invoice_date: p.purchase_date,
                taxable_value: p.taxable_value,
                gst_amount: p.cgst_total + p.sgst_total + p.igst_total,
              }));

      const result = reconcileGstRecords(internalRows, externalRows);
      const saved = saveBatch({
        batch_name: file.name,
        period_label: periodLabel,
        source_type: sourceType,
        ...result.summary,
        items: result.items,
      });
      setActiveBatchId(saved.id);
      setNotice({
        msg: `Reconciled ${externalRows.length} uploaded row(s) against ${internalRows.length} internal record(s). Review mismatches before claiming ITC.`,
        tone: 'success',
      });
    } catch {
      setNotice({ msg: 'Could not read Excel/CSV file. Please use the template format.', tone: 'error' });
    }
    e.target.value = '';
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
      <ErpPageHeader
        title="GST Reconciliation"
        description="Import Excel/CSV supplier or GSTR-2B data to detect matched, partially matched, mismatched, missing, and duplicate invoices. Does not automatically declare ITC eligibility."
        actions={
          <button type="button" onClick={handleDownloadSample} className={erpBtnSecondary}>
            Download template
          </button>
        }
      />

      <ErpNotice message={notice?.msg ?? null} tone={notice?.tone} onClose={() => setNotice(null)} />

      <div className="mt-5 grid grid-cols-1 gap-4 rounded-xl border border-[#e5e5e0] bg-white p-5 dark:border-[#2a2f2c] dark:bg-[#181b19] sm:grid-cols-4">
        <div>
          <label className={erpLabelCls}>Comparison source</label>
          <select value={sourceType} onChange={(e) => setSourceType(e.target.value as typeof sourceType)} className={erpInputCls}>
            <option value="gstr2b">GSTR-2B vs Purchases</option>
            <option value="supplier_register">Supplier Sheet vs Purchases</option>
            <option value="sales_register">External Sheet vs Sales</option>
          </select>
        </div>
        <div>
          <label className={erpLabelCls}>Period (YYYY-MM)</label>
          <input value={periodLabel} onChange={(e) => setPeriodLabel(e.target.value)} className={`${erpInputCls} font-mono-num`} />
        </div>
        <div className="sm:col-span-2 flex flex-col justify-end">
          <label className={`${erpBtnPrimary} w-fit`}>
            <span>Upload Excel / CSV to reconcile</span>
            <input type="file" accept=".xlsx,.csv" onChange={handleUpload} className="hidden" />
          </label>
        </div>
      </div>

      {mounted && activeBatch && (
        <>
          <ErpKpiGrid
            cols={5}
            items={[
              { label: 'Matched', value: String(activeBatch.matched_count), tone: 'positive' },
              { label: 'Partial match', value: String(activeBatch.partial_count), tone: 'warn' },
              { label: 'Mismatched', value: String(activeBatch.mismatched_count), tone: activeBatch.mismatched_count > 0 ? 'danger' : 'neutral' },
              { label: 'Missing', value: String(activeBatch.missing_count), tone: activeBatch.missing_count > 0 ? 'warn' : 'neutral' },
              { label: 'Duplicate', value: String(activeBatch.duplicate_count), tone: activeBatch.duplicate_count > 0 ? 'danger' : 'neutral' },
            ]}
          />

          <section className="mt-4 overflow-hidden rounded-xl border border-[#e5e5e0] bg-white dark:border-[#2a2f2c] dark:bg-[#181b19]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e5e0] px-4 py-3 dark:border-[#2a2f2c]">
              <p className="text-[13px] font-semibold">
                {activeBatch.batch_name} · {activeBatch.period_label}
              </p>
              <button
                type="button"
                onClick={() =>
                  downloadExcelSheet(
                    `GST-Reconciliation-${activeBatch.period_label}`,
                    'Results',
                    [
                      { header: 'Status', key: 'status', width: 16 },
                      { header: 'Invoice Number', key: 'invoice_number', width: 20 },
                      { header: 'GSTIN', key: 'gstin', width: 18 },
                      { header: 'Internal Taxable', key: 'internal_taxable', width: 16 },
                      { header: 'External Taxable', key: 'external_taxable', width: 16 },
                      { header: 'Internal GST', key: 'internal_gst', width: 14 },
                      { header: 'External GST', key: 'external_gst', width: 14 },
                      { header: 'Notes', key: 'notes', width: 42 },
                    ],
                    activeBatch.items.map((i) => ({ ...i }))
                  )
                }
                className={erpBtnSecondary}
              >
                Export Excel
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse text-left text-[12.5px]">
                <thead>
                  <tr className="border-b border-[#e5e5e0] text-[#5c615a] dark:border-[#2a2f2c]">
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Invoice #</th>
                    <th className="px-4 py-2.5">GSTIN</th>
                    <th className="px-4 py-2.5 text-right">Int. Taxable</th>
                    <th className="px-4 py-2.5 text-right">Ext. Taxable</th>
                    <th className="px-4 py-2.5 text-right">Int. GST</th>
                    <th className="px-4 py-2.5 text-right">Ext. GST</th>
                    <th className="px-4 py-2.5">Observation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e5e5e0] dark:divide-[#2a2f2c]">
                  {activeBatch.items.map((i) => (
                    <tr key={i.id}>
                      <td className={`px-4 py-2.5 font-semibold capitalize ${i.status === 'matched' ? 'text-[#15803d]' : i.status === 'partially_matched' ? 'text-[#b45309]' : 'text-[#b91c1c]'}`}>
                        {i.status.replace('_', ' ')}
                      </td>
                      <td className="px-4 py-2.5 font-mono-num font-medium">{i.invoice_number}</td>
                      <td className="px-4 py-2.5 font-mono-num text-[#5c615a]">{i.gstin || '—'}</td>
                      <td className="px-4 py-2.5 text-right font-mono-num">{i.internal_taxable !== null ? formatINR(i.internal_taxable) : '—'}</td>
                      <td className="px-4 py-2.5 text-right font-mono-num">{i.external_taxable !== null ? formatINR(i.external_taxable) : '—'}</td>
                      <td className="px-4 py-2.5 text-right font-mono-num">{i.internal_gst !== null ? formatINR(i.internal_gst) : '—'}</td>
                      <td className="px-4 py-2.5 text-right font-mono-num">{i.external_gst !== null ? formatINR(i.external_gst) : '—'}</td>
                      <td className="px-4 py-2.5 text-[12px] text-[#5c615a]">{i.notes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {(!mounted || !activeBatch) && (
        <section className="mt-5 rounded-xl border border-[#e5e5e0] bg-white dark:border-[#2a2f2c] dark:bg-[#181b19]">
          <ErpEmptyState
            title="No reconciliation runs yet"
            description="Upload a supplier purchase statement or GSTR-2B Excel/CSV export to compare invoice numbers, GSTINs, taxable values, and tax amounts."
          />
        </section>
      )}
    </main>
  );
}
