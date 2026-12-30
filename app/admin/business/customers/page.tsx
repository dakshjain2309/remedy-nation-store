'use client';

import { useMemo, useState } from 'react';
import { validateGSTIN } from '@/lib/erp/gst';
import { INDIAN_STATES } from '@/lib/erp/indian-states';
import { formatINR } from '@/lib/erp/export-excel';
import { PAYMENT_METHOD_LABELS, type ErpPaymentMethod } from '@/lib/erp/types';
import { useErpStore } from '@/lib/store/erp-store';
import {
  ErpEmptyState,
  ErpNotice,
  ErpPageHeader,
  erpBtnPrimary,
  erpBtnSecondary,
  erpInputCls,
  erpLabelCls,
  useMounted,
} from '@/components/erp/ErpUI';

export default function CustomersLedgerPage() {
  const mounted = useMounted();
  const customers = useErpStore((s) => s.customers);
  const documents = useErpStore((s) => s.documents);
  const payments = useErpStore((s) => s.payments);
  const addCustomer = useErpStore((s) => s.addCustomer);
  const recordCustomerPayment = useErpStore((s) => s.recordCustomerPayment);

  const [showAdd, setShowAdd] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [gstin, setGstin] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [stateCode, setStateCode] = useState('07');
  const [openingBalance, setOpeningBalance] = useState(0);

  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState<ErpPaymentMethod>('upi');
  const [payRef, setPayRef] = useState('');
  const [notice, setNotice] = useState<{ msg: string; tone: 'success' | 'error' } | null>(null);

  const selected = customers.find((c) => c.id === selectedId) || null;
  const gstinCheck = useMemo(() => (gstin.trim() ? validateGSTIN(gstin) : null), [gstin]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const st = INDIAN_STATES.find((s) => s.code === stateCode);
    const created = addCustomer({
      name,
      business_name: businessName,
      gstin,
      customer_type: gstin.trim() ? 'b2b' : 'b2c',
      phone,
      email,
      billing_address: address,
      shipping_address: address,
      state: st?.name || 'Delhi',
      state_code: stateCode,
      pin_code: '',
      opening_balance: openingBalance,
    });
    setSelectedId(created.id);
    setShowAdd(false);
    setName('');
    setBusinessName('');
    setGstin('');
    setPhone('');
    setEmail('');
    setAddress('');
    setOpeningBalance(0);
    setNotice({ msg: `Added customer ${created.name}.`, tone: 'success' });
  };

  const handleFifoPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const res = recordCustomerPayment({
      customer_id: selected.id,
      amount: payAmount,
      payment_method: payMethod,
      reference_number: payRef,
      allocation_mode: 'fifo',
    });
    if (res.ok && res.payment) {
      setNotice({
        msg: `Received ${formatINR(res.payment.amount)} (${res.payment.receipt_number}). Allocated to ${res.payment.allocations.length} oldest invoice(s) via FIFO; advance credit: ${formatINR(res.payment.unallocated_advance)}.`,
        tone: 'success',
      });
      setPayAmount(0);
      setPayRef('');
    } else {
      setNotice({ msg: res.error || 'Payment failed.', tone: 'error' });
    }
  };

  const customerSummary = (customerId: string) => {
    const invs = documents.filter(
      (d) => d.customer_id === customerId && (d.doc_type === 'tax_invoice' || d.doc_type === 'bill_of_supply') && d.status !== 'cancelled'
    );
    const pays = payments.filter((p) => p.direction === 'incoming' && p.party_id === customerId);
    return {
      invoices: invs,
      payments: pays,
      totalSales: invs.reduce((s, d) => s + d.grand_total, 0),
      totalPaid: pays.reduce((s, p) => s + p.amount, 0),
      outstanding: invs.reduce((s, d) => s + d.balance_due, 0),
    };
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
      <ErpPageHeader
        title="Customers & Ledger"
        description="Manage customer profiles, GSTIN validation, running ledgers, and lump-sum FIFO invoice payment allocation."
        actions={
          <button type="button" onClick={() => setShowAdd((v) => !v)} className={erpBtnPrimary}>
            {showAdd ? 'Close form' : '+ Add customer'}
          </button>
        }
      />

      <ErpNotice message={notice?.msg ?? null} tone={notice?.tone} onClose={() => setNotice(null)} />

      {showAdd && (
        <form onSubmit={handleAdd} className="mt-5 rounded-xl border border-[#e5e5e0] bg-white p-6 dark:border-[#2a2f2c] dark:bg-[#181b19]">
          <h2 className="text-[16px] font-semibold">New Customer</h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div><label className={erpLabelCls}>Customer name *</label><input required value={name} onChange={(e) => setName(e.target.value)} className={erpInputCls} /></div>
            <div><label className={erpLabelCls}>Business name</label><input value={businessName} onChange={(e) => setBusinessName(e.target.value)} className={erpInputCls} /></div>
            <div>
              <label className={erpLabelCls}>GSTIN</label>
              <input maxLength={15} value={gstin} onChange={(e) => setGstin(e.target.value.toUpperCase())} className={`${erpInputCls} font-mono-num`} />
              {gstinCheck && (
                <p className={`mt-1 text-[11px] ${gstinCheck.valid ? 'text-[#15803d]' : 'text-[#b91c1c]'}`}>
                  {gstinCheck.valid ? `Valid format/checksum (${gstinCheck.stateName})` : gstinCheck.errors[0]}
                </p>
              )}
            </div>
            <div><label className={erpLabelCls}>Phone</label><input value={phone} onChange={(e) => setPhone(e.target.value)} className={erpInputCls} /></div>
            <div><label className={erpLabelCls}>Email</label><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={erpInputCls} /></div>
            <div>
              <label className={erpLabelCls}>State</label>
              <select value={stateCode} onChange={(e) => setStateCode(e.target.value)} className={erpInputCls}>
                {INDIAN_STATES.map((s) => <option key={s.code} value={s.code}>{s.code} — {s.name}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2"><label className={erpLabelCls}>Address</label><input value={address} onChange={(e) => setAddress(e.target.value)} className={erpInputCls} /></div>
            <div><label className={erpLabelCls}>Opening balance (₹)</label><input type="number" step="0.01" value={openingBalance} onChange={(e) => setOpeningBalance(Number(e.target.value))} className={`${erpInputCls} font-mono-num`} /></div>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={() => setShowAdd(false)} className={erpBtnSecondary}>Cancel</button>
            <button type="submit" className={erpBtnPrimary}>Save customer</button>
          </div>
        </form>
      )}

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Directory */}
        <section className="overflow-hidden rounded-xl border border-[#e5e5e0] bg-white dark:border-[#2a2f2c] dark:bg-[#181b19] lg:col-span-1">
          <div className="border-b border-[#e5e5e0] px-4 py-3 text-[14px] font-semibold dark:border-[#2a2f2c]">
            Customer Directory ({mounted ? customers.length : 0})
          </div>
          {!mounted || customers.length === 0 ? (
            <ErpEmptyState title="No customers yet" description="Customers added here or created inline on invoices appear in this directory." />
          ) : (
            <div className="divide-y divide-[#e5e5e0] dark:divide-[#2a2f2c]">
              {customers.map((c) => {
                const s = customerSummary(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedId(c.id)}
                    className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors cursor-pointer ${
                      selectedId === c.id ? 'bg-[#edf3ef] dark:bg-[#1d2b24]' : 'hover:bg-[#f6f6f4] dark:hover:bg-[#212522]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-semibold">{c.business_name || c.name}</p>
                      <p className="truncate text-[11px] text-[#5c615a] dark:text-[#9aa097]">
                        {c.state} · {c.gstin || 'B2C'}
                      </p>
                    </div>
                    <span className="font-mono-num text-[12px] font-semibold shrink-0 text-[#b45309] dark:text-[#f59e0b]">
                      {formatINR(s.outstanding, 0)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Ledger Profile */}
        <section className="rounded-xl border border-[#e5e5e0] bg-white p-5 dark:border-[#2a2f2c] dark:bg-[#181b19] lg:col-span-2">
          {!selected ? (
            <p className="py-12 text-center text-[13px] text-[#5c615a]">Select a customer to view their ledger and record FIFO lump-sum payments.</p>
          ) : (() => {
            const s = customerSummary(selected.id);
            return (
              <div>
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#e5e5e0] pb-4 dark:border-[#2a2f2c]">
                  <div>
                    <h2 className="text-[18px] font-semibold">{selected.business_name || selected.name}</h2>
                    <p className="text-[12px] text-[#5c615a]">{selected.state} ({selected.state_code}) · {selected.gstin || 'Unregistered / B2C'} · {selected.phone || selected.email}</p>
                  </div>
                  <div className="text-right font-mono-num text-[12px]">
                    <p>Total Sales: <strong>{formatINR(s.totalSales)}</strong></p>
                    <p className="text-[#15803d]">Paid: <strong>{formatINR(s.totalPaid)}</strong></p>
                    <p className="text-[#b45309]">Outstanding: <strong>{formatINR(s.outstanding)}</strong></p>
                    <p className="text-[#5c615a]">Advance Credit: <strong>{formatINR(selected.advance_balance)}</strong></p>
                  </div>
                </div>

                {/* FIFO Payment Box */}
                <form onSubmit={handleFifoPayment} className="mt-4 grid grid-cols-1 gap-3 rounded-lg border border-[#e5e5e0] bg-[#fafaf8] p-4 dark:border-[#2a2f2c] dark:bg-[#111312] sm:grid-cols-4">
                  <div>
                    <label className={erpLabelCls}>Lump-sum amount (₹)</label>
                    <input type="number" min="1" step="0.01" required value={payAmount || ''} onChange={(e) => setPayAmount(Number(e.target.value))} className={`${erpInputCls} font-mono-num`} />
                  </div>
                  <div>
                    <label className={erpLabelCls}>Method</label>
                    <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as ErpPaymentMethod)} className={erpInputCls}>
                      {(Object.keys(PAYMENT_METHOD_LABELS) as ErpPaymentMethod[]).map((m) => <option key={m} value={m}>{PAYMENT_METHOD_LABELS[m]}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className={erpLabelCls}>Reference / UTR</label>
                    <input value={payRef} onChange={(e) => setPayRef(e.target.value)} className={erpInputCls} />
                  </div>
                  <div className="flex items-end">
                    <button type="submit" className={`${erpBtnPrimary} w-full`}>Allocate (FIFO)</button>
                  </div>
                </form>

                {/* Ledger History */}
                <h3 className="mt-5 text-[14px] font-semibold">Invoice &amp; Payment History</h3>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-[12.5px]">
                    <thead>
                      <tr className="border-b border-[#e5e5e0] text-[#5c615a] dark:border-[#2a2f2c]">
                        <th className="py-2">Date</th>
                        <th className="py-2">Ref</th>
                        <th className="py-2">Type</th>
                        <th className="py-2 text-right">Debit</th>
                        <th className="py-2 text-right">Credit</th>
                        <th className="py-2 text-right">Due / Adv</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e5e5e0] dark:divide-[#2a2f2c]">
                      {s.invoices.map((inv) => (
                        <tr key={inv.id}>
                          <td className="py-2 font-mono-num">{inv.issue_date}</td>
                          <td className="py-2 font-mono-num font-semibold">{inv.doc_number}</td>
                          <td className="py-2">Invoice</td>
                          <td className="py-2 text-right font-mono-num">{formatINR(inv.grand_total)}</td>
                          <td className="py-2 text-right font-mono-num">—</td>
                          <td className="py-2 text-right font-mono-num text-[#b45309]">{formatINR(inv.balance_due)}</td>
                        </tr>
                      ))}
                      {s.payments.map((p) => (
                        <tr key={p.id}>
                          <td className="py-2 font-mono-num">{p.payment_date}</td>
                          <td className="py-2 font-mono-num font-semibold">{p.receipt_number}</td>
                          <td className="py-2">Receipt ({p.allocation_mode.toUpperCase()})</td>
                          <td className="py-2 text-right font-mono-num">—</td>
                          <td className="py-2 text-right font-mono-num text-[#15803d]">{formatINR(p.amount)}</td>
                          <td className="py-2 text-right font-mono-num text-[11px] text-[#5c615a]">
                            {p.allocations.map((a) => `${a.target_number}: ₹${a.allocated_amount}`).join(', ')}
                            {p.unallocated_advance > 0 ? ` · Adv ₹${p.unallocated_advance}` : ''}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}
        </section>
      </div>
    </main>
  );
}
