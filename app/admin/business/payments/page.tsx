'use client';

import { useMemo, useState } from 'react';
import { amountToIndianWords } from '@/lib/erp/gst';
import { formatINR } from '@/lib/erp/export-excel';
import { PAYMENT_METHOD_LABELS, type ErpPayment, type ErpPaymentMethod } from '@/lib/erp/types';
import { useErpStore } from '@/lib/store/erp-store';
import {
  ErpEmptyState,
  ErpKpiGrid,
  ErpPageHeader,
  erpBtnPrimary,
  erpBtnSecondary,
  erpInputCls,
  useMounted,
} from '@/components/erp/ErpUI';

export default function PaymentsPage() {
  const mounted = useMounted();
  const settings = useErpStore((s) => s.settings);
  const payments = useErpStore((s) => s.payments);

  const [dirFilter, setDirFilter] = useState<'all' | 'incoming' | 'outgoing'>('all');
  const [methodFilter, setMethodFilter] = useState<'all' | ErpPaymentMethod>('all');
  const [search, setSearch] = useState('');
  const [receipt, setReceipt] = useState<ErpPayment | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments
      .filter((p) => (dirFilter === 'all' ? true : p.direction === dirFilter))
      .filter((p) => (methodFilter === 'all' ? true : p.payment_method === methodFilter))
      .filter((p) => !q || p.receipt_number.toLowerCase().includes(q) || p.party_name.toLowerCase().includes(q) || p.reference_number.toLowerCase().includes(q));
  }, [payments, dirFilter, methodFilter, search]);

  const totalIn = payments.filter((p) => p.direction === 'incoming').reduce((s, p) => s + p.amount, 0);
  const totalOut = payments.filter((p) => p.direction === 'outgoing').reduce((s, p) => s + p.amount, 0);
  const totalAdv = payments.reduce((s, p) => s + p.unallocated_advance, 0);

  return (
    <main className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
      <ErpPageHeader
        title="Payments & Receipts"
        description="Central transaction history for customer receipts, supplier payouts, advances, and FIFO allocations with printable receipts."
      />

      <ErpKpiGrid
        cols={3}
        items={[
          { label: 'Total received', value: mounted ? formatINR(totalIn) : '—', tone: 'positive' },
          { label: 'Total paid out', value: mounted ? formatINR(totalOut) : '—' },
          { label: 'Unallocated advances', value: mounted ? formatINR(totalAdv) : '—' },
        ]}
      />

      <div className="mt-5 flex flex-wrap gap-3">
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search receipt, party, UTR…" className={`${erpInputCls} max-w-xs`} />
        <select value={dirFilter} onChange={(e) => setDirFilter(e.target.value as typeof dirFilter)} className="min-h-9 rounded-lg border border-[#e5e5e0] bg-white px-3 text-[13px] dark:border-[#2a2f2c] dark:bg-[#181b19]">
          <option value="all">All directions</option><option value="incoming">Incoming (Receipts)</option><option value="outgoing">Outgoing (Payouts)</option>
        </select>
        <select value={methodFilter} onChange={(e) => setMethodFilter(e.target.value as typeof methodFilter)} className="min-h-9 rounded-lg border border-[#e5e5e0] bg-white px-3 text-[13px] dark:border-[#2a2f2c] dark:bg-[#181b19]">
          <option value="all">All methods</option>
          {(Object.keys(PAYMENT_METHOD_LABELS) as ErpPaymentMethod[]).map((m) => <option key={m} value={m}>{PAYMENT_METHOD_LABELS[m]}</option>)}
        </select>
      </div>

      <section className="mt-4 overflow-hidden rounded-xl border border-[#e5e5e0] bg-white dark:border-[#2a2f2c] dark:bg-[#181b19]">
        {!mounted || filtered.length === 0 ? (
          <ErpEmptyState title="No payment transactions yet" description="Record lump-sum FIFO payments from Customers or Suppliers, or mark invoices paid on creation." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#e5e5e0] text-[12px] font-medium text-[#5c615a] dark:border-[#2a2f2c]">
                  <th className="px-4 py-3">Receipt</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Party</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Method</th><th className="px-4 py-3">Allocations</th><th className="px-4 py-3 text-right">Amount</th><th className="px-4 py-3 text-right">Print</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e5e0] dark:divide-[#2a2f2c]">
                {filtered.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-mono-num font-semibold">{p.receipt_number}</td>
                    <td className="px-4 py-3 font-mono-num text-[#5c615a]">{p.payment_date}</td>
                    <td className="px-4 py-3 font-medium">{p.party_name}</td>
                    <td className={`px-4 py-3 text-[12px] font-medium ${p.direction === 'incoming' ? 'text-[#15803d]' : 'text-[#b45309]'}`}>
                      {p.direction === 'incoming' ? 'Receipt' : 'Payout'}
                    </td>
                    <td className="px-4 py-3">{PAYMENT_METHOD_LABELS[p.payment_method]}</td>
                    <td className="px-4 py-3 font-mono-num text-[11px] text-[#5c615a]">
                      {p.allocations.map((a) => `${a.target_number} (₹${a.allocated_amount})`).join(', ') || 'Advance credit'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num font-semibold">{formatINR(p.amount)}</td>
                    <td className="px-4 py-3 text-right">
                      <button type="button" onClick={() => setReceipt(p)} className={erpBtnSecondary}>Receipt</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {receipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:static print:bg-white">
          <div className="print-area w-full max-w-lg rounded-xl border border-[#e5e5e0] bg-white p-6 text-[#111312]">
            <div className="flex items-start justify-between border-b border-[#d9dbd4] pb-3">
              <div>
                <h2 className="text-lg font-bold">{settings.business_name}</h2>
                <p className="text-[12px] text-[#4a4f49]">Payment {receipt.direction === 'incoming' ? 'Receipt' : 'Voucher'}</p>
              </div>
              <p className="font-mono-num text-[13px] font-semibold">{receipt.receipt_number}</p>
            </div>
            <div className="mt-4 space-y-2 text-[13px]">
              <p><strong>Date:</strong> <span className="font-mono-num">{receipt.payment_date}</span></p>
              <p><strong>Party:</strong> {receipt.party_name}</p>
              <p><strong>Method:</strong> {PAYMENT_METHOD_LABELS[receipt.payment_method]} {receipt.reference_number && `(${receipt.reference_number})`}</p>
              <p><strong>Amount:</strong> <span className="font-mono-num text-base font-bold">{formatINR(receipt.amount)}</span></p>
              <p className="text-[12px] text-[#4a4f49]">{amountToIndianWords(receipt.amount)}</p>
              {receipt.allocations.length > 0 && (
                <div className="border-t border-[#e5e5e0] pt-2">
                  <p className="font-semibold text-[12px]">Applied to:</p>
                  {receipt.allocations.map((a) => (
                    <p key={a.id} className="font-mono-num text-[12px]">{a.target_number} — {formatINR(a.allocated_amount)}</p>
                  ))}
                </div>
              )}
              {receipt.unallocated_advance > 0 && (
                <p className="text-[12px] text-[#15803d]">Unallocated advance credit: {formatINR(receipt.unallocated_advance)}</p>
              )}
            </div>
            <div className="no-print mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => window.print()} className={erpBtnPrimary}>Print</button>
              <button type="button" onClick={() => setReceipt(null)} className={erpBtnSecondary}>Close</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
