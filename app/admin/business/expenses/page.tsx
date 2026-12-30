'use client';

import { useState } from 'react';
import { GST_RATE_OPTIONS } from '@/lib/erp/indian-states';
import { formatINR } from '@/lib/erp/export-excel';
import { toIsoDate } from '@/lib/erp/numbering';
import {
  EXPENSE_CATEGORY_LABELS,
  type ErpPaymentMethod,
  type ExpenseCategory,
} from '@/lib/erp/types';
import { useErpStore } from '@/lib/store/erp-store';
import {
  ErpEmptyState,
  ErpKpiGrid,
  ErpNotice,
  ErpPageHeader,
  erpBtnPrimary,
  erpInputCls,
  erpLabelCls,
  useMounted,
} from '@/components/erp/ErpUI';

export default function ExpensesPage() {
  const mounted = useMounted();
  const expenses = useErpStore((s) => s.expenses);
  const suppliers = useErpStore((s) => s.suppliers);
  const addExpense = useErpStore((s) => s.addExpense);

  const [date, setDate] = useState(toIsoDate(new Date()));
  const [category, setCategory] = useState<ExpenseCategory>('packaging');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState(0);
  const [gstRate, setGstRate] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<Exclude<ErpPaymentMethod, 'cod'>>('upi');
  const [supplierId, setSupplierId] = useState('');
  const [receiptName, setReceiptName] = useState('');
  const [filterCat, setFilterCat] = useState<'all' | ExpenseCategory>('all');
  const [notice, setNotice] = useState<string | null>(null);

  const visible = expenses.filter((e) => (filterCat === 'all' ? true : e.category === filterCat));
  const totalBase = visible.reduce((s, e) => s + e.amount, 0);
  const totalGst = visible.reduce((s, e) => s + e.gst_amount, 0);
  const totalSpent = visible.reduce((s, e) => s + e.total_amount, 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim() || amount <= 0) return;
    const saved = addExpense({
      expense_date: date,
      category,
      description,
      supplier_id: supplierId || undefined,
      amount,
      gst_rate: gstRate,
      payment_method: paymentMethod,
      receipt_name: receiptName || undefined,
    });
    setNotice(`Recorded expense ${saved.expense_number} (${formatINR(saved.total_amount)}) and posted accounting entry.`);
    setDescription('');
    setAmount(0);
    setReceiptName('');
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
      <ErpPageHeader
        title="Expenses"
        description="Track rent, electricity, salary, packaging, transport, marketing, software, and office expenses with GST input tracking."
      />

      <ErpNotice message={notice} tone="success" onClose={() => setNotice(null)} />

      <ErpKpiGrid
        cols={3}
        items={[
          { label: 'Total expenses', value: mounted ? formatINR(totalSpent) : '—', meta: `${visible.length} entries` },
          { label: 'Taxable base', value: mounted ? formatINR(totalBase) : '—' },
          { label: 'Input GST on expenses', value: mounted ? formatINR(totalGst) : '—' },
        ]}
      />

      <form onSubmit={handleSubmit} className="mt-5 grid grid-cols-1 gap-4 rounded-xl border border-[#e5e5e0] bg-white p-5 dark:border-[#2a2f2c] dark:bg-[#181b19] sm:grid-cols-4">
        <div><label className={erpLabelCls}>Date</label><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={erpInputCls} /></div>
        <div>
          <label className={erpLabelCls}>Category</label>
          <select value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory)} className={erpInputCls}>
            {(Object.keys(EXPENSE_CATEGORY_LABELS) as ExpenseCategory[]).map((c) => <option key={c} value={c}>{EXPENSE_CATEGORY_LABELS[c]}</option>)}
          </select>
        </div>
        <div className="sm:col-span-2"><label className={erpLabelCls}>Description *</label><input required value={description} onChange={(e) => setDescription(e.target.value)} className={erpInputCls} placeholder="e.g. Corrugated shipping boxes" /></div>
        <div><label className={erpLabelCls}>Base amount (₹) *</label><input type="number" min="1" step="0.01" required value={amount || ''} onChange={(e) => setAmount(Number(e.target.value))} className={`${erpInputCls} font-mono-num`} /></div>
        <div>
          <label className={erpLabelCls}>GST %</label>
          <select value={gstRate} onChange={(e) => setGstRate(Number(e.target.value))} className={erpInputCls}>
            {GST_RATE_OPTIONS.map((r) => <option key={r} value={r}>{r}%</option>)}
          </select>
        </div>
        <div>
          <label className={erpLabelCls}>Payment method</label>
          <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as typeof paymentMethod)} className={erpInputCls}>
            <option value="upi">UPI</option><option value="bank_transfer">Bank Transfer</option><option value="cash">Cash</option><option value="card">Card</option><option value="other">Other</option>
          </select>
        </div>
        <div>
          <label className={erpLabelCls}>Supplier (optional)</label>
          <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className={erpInputCls}>
            <option value="">None</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.business_name || s.name}</option>)}
          </select>
        </div>
        <div className="sm:col-span-3"><label className={erpLabelCls}>Receipt attachment name</label><input type="file" onChange={(e) => setReceiptName(e.target.files?.[0]?.name || '')} className="text-[12px] text-[#5c615a]" />{receiptName && <span className="ml-2 text-[11px]">{receiptName}</span>}</div>
        <div className="flex items-end justify-end"><button type="submit" className={erpBtnPrimary}>Record expense</button></div>
      </form>

      <div className="mt-5 flex justify-end">
        <select value={filterCat} onChange={(e) => setFilterCat(e.target.value as typeof filterCat)} className="min-h-9 rounded-lg border border-[#e5e5e0] bg-white px-3 text-[13px] dark:border-[#2a2f2c] dark:bg-[#181b19]">
          <option value="all">All categories</option>
          {(Object.keys(EXPENSE_CATEGORY_LABELS) as ExpenseCategory[]).map((c) => <option key={c} value={c}>{EXPENSE_CATEGORY_LABELS[c]}</option>)}
        </select>
      </div>

      <section className="mt-3 overflow-hidden rounded-xl border border-[#e5e5e0] bg-white dark:border-[#2a2f2c] dark:bg-[#181b19]">
        {!mounted || visible.length === 0 ? (
          <ErpEmptyState title="No expenses recorded" description="Use the form above to record operating expenses and automatically update your P&L." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#e5e5e0] text-[12px] font-medium text-[#5c615a] dark:border-[#2a2f2c]">
                  <th className="px-4 py-3">Ref</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Category</th><th className="px-4 py-3">Description</th><th className="px-4 py-3">Method</th><th className="px-4 py-3 text-right">Base</th><th className="px-4 py-3 text-right">GST</th><th className="px-4 py-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e5e0] dark:divide-[#2a2f2c]">
                {visible.map((e) => (
                  <tr key={e.id}>
                    <td className="px-4 py-3 font-mono-num font-semibold">{e.expense_number}</td>
                    <td className="px-4 py-3 font-mono-num text-[#5c615a]">{e.expense_date}</td>
                    <td className="px-4 py-3">{EXPENSE_CATEGORY_LABELS[e.category]}</td>
                    <td className="px-4 py-3">{e.description}{e.receipt_name && <span className="ml-2 text-[11px] text-[#5c615a]">({e.receipt_name})</span>}</td>
                    <td className="px-4 py-3 capitalize text-[#5c615a]">{e.payment_method.replace('_', ' ')}</td>
                    <td className="px-4 py-3 text-right font-mono-num">{formatINR(e.amount)}</td>
                    <td className="px-4 py-3 text-right font-mono-num">{formatINR(e.gst_amount)}</td>
                    <td className="px-4 py-3 text-right font-mono-num font-semibold">{formatINR(e.total_amount)}</td>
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
