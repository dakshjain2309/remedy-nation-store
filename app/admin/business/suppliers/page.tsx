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

export default function SuppliersLedgerPage() {
  const mounted = useMounted();
  const suppliers = useErpStore((s) => s.suppliers);
  const purchases = useErpStore((s) => s.purchases);
  const payments = useErpStore((s) => s.payments);
  const addSupplier = useErpStore((s) => s.addSupplier);
  const recordSupplierPayment = useErpStore((s) => s.recordSupplierPayment);

  const [showAdd, setShowAdd] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [gstin, setGstin] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [stateCode, setStateCode] = useState('07');
  const [bankName, setBankName] = useState('');
  const [bankAcc, setBankAcc] = useState('');
  const [bankIfsc, setBankIfsc] = useState('');

  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState<ErpPaymentMethod>('bank_transfer');
  const [payRef, setPayRef] = useState('');
  const [notice, setNotice] = useState<{ msg: string; tone: 'success' | 'error' } | null>(null);

  const selected = suppliers.find((s) => s.id === selectedId) || null;
  const gstinCheck = useMemo(() => (gstin.trim() ? validateGSTIN(gstin) : null), [gstin]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const st = INDIAN_STATES.find((s) => s.code === stateCode);
    const created = addSupplier({
      name,
      business_name: businessName,
      gstin,
      phone,
      email,
      address,
      state: st?.name || 'Delhi',
      state_code: stateCode,
      pin_code: '',
      opening_balance: 0,
      bank_name: bankName,
      bank_account_number: bankAcc,
      bank_ifsc: bankIfsc,
    });
    setSelectedId(created.id);
    setShowAdd(false);
    setName(''); setBusinessName(''); setGstin(''); setPhone(''); setEmail(''); setAddress('');
    setNotice({ msg: `Added supplier ${created.name}.`, tone: 'success' });
  };

  const handlePay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const res = recordSupplierPayment({
      supplier_id: selected.id,
      amount: payAmount,
      payment_method: payMethod,
      reference_number: payRef,
    });
    if (res.ok && res.payment) {
      setNotice({
        msg: `Paid ${formatINR(res.payment.amount)} (${res.payment.receipt_number}) allocated via FIFO across ${res.payment.allocations.length} bill(s).`,
        tone: 'success',
      });
      setPayAmount(0);
      setPayRef('');
    } else {
      setNotice({ msg: res.error || 'Payment failed.', tone: 'error' });
    }
  };

  const summaryFor = (id: string) => {
    const bills = purchases.filter((p) => p.supplier_id === id && p.status !== 'cancelled' && p.status !== 'returned');
    const pays = payments.filter((p) => p.direction === 'outgoing' && p.party_id === id);
    return {
      bills,
      pays,
      total: bills.reduce((s, b) => s + b.grand_total, 0),
      paid: pays.reduce((s, p) => s + p.amount, 0),
      due: bills.reduce((s, b) => s + b.balance_due, 0),
    };
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
      <ErpPageHeader
        title="Suppliers & Ledger"
        description="Manage vendor profiles, bank details, GSTIN validation, purchase bills, and FIFO lump-sum supplier payouts."
        actions={
          <button type="button" onClick={() => setShowAdd((v) => !v)} className={erpBtnPrimary}>
            {showAdd ? 'Close form' : '+ Add supplier'}
          </button>
        }
      />

      <ErpNotice message={notice?.msg ?? null} tone={notice?.tone} onClose={() => setNotice(null)} />

      {showAdd && (
        <form onSubmit={handleAdd} className="mt-5 rounded-xl border border-[#e5e5e0] bg-white p-6 dark:border-[#2a2f2c] dark:bg-[#181b19]">
          <h2 className="text-[16px] font-semibold">New Supplier</h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div><label className={erpLabelCls}>Contact name *</label><input required value={name} onChange={(e) => setName(e.target.value)} className={erpInputCls} /></div>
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
            <div className="sm:col-span-3"><label className={erpLabelCls}>Address</label><input value={address} onChange={(e) => setAddress(e.target.value)} className={erpInputCls} /></div>
            <div><label className={erpLabelCls}>Bank name</label><input value={bankName} onChange={(e) => setBankName(e.target.value)} className={erpInputCls} /></div>
            <div><label className={erpLabelCls}>Account number</label><input value={bankAcc} onChange={(e) => setBankAcc(e.target.value)} className={`${erpInputCls} font-mono-num`} /></div>
            <div><label className={erpLabelCls}>IFSC</label><input value={bankIfsc} onChange={(e) => setBankIfsc(e.target.value.toUpperCase())} className={`${erpInputCls} font-mono-num`} /></div>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={() => setShowAdd(false)} className={erpBtnSecondary}>Cancel</button>
            <button type="submit" className={erpBtnPrimary}>Save supplier</button>
          </div>
        </form>
      )}

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
        <section className="overflow-hidden rounded-xl border border-[#e5e5e0] bg-white dark:border-[#2a2f2c] dark:bg-[#181b19] lg:col-span-1">
          <div className="border-b border-[#e5e5e0] px-4 py-3 text-[14px] font-semibold dark:border-[#2a2f2c]">
            Supplier Directory ({mounted ? suppliers.length : 0})
          </div>
          {!mounted || suppliers.length === 0 ? (
            <ErpEmptyState title="No suppliers yet" description="Add suppliers to record purchases and settle payable balances." />
          ) : (
            <div className="divide-y divide-[#e5e5e0] dark:divide-[#2a2f2c]">
              {suppliers.map((sup) => {
                const s = summaryFor(sup.id);
                return (
                  <button
                    key={sup.id}
                    type="button"
                    onClick={() => setSelectedId(sup.id)}
                    className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left cursor-pointer ${
                      selectedId === sup.id ? 'bg-[#edf3ef] dark:bg-[#1d2b24]' : 'hover:bg-[#f6f6f4] dark:hover:bg-[#212522]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-semibold">{sup.business_name || sup.name}</p>
                      <p className="truncate text-[11px] text-[#5c615a]">{sup.state} · {sup.gstin || 'No GSTIN'}</p>
                    </div>
                    <span className="font-mono-num text-[12px] font-semibold text-[#b45309] shrink-0">{formatINR(s.due, 0)}</span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-[#e5e5e0] bg-white p-5 dark:border-[#2a2f2c] dark:bg-[#181b19] lg:col-span-2">
          {!selected ? (
            <p className="py-12 text-center text-[13px] text-[#5c615a]">Select a supplier to view purchases, bank info, and record FIFO payments.</p>
          ) : (() => {
            const s = summaryFor(selected.id);
            return (
              <div>
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#e5e5e0] pb-4 dark:border-[#2a2f2c]">
                  <div>
                    <h2 className="text-[18px] font-semibold">{selected.business_name || selected.name}</h2>
                    <p className="text-[12px] text-[#5c615a]">{selected.state} · {selected.gstin || 'No GSTIN'} · {selected.phone}</p>
                    {selected.bank_account_number && (
                      <p className="font-mono-num text-[11px] text-[#5c615a] mt-0.5">
                        Bank: {selected.bank_name} · {selected.bank_account_number} ({selected.bank_ifsc})
                      </p>
                    )}
                  </div>
                  <div className="text-right font-mono-num text-[12px]">
                    <p>Purchases: <strong>{formatINR(s.total)}</strong></p>
                    <p className="text-[#15803d]">Paid: <strong>{formatINR(s.paid)}</strong></p>
                    <p className="text-[#b45309]">Payable: <strong>{formatINR(s.due)}</strong></p>
                  </div>
                </div>

                <form onSubmit={handlePay} className="mt-4 grid grid-cols-1 gap-3 rounded-lg border border-[#e5e5e0] bg-[#fafaf8] p-4 dark:border-[#2a2f2c] dark:bg-[#111312] sm:grid-cols-4">
                  <div><label className={erpLabelCls}>Amount (₹)</label><input type="number" min="1" step="0.01" required value={payAmount || ''} onChange={(e) => setPayAmount(Number(e.target.value))} className={`${erpInputCls} font-mono-num`} /></div>
                  <div>
                    <label className={erpLabelCls}>Method</label>
                    <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as ErpPaymentMethod)} className={erpInputCls}>
                      {(Object.keys(PAYMENT_METHOD_LABELS) as ErpPaymentMethod[]).map((m) => <option key={m} value={m}>{PAYMENT_METHOD_LABELS[m]}</option>)}
                    </select>
                  </div>
                  <div><label className={erpLabelCls}>Ref / UTR</label><input value={payRef} onChange={(e) => setPayRef(e.target.value)} className={erpInputCls} /></div>
                  <div className="flex items-end"><button type="submit" className={`${erpBtnPrimary} w-full`}>Pay (FIFO)</button></div>
                </form>

                <div className="mt-5 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-[12.5px]">
                    <thead>
                      <tr className="border-b border-[#e5e5e0] text-[#5c615a] dark:border-[#2a2f2c]">
                        <th className="py-2">Date</th><th className="py-2">Ref</th><th className="py-2">Type</th><th className="py-2 text-right">Amount</th><th className="py-2 text-right">Balance Due</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e5e5e0] dark:divide-[#2a2f2c]">
                      {s.bills.map((b) => (
                        <tr key={b.id}>
                          <td className="py-2 font-mono-num">{b.purchase_date}</td>
                          <td className="py-2 font-mono-num font-semibold">{b.purchase_number}</td>
                          <td className="py-2">Bill ({b.supplier_invoice_number})</td>
                          <td className="py-2 text-right font-mono-num">{formatINR(b.grand_total)}</td>
                          <td className="py-2 text-right font-mono-num text-[#b45309]">{formatINR(b.balance_due)}</td>
                        </tr>
                      ))}
                      {s.pays.map((p) => (
                        <tr key={p.id}>
                          <td className="py-2 font-mono-num">{p.payment_date}</td>
                          <td className="py-2 font-mono-num font-semibold">{p.receipt_number}</td>
                          <td className="py-2">Payment (FIFO)</td>
                          <td className="py-2 text-right font-mono-num text-[#15803d]">{formatINR(p.amount)}</td>
                          <td className="py-2 text-right font-mono-num text-[11px] text-[#5c615a]">
                            {p.allocations.map((a) => `${a.target_number}: ₹${a.allocated_amount}`).join(', ')}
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
