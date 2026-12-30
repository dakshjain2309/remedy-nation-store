'use client';

import { useMemo, useState } from 'react';
import { addGst, removeGst, validateGSTIN } from '@/lib/erp/gst';
import { GST_RATE_OPTIONS } from '@/lib/erp/indian-states';
import { downloadExcelSheet, formatINR } from '@/lib/erp/export-excel';
import { useErpStore } from '@/lib/store/erp-store';
import {
  ErpKpiGrid,
  ErpNotice,
  ErpPageHeader,
  ErpTabs,
  erpBtnDanger,
  erpBtnPrimary,
  erpBtnSecondary,
  erpInputCls,
  erpLabelCls,
  useMounted,
} from '@/components/erp/ErpUI';

interface LiveGstinDetails {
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

export default function GstManagementPage() {
  const mounted = useMounted();
  const documents = useErpStore((s) => s.documents);
  const purchases = useErpStore((s) => s.purchases);
  const expenses = useErpStore((s) => s.expenses);
  const customers = useErpStore((s) => s.customers);
  const addCustomer = useErpStore((s) => s.addCustomer);
  const hsnCodes = useErpStore((s) => s.hsnCodes);
  const upsertHsnCode = useErpStore((s) => s.upsertHsnCode);
  const deleteHsnCode = useErpStore((s) => s.deleteHsnCode);

  const [tab, setTab] = useState<'summary' | 'calculator' | 'validator' | 'hsn'>('summary');
  const [calcAmount, setCalcAmount] = useState(1000);
  const [calcRate, setCalcRate] = useState(18);
  const [calcMode, setCalcMode] = useState<'exclusive' | 'inclusive'>('exclusive');
  const [gstinInput, setGstinInput] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupMessage, setLookupMessage] = useState<string | null>(null);
  const [lookupDetails, setLookupDetails] = useState<LiveGstinDetails | null>(null);

  const [hsnCode, setHsnCode] = useState('');
  const [hsnType, setHsnType] = useState<'HSN' | 'SAC'>('HSN');
  const [hsnDesc, setHsnDesc] = useState('');
  const [hsnRate, setHsnRate] = useState(18);
  const [notice, setNotice] = useState<string | null>(null);

  const calcResult = calcMode === 'exclusive' ? addGst(calcAmount, calcRate) : removeGst(calcAmount, calcRate);
  const gstinResult = useMemo(() => (gstinInput.trim() ? validateGSTIN(gstinInput) : null), [gstinInput]);

  const handleLookupGstin = async () => {
    const cleaned = gstinInput.trim().toUpperCase();
    if (!cleaned) return;
    setLookupLoading(true);
    setLookupError(null);
    setLookupMessage(null);
    setLookupDetails(null);
    try {
      const res = await fetch(`/api/erp/gstin-lookup?gstin=${encodeURIComponent(cleaned)}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) {
        setLookupError(data?.error || 'Could not fetch GSTIN details.');
        return;
      }
      if (data?.verifiedLive && data?.details) {
        setLookupDetails(data.details as LiveGstinDetails);
        setLookupMessage(`Fetched live GST details via ${data.provider || 'configured API'}.`);
      } else {
        setLookupMessage(
          data?.message ||
            'Offline validation passed. Add GSTIN_API_KEY in server environment settings for live lookup.'
        );
      }
    } catch {
      setLookupError('Unable to reach the GSTIN lookup API. Please try again.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleSaveAsB2bCustomer = () => {
    if (!lookupDetails) return;
    const existing = customers.find(
      (c) => c.gstin.trim().toUpperCase() === lookupDetails.gstin.trim().toUpperCase()
    );
    if (existing) {
      setNotice(`Customer with GSTIN ${lookupDetails.gstin} already exists (${existing.business_name || existing.name}).`);
      return;
    }
    addCustomer({
      name: lookupDetails.trade_name || lookupDetails.legal_name,
      business_name: lookupDetails.legal_name || lookupDetails.trade_name,
      gstin: lookupDetails.gstin,
      customer_type: 'b2b',
      phone: '',
      email: '',
      billing_address: lookupDetails.address,
      shipping_address: lookupDetails.address,
      state: lookupDetails.state_name,
      state_code: lookupDetails.state_code,
      pin_code: lookupDetails.pin_code,
      opening_balance: 0,
    });
    setNotice(`Saved "${lookupDetails.trade_name || lookupDetails.legal_name}" as a B2B customer.`);
  };

  const gstStats = useMemo(() => {
    const activeSales = documents.filter((d) => (d.doc_type === 'tax_invoice' || d.doc_type === 'bill_of_supply') && d.status !== 'cancelled');
    const creditNotes = documents.filter((d) => d.doc_type === 'credit_note' && d.status !== 'cancelled');
    const debitNotes = documents.filter((d) => d.doc_type === 'debit_note' && d.status !== 'cancelled');
    const activePurch = purchases.filter((p) => p.status !== 'cancelled' && p.status !== 'returned');

    const b2b = activeSales.filter((d) => Boolean(d.party_gstin));
    const b2c = activeSales.filter((d) => !d.party_gstin && d.supply_type !== 'export');
    const exports = activeSales.filter((d) => d.supply_type === 'export');
    const nilExempt = activeSales.filter((d) => d.doc_type === 'bill_of_supply');

    const outCgst = activeSales.reduce((s, d) => s + d.cgst_total, 0) - creditNotes.reduce((s, d) => s + d.cgst_total, 0);
    const outSgst = activeSales.reduce((s, d) => s + d.sgst_total, 0) - creditNotes.reduce((s, d) => s + d.sgst_total, 0);
    const outIgst = activeSales.reduce((s, d) => s + d.igst_total, 0) - creditNotes.reduce((s, d) => s + d.igst_total, 0);
    const outputTotal = outCgst + outSgst + outIgst;

    const inCgst = activePurch.reduce((s, p) => s + p.cgst_total, 0) + expenses.reduce((s, e) => s + e.gst_amount / 2, 0);
    const inSgst = activePurch.reduce((s, p) => s + p.sgst_total, 0) + expenses.reduce((s, e) => s + e.gst_amount / 2, 0);
    const inIgst = activePurch.reduce((s, p) => s + p.igst_total, 0);
    const inputTotal = inCgst + inSgst + inIgst;

    return {
      b2b, b2c, exports, nilExempt, creditNotes, debitNotes, activePurch,
      outCgst, outSgst, outIgst, outputTotal, inCgst, inSgst, inIgst, inputTotal,
      netPayable: outputTotal - inputTotal,
    };
  }, [documents, purchases, expenses]);

  const handleExportGstr1 = async () => {
    await downloadExcelSheet(
      'Remedy-Nation-GSTR1-Preparation',
      'GSTR-1 Summary',
      [
        { header: 'Section', key: 'section', width: 16 },
        { header: 'Invoice Number', key: 'doc_number', width: 20 },
        { header: 'Date', key: 'date', width: 14 },
        { header: 'Customer GSTIN', key: 'gstin', width: 18 },
        { header: 'Place of Supply', key: 'pos', width: 18 },
        { header: 'Taxable Value', key: 'taxable', width: 16 },
        { header: 'CGST', key: 'cgst', width: 12 },
        { header: 'SGST', key: 'sgst', width: 12 },
        { header: 'IGST', key: 'igst', width: 12 },
        { header: 'Total', key: 'total', width: 15 },
      ],
      [
        ...gstStats.b2b.map((d) => ({ section: 'B2B', doc_number: d.doc_number, date: d.issue_date, gstin: d.party_gstin, pos: `${d.place_of_supply_code}-${d.place_of_supply_state}`, taxable: d.taxable_value, cgst: d.cgst_total, sgst: d.sgst_total, igst: d.igst_total, total: d.grand_total })),
        ...gstStats.b2c.map((d) => ({ section: 'B2C', doc_number: d.doc_number, date: d.issue_date, gstin: '', pos: `${d.place_of_supply_code}-${d.place_of_supply_state}`, taxable: d.taxable_value, cgst: d.cgst_total, sgst: d.sgst_total, igst: d.igst_total, total: d.grand_total })),
        ...gstStats.exports.map((d) => ({ section: 'EXPORT', doc_number: d.doc_number, date: d.issue_date, gstin: '', pos: '97-Export', taxable: d.taxable_value, cgst: 0, sgst: 0, igst: d.igst_total, total: d.grand_total })),
        ...gstStats.creditNotes.map((d) => ({ section: 'CDNR/CN', doc_number: d.doc_number, date: d.issue_date, gstin: d.party_gstin, pos: d.place_of_supply_code, taxable: -d.taxable_value, cgst: -d.cgst_total, sgst: -d.sgst_total, igst: -d.igst_total, total: -d.grand_total })),
      ]
    );
    setNotice('Downloaded GSTR-1 preparation workbook (.xlsx).');
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
      <ErpPageHeader
        title="GST Management Centre"
        description="GSTR-1 & GSTR-3B preparation summaries, GST Calculator, GSTIN checksum validator, and HSN/SAC manager. Preparation reports are not officially filed returns."
        actions={
          <>
            <button type="button" onClick={handleExportGstr1} className={erpBtnPrimary}>Export GSTR-1 Excel</button>
            <button type="button" onClick={() => window.print()} className={erpBtnSecondary}>Print PDF</button>
          </>
        }
      />

      <ErpNotice message={notice} tone="success" onClose={() => setNotice(null)} />

      <ErpKpiGrid
        cols={3}
        items={[
          { label: 'Output GST (GSTR-1)', value: mounted ? formatINR(gstStats.outputTotal) : '—', meta: `CGST ${formatINR(gstStats.outCgst, 0)} · SGST ${formatINR(gstStats.outSgst, 0)} · IGST ${formatINR(gstStats.outIgst, 0)}` },
          { label: 'Input GST (Purchases/Exp)', value: mounted ? formatINR(gstStats.inputTotal) : '—', meta: 'Review ITC eligibility before claiming' },
          { label: 'Net estimated GST liability', value: mounted ? formatINR(gstStats.netPayable) : '—', tone: gstStats.netPayable > 0 ? 'warn' : 'positive' },
        ]}
      />

      <div className="mt-5 overflow-x-auto">
        <ErpTabs
          active={tab}
          onChange={setTab}
          tabs={[
            { id: 'summary', label: 'GSTR-1 / 3B Summary' },
            { id: 'calculator', label: 'GST Calculator' },
            { id: 'validator', label: 'GSTIN Lookup & Validator' },
            { id: 'hsn', label: 'HSN / SAC Manager', count: hsnCodes.length },
          ]}
        />
      </div>

      <section className="print-area mt-4 rounded-xl border border-[#e5e5e0] bg-white p-6 dark:border-[#2a2f2c] dark:bg-[#181b19]">
        {tab === 'summary' && (
          <div className="space-y-5">
            <p className="text-[12px] text-[#5c615a] dark:text-[#9aa097]">
              Internal preparation summary reconciled directly from your issued invoices, credit/debit notes, and purchase register. Verify with your Chartered Accountant before filing on the official GST portal.
            </p>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6 text-[13px]">
              <Box label="B2B Invoices" value={String(gstStats.b2b.length)} sub={formatINR(gstStats.b2b.reduce((s, d) => s + d.grand_total, 0), 0)} />
              <Box label="B2C Invoices" value={String(gstStats.b2c.length)} sub={formatINR(gstStats.b2c.reduce((s, d) => s + d.grand_total, 0), 0)} />
              <Box label="Exports" value={String(gstStats.exports.length)} sub={formatINR(gstStats.exports.reduce((s, d) => s + d.grand_total, 0), 0)} />
              <Box label="Credit Notes" value={String(gstStats.creditNotes.length)} sub={formatINR(gstStats.creditNotes.reduce((s, d) => s + d.grand_total, 0), 0)} />
              <Box label="Nil / Exempt" value={String(gstStats.nilExempt.length)} sub="Bill of Supply" />
              <Box label="Purchases" value={String(gstStats.activePurch.length)} sub={formatINR(gstStats.activePurch.reduce((s, p) => s + p.grand_total, 0), 0)} />
            </div>
          </div>
        )}

        {tab === 'calculator' && (
          <div className="max-w-xl space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div><label className={erpLabelCls}>Amount (₹)</label><input type="number" min="0" step="0.01" value={calcAmount} onChange={(e) => setCalcAmount(Number(e.target.value))} className={`${erpInputCls} font-mono-num`} /></div>
              <div>
                <label className={erpLabelCls}>GST Rate</label>
                <select value={calcRate} onChange={(e) => setCalcRate(Number(e.target.value))} className={erpInputCls}>
                  {GST_RATE_OPTIONS.map((r) => <option key={r} value={r}>{r}%</option>)}
                </select>
              </div>
              <div>
                <label className={erpLabelCls}>Calculation</label>
                <select value={calcMode} onChange={(e) => setCalcMode(e.target.value as typeof calcMode)} className={erpInputCls}>
                  <option value="exclusive">Add GST (Exclusive)</option>
                  <option value="inclusive">Remove GST (Inclusive)</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#e5e5e0] bg-[#fafaf8] p-4 dark:border-[#2a2f2c] dark:bg-[#111312] text-[13px]">
              <div><p className="text-[#5c615a]">Taxable Value</p><p className="font-mono-num text-lg font-semibold">{formatINR(calcResult.taxable)}</p></div>
              <div><p className="text-[#5c615a]">Total GST ({calcResult.gstRate}%)</p><p className="font-mono-num text-lg font-semibold">{formatINR(calcResult.gstAmount)}</p></div>
              <div><p className="text-[#5c615a]">CGST ({calcResult.gstRate / 2}%) / SGST ({calcResult.gstRate / 2}%)</p><p className="font-mono-num">{formatINR(calcResult.cgst)} + {formatINR(calcResult.sgst)}</p></div>
              <div><p className="text-[#5c615a]">Final Total (Incl. GST)</p><p className="font-mono-num text-lg font-bold text-[#1c4532] dark:text-[#7bc49f]">{formatINR(calcResult.total)}</p></div>
            </div>
          </div>
        )}

        {tab === 'validator' && (
          <div className="max-w-2xl space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label className={erpLabelCls}>Enter 15-character GSTIN</label>
                <input
                  maxLength={15}
                  value={gstinInput}
                  onChange={(e) => {
                    setGstinInput(e.target.value.toUpperCase());
                    setLookupError(null);
                    setLookupMessage(null);
                  }}
                  placeholder="07ABCDE1234F1Z5"
                  className={`${erpInputCls} font-mono-num text-base`}
                />
              </div>
              <button
                type="button"
                onClick={handleLookupGstin}
                disabled={lookupLoading || !gstinResult?.valid}
                className={`${erpBtnPrimary} disabled:cursor-not-allowed disabled:opacity-50`}
              >
                {lookupLoading ? 'Fetching…' : 'Fetch GST Details'}
              </button>
            </div>

            {gstinResult && (
              <div className={`rounded-lg border p-4 text-[13px] ${gstinResult.valid ? 'border-[#15803d]/30 bg-[#edf7f0] dark:bg-[#13261a]' : 'border-[#b91c1c]/30 bg-[#fef2f2] dark:bg-[#2a1414]'}`}>
                <p className="font-semibold">{gstinResult.valid ? 'Valid GSTIN format & checksum' : 'Invalid GSTIN'}</p>
                {gstinResult.stateName && <p className="mt-1">State: {gstinResult.stateCode} — {gstinResult.stateName}</p>}
                {gstinResult.pan && <p className="font-mono-num">PAN: {gstinResult.pan}</p>}
                {gstinResult.errors.map((err) => <p key={err} className="mt-1 text-[#b91c1c]">{err}</p>)}
                <p className="mt-2 text-[11px] text-[#5c615a]">{gstinResult.disclaimer}</p>
              </div>
            )}

            {lookupError && (
              <div role="alert" className="rounded-lg border border-[#b91c1c]/30 bg-[#fef2f2] p-3 text-[13px] text-[#b91c1c] dark:bg-[#2a1414]">
                {lookupError}
              </div>
            )}

            {lookupMessage && !lookupDetails && (
              <div className="rounded-lg border border-[#d9cfb8] bg-[#faf8f4] p-3 text-[13px] text-[#595e56] dark:border-[#2a2f2c] dark:bg-[#111312] dark:text-[#9aa097]">
                {lookupMessage}
              </div>
            )}

            {lookupDetails && (
              <div className="space-y-4 rounded-xl border border-[#1c4532]/25 bg-[#fafaf8] p-5 text-[13px] dark:border-[#3d7a5c]/40 dark:bg-[#111312]">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#1c4532] dark:text-[#7bc49f]">
                      Verified B2B Taxpayer Record
                    </p>
                    <h3 className="mt-1 text-lg font-semibold text-[#171916] dark:text-[#f1f2ee]">
                      {lookupDetails.trade_name}
                    </h3>
                    {lookupDetails.legal_name && lookupDetails.legal_name !== lookupDetails.trade_name && (
                      <p className="text-[#5c615a] dark:text-[#9aa097]">
                        Legal name: {lookupDetails.legal_name}
                      </p>
                    )}
                  </div>
                  <span
                    className={`rounded px-2.5 py-1 text-xs font-semibold ${
                      lookupDetails.status.toLowerCase() === 'active'
                        ? 'bg-[#edf7f0] text-[#15803d]'
                        : 'bg-[#fef2f2] text-[#b91c1c]'
                    }`}
                  >
                    {lookupDetails.status}
                  </span>
                </div>

                <dl className="grid grid-cols-1 gap-3 border-t border-[#e5e5e0] pt-4 dark:border-[#2a2f2c] sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-[#5c615a]">GSTIN</dt>
                    <dd className="font-mono-num font-semibold">{lookupDetails.gstin}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#5c615a]">PAN</dt>
                    <dd className="font-mono-num font-medium">{lookupDetails.pan}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#5c615a]">State</dt>
                    <dd className="font-medium">{lookupDetails.state_code} — {lookupDetails.state_name}</dd>
                  </div>
                  {lookupDetails.taxpayer_type && (
                    <div>
                      <dt className="text-xs text-[#5c615a]">Taxpayer Type</dt>
                      <dd className="font-medium">{lookupDetails.taxpayer_type}</dd>
                    </div>
                  )}
                  {lookupDetails.constitution && (
                    <div>
                      <dt className="text-xs text-[#5c615a]">Constitution</dt>
                      <dd className="font-medium">{lookupDetails.constitution}</dd>
                    </div>
                  )}
                  {lookupDetails.registration_date && (
                    <div>
                      <dt className="text-xs text-[#5c615a]">Registration Date</dt>
                      <dd className="font-mono-num font-medium">{lookupDetails.registration_date}</dd>
                    </div>
                  )}
                  {lookupDetails.address && (
                    <div className="sm:col-span-2">
                      <dt className="text-xs text-[#5c615a]">Principal Place of Business</dt>
                      <dd className="mt-0.5 font-medium">
                        {lookupDetails.address}
                        {lookupDetails.pin_code ? ` — ${lookupDetails.pin_code}` : ''}
                      </dd>
                    </div>
                  )}
                </dl>

                <div className="flex flex-wrap items-center gap-3 border-t border-[#e5e5e0] pt-4 dark:border-[#2a2f2c]">
                  <button
                    type="button"
                    onClick={handleSaveAsB2bCustomer}
                    className={erpBtnPrimary}
                  >
                    Save as B2B Customer
                  </button>
                  <p className="text-xs text-[#5c615a]">{lookupMessage}</p>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'hsn' && (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!hsnCode.trim() || !hsnDesc.trim()) return;
                upsertHsnCode({ code: hsnCode, type: hsnType, description: hsnDesc, gst_rate: hsnRate, is_exempt: false, is_nil_rated: hsnRate === 0, notes: 'Custom saved code — verify latest rate.' });
                setHsnCode(''); setHsnDesc('');
                setNotice('Saved HSN/SAC entry.');
              }}
              className="grid grid-cols-1 gap-3 sm:grid-cols-6"
            >
              <input required value={hsnCode} onChange={(e) => setHsnCode(e.target.value)} placeholder="Code" className={`${erpInputCls} font-mono-num`} />
              <select value={hsnType} onChange={(e) => setHsnType(e.target.value as 'HSN' | 'SAC')} className={erpInputCls}><option value="HSN">HSN</option><option value="SAC">SAC</option></select>
              <input required value={hsnDesc} onChange={(e) => setHsnDesc(e.target.value)} placeholder="Description" className={`${erpInputCls} sm:col-span-2`} />
              <select value={hsnRate} onChange={(e) => setHsnRate(Number(e.target.value))} className={erpInputCls}>{GST_RATE_OPTIONS.map((r) => <option key={r} value={r}>{r}%</option>)}</select>
              <button type="submit" className={erpBtnPrimary}>Save</button>
            </form>
            <p className="text-[11px] text-[#5c615a]">Reference table — rates shown are configurable defaults and are not claimed as live government-verified notifications.</p>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead><tr className="border-b border-[#e5e5e0] text-[#5c615a] dark:border-[#2a2f2c]"><th className="py-2">Code</th><th className="py-2">Type</th><th className="py-2">Description</th><th className="py-2 text-right">GST %</th><th className="py-2 text-right">Remove</th></tr></thead>
                <tbody className="divide-y divide-[#e5e5e0] dark:divide-[#2a2f2c]">
                  {hsnCodes.map((h) => (
                    <tr key={h.id}>
                      <td className="py-2 font-mono-num font-semibold">{h.code}</td>
                      <td className="py-2">{h.type}</td>
                      <td className="py-2">{h.description}</td>
                      <td className="py-2 text-right font-mono-num">{h.gst_rate}%</td>
                      <td className="py-2 text-right"><button type="button" onClick={() => deleteHsnCode(h.id)} className={erpBtnDanger}>Delete</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}

function Box({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-lg border border-[#e5e5e0] p-3.5 dark:border-[#2a2f2c]">
      <p className="text-[12px] text-[#5c615a]">{label}</p>
      <p className="font-mono-num mt-1 text-xl font-semibold">{value}</p>
      <p className="font-mono-num text-[11px] text-[#5c615a]">{sub}</p>
    </div>
  );
}
