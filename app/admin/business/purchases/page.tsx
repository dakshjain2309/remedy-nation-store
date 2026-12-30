'use client';

import { useState } from 'react';
import { GST_RATE_OPTIONS, UNIT_OPTIONS } from '@/lib/erp/indian-states';
import { formatINR } from '@/lib/erp/export-excel';
import { toIsoDate } from '@/lib/erp/numbering';
import { useErpStore } from '@/lib/store/erp-store';
import { useCatalog } from '@/lib/store/use-catalog';
import {
  ErpEmptyState,
  ErpKpiGrid,
  ErpNotice,
  ErpPageHeader,
  erpBtnDanger,
  erpBtnPrimary,
  erpBtnSecondary,
  erpInputCls,
  erpLabelCls,
  useMounted,
} from '@/components/erp/ErpUI';

type PLine = {
  id: string;
  product_id: string;
  name: string;
  hsn_sac: string;
  quantity: number;
  unit: string;
  unit_cost: number;
  discount_amount: number;
  gst_rate: number;
};

function newPLine(): PLine {
  return {
    id: `pl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    product_id: '',
    name: '',
    hsn_sac: '',
    quantity: 1,
    unit: 'PCS',
    unit_cost: 0,
    discount_amount: 0,
    gst_rate: 18,
  };
}

export default function PurchasesPage() {
  const mounted = useMounted();
  const { products } = useCatalog();
  const suppliers = useErpStore((s) => s.suppliers);
  const purchases = useErpStore((s) => s.purchases);
  const createPurchase = useErpStore((s) => s.createPurchase);
  const updatePurchaseItcStatus = useErpStore((s) => s.updatePurchaseItcStatus);
  const returnPurchase = useErpStore((s) => s.returnPurchase);

  const [showForm, setShowForm] = useState(false);
  const [supplierId, setSupplierId] = useState('');
  const [supInvoiceNo, setSupInvoiceNo] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(toIsoDate(new Date()));
  const [markPaid, setMarkPaid] = useState(false);
  const [lines, setLines] = useState<PLine[]>([newPLine()]);
  const [notes, setNotes] = useState('');
  const [confirmReturnId, setConfirmReturnId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ msg: string; tone: 'success' | 'error' } | null>(null);

  const totalPurchases = purchases
    .filter((p) => p.status !== 'cancelled' && p.status !== 'returned')
    .reduce((s, p) => s + p.grand_total, 0);
  const totalInputGst = purchases
    .filter((p) => p.status !== 'cancelled' && p.status !== 'returned')
    .reduce((s, p) => s + p.cgst_total + p.sgst_total + p.igst_total, 0);
  const outstanding = purchases
    .filter((p) => p.status !== 'cancelled' && p.status !== 'returned')
    .reduce((s, p) => s + p.balance_due, 0);

  const pickProduct = (lineId: string, productId: string) => {
    const p = products.find((x) => x.id === productId);
    if (!p) return;
    setLines((prev) =>
      prev.map((ln) =>
        ln.id === lineId
          ? { ...ln, product_id: p.id, name: p.name, unit_cost: Math.round(p.price * 0.6) }
          : ln
      )
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createPurchase({
      supplier_id: supplierId,
      supplier_invoice_number: supInvoiceNo,
      purchase_date: purchaseDate,
      items: lines.filter((l) => l.name.trim() && l.quantity > 0),
      mark_paid: markPaid,
      notes,
      catalogProducts: products,
    });
    if (res.ok && res.purchase) {
      setNotice({
        msg: `Recorded ${res.purchase.purchase_number}. Inventory stock and Input GST ledger updated automatically.`,
        tone: 'success',
      });
      setShowForm(false);
      setSupInvoiceNo('');
      setLines([newPLine()]);
      setNotes('');
    } else {
      setNotice({ msg: res.error || 'Could not record purchase.', tone: 'error' });
    }
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
      <ErpPageHeader
        title="Purchase Management"
        description="Record supplier purchase bills with Input GST tracking, automatic inventory replenishment, returns, and supplier payable balances."
        actions={
          <button type="button" onClick={() => setShowForm((v) => !v)} className={erpBtnPrimary}>
            {showForm ? 'Close form' : '+ Record Purchase'}
          </button>
        }
      />

      <ErpNotice message={notice?.msg ?? null} tone={notice?.tone} onClose={() => setNotice(null)} />

      <ErpKpiGrid
        cols={3}
        items={[
          { label: 'Total purchases', value: mounted ? formatINR(totalPurchases, 0) : '—' },
          { label: 'Input GST recorded', value: mounted ? formatINR(totalInputGst) : '—', meta: 'ITC eligibility reviewed per bill' },
          { label: 'Supplier payables', value: mounted ? formatINR(outstanding, 0) : '—', tone: outstanding > 0 ? 'warn' : 'positive' },
        ]}
      />

      {showForm && (
        <form onSubmit={handleSubmit} className="mt-5 rounded-xl border border-[#e5e5e0] bg-white p-6 dark:border-[#2a2f2c] dark:bg-[#181b19]">
          <h2 className="text-[16px] font-semibold">Record Purchase Invoice</h2>
          {suppliers.length === 0 ? (
            <p className="mt-3 text-[13px] text-[#b45309]">
              Add at least one supplier in the Suppliers section before recording a purchase.
            </p>
          ) : (
            <>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className={erpLabelCls}>Supplier *</label>
                  <select required value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className={erpInputCls}>
                    <option value="">Select supplier…</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.business_name || s.name} {s.gstin ? `(${s.gstin})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={erpLabelCls}>Supplier invoice no. *</label>
                  <input required type="text" value={supInvoiceNo} onChange={(e) => setSupInvoiceNo(e.target.value)} className={`${erpInputCls} font-mono-num`} placeholder="SUP/26-27/042" />
                </div>
                <div>
                  <label className={erpLabelCls}>Purchase date</label>
                  <input type="date" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} className={erpInputCls} />
                </div>
              </div>

              <div className="mt-5 overflow-x-auto">
                <table className="w-full min-w-[780px] border-collapse text-left text-[12.5px]">
                  <thead>
                    <tr className="border-b border-[#e5e5e0] text-[#5c615a] dark:border-[#2a2f2c]">
                      <th className="py-2 pr-2 w-44">Catalog product</th>
                      <th className="py-2 pr-2">Item name</th>
                      <th className="py-2 pr-2 w-24">HSN</th>
                      <th className="py-2 pr-2 w-20 text-right">Qty</th>
                      <th className="py-2 pr-2 w-20">Unit</th>
                      <th className="py-2 pr-2 w-24 text-right">Unit cost</th>
                      <th className="py-2 pr-2 w-20">GST %</th>
                      <th className="py-2 w-12" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5e5e0] dark:divide-[#2a2f2c]">
                    {lines.map((ln) => (
                      <tr key={ln.id}>
                        <td className="py-2 pr-2">
                          <select value={ln.product_id} onChange={(e) => pickProduct(ln.id, e.target.value)} className={erpInputCls}>
                            <option value="">Link product…</option>
                            {products.map((p) => (
                              <option key={p.id} value={p.id}>{p.name.slice(0, 32)}</option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2 pr-2">
                          <input type="text" value={ln.name} onChange={(e) => setLines((prev) => prev.map((x) => (x.id === ln.id ? { ...x, name: e.target.value } : x)))} className={erpInputCls} />
                        </td>
                        <td className="py-2 pr-2">
                          <input type="text" value={ln.hsn_sac} onChange={(e) => setLines((prev) => prev.map((x) => (x.id === ln.id ? { ...x, hsn_sac: e.target.value } : x)))} className={`${erpInputCls} font-mono-num`} />
                        </td>
                        <td className="py-2 pr-2">
                          <input type="number" min="0.001" step="any" value={ln.quantity} onChange={(e) => setLines((prev) => prev.map((x) => (x.id === ln.id ? { ...x, quantity: Number(e.target.value) } : x)))} className={`${erpInputCls} font-mono-num text-right`} />
                        </td>
                        <td className="py-2 pr-2">
                          <select value={ln.unit} onChange={(e) => setLines((prev) => prev.map((x) => (x.id === ln.id ? { ...x, unit: e.target.value } : x)))} className={erpInputCls}>
                            {UNIT_OPTIONS.map((u) => <option key={u} value={u}>{u}</option>)}
                          </select>
                        </td>
                        <td className="py-2 pr-2">
                          <input type="number" min="0" step="0.01" value={ln.unit_cost} onChange={(e) => setLines((prev) => prev.map((x) => (x.id === ln.id ? { ...x, unit_cost: Number(e.target.value) } : x)))} className={`${erpInputCls} font-mono-num text-right`} />
                        </td>
                        <td className="py-2 pr-2">
                          <select value={ln.gst_rate} onChange={(e) => setLines((prev) => prev.map((x) => (x.id === ln.id ? { ...x, gst_rate: Number(e.target.value) } : x)))} className={erpInputCls}>
                            {GST_RATE_OPTIONS.map((r) => <option key={r} value={r}>{r}%</option>)}
                          </select>
                        </td>
                        <td className="py-2 text-right">
                          {lines.length > 1 && (
                            <button type="button" onClick={() => setLines((prev) => prev.filter((x) => x.id !== ln.id))} className="text-[#b91c1c] text-[12px] cursor-pointer">×</button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
                <button type="button" onClick={() => setLines((prev) => [...prev, newPLine()])} className={erpBtnSecondary}>
                  + Add line
                </button>
                <label className="inline-flex items-center gap-2 text-[13px] cursor-pointer">
                  <input type="checkbox" checked={markPaid} onChange={(e) => setMarkPaid(e.target.checked)} />
                  <span>Paid immediately</span>
                </label>
              </div>
              <div className="mt-4">
                <label className={erpLabelCls}>Notes</label>
                <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} className={erpInputCls} />
              </div>
              <div className="mt-5 flex justify-end gap-2">
                <button type="button" onClick={() => setShowForm(false)} className={erpBtnSecondary}>Cancel</button>
                <button type="submit" className={erpBtnPrimary}>Confirm purchase &amp; add stock</button>
              </div>
            </>
          )}
        </form>
      )}

      <section className="mt-5 overflow-hidden rounded-xl border border-[#e5e5e0] bg-white dark:border-[#2a2f2c] dark:bg-[#181b19]">
        {!mounted || purchases.length === 0 ? (
          <ErpEmptyState
            title="No purchase entries yet"
            description="Record supplier purchase invoices to update stock levels automatically and track Input GST credit review."
            action={<button type="button" onClick={() => setShowForm(true)} className={erpBtnPrimary}>Record first purchase</button>}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#e5e5e0] text-[12px] font-medium text-[#5c615a] dark:border-[#2a2f2c] dark:text-[#9aa097]">
                  <th className="px-4 py-3">Purchase #</th>
                  <th className="px-4 py-3">Supplier Inv</th>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Taxable</th>
                  <th className="px-4 py-3 text-right">GST</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">ITC Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e5e0] dark:divide-[#2a2f2c]">
                {purchases.map((p) => (
                  <tr key={p.id} className="hover:bg-[#f6f6f4] dark:hover:bg-[#212522]">
                    <td className="px-4 py-3 font-mono-num font-semibold">{p.purchase_number}</td>
                    <td className="px-4 py-3 font-mono-num text-[#5c615a] dark:text-[#9aa097]">{p.supplier_invoice_number}</td>
                    <td className="px-4 py-3 font-medium">{p.supplier_name}</td>
                    <td className="px-4 py-3 font-mono-num text-[#5c615a]">{p.purchase_date}</td>
                    <td className="px-4 py-3 text-right font-mono-num">{formatINR(p.taxable_value)}</td>
                    <td className="px-4 py-3 text-right font-mono-num">{formatINR(p.cgst_total + p.sgst_total + p.igst_total)}</td>
                    <td className="px-4 py-3 text-right font-mono-num font-semibold">{formatINR(p.grand_total)}</td>
                    <td className="px-4 py-3">
                      <select
                        value={p.itc_eligibility}
                        onChange={(e) => updatePurchaseItcStatus(p.id, e.target.value as typeof p.itc_eligibility)}
                        className="rounded border border-[#e5e5e0] bg-white px-2 py-1 text-[12px] dark:border-[#2a2f2c] dark:bg-[#111312]"
                      >
                        <option value="review_required">Review required</option>
                        <option value="eligible">Eligible</option>
                        <option value="ineligible">Ineligible</option>
                        <option value="blocked">Blocked u/s 17(5)</option>
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {p.status === 'returned' ? (
                        <span className="text-[12px] text-[#b91c1c]">Returned</span>
                      ) : confirmReturnId === p.id ? (
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const r = returnPurchase(p.id, 'Purchase return');
                              setNotice({ msg: r.ok ? `Returned ${p.purchase_number} & reversed stock/journal.` : r.error || 'Error', tone: r.ok ? 'success' : 'error' });
                              setConfirmReturnId(null);
                            }}
                            className={erpBtnDanger}
                          >
                            Confirm return
                          </button>
                          <button type="button" onClick={() => setConfirmReturnId(null)} className="text-[11px] cursor-pointer">Keep</button>
                        </div>
                      ) : (
                        <button type="button" onClick={() => setConfirmReturnId(p.id)} className={erpBtnDanger}>
                          Return
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
