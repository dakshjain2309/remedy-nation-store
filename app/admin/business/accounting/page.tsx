'use client';

import { useMemo, useState } from 'react';
import { computeFinancialStatements, isJournalBalanced } from '@/lib/erp/accounting';
import { formatINR } from '@/lib/erp/export-excel';
import { toIsoDate } from '@/lib/erp/numbering';
import type { IncomeCategory } from '@/lib/erp/types';
import { useErpStore } from '@/lib/store/erp-store';
import {
  ErpKpiGrid,
  ErpNotice,
  ErpPageHeader,
  ErpTabs,
  erpBtnPrimary,
  erpInputCls,
  erpLabelCls,
  useMounted,
} from '@/components/erp/ErpUI';

export default function AccountingPage() {
  const mounted = useMounted();
  const journalEntries = useErpStore((s) => s.journalEntries);
  const payments = useErpStore((s) => s.payments);
  const addIncomeEntry = useErpStore((s) => s.addIncomeEntry);

  const [tab, setTab] = useState<'pnl' | 'balance' | 'trial' | 'cashflow' | 'journals' | 'daybook' | 'income'>('pnl');
  const [incDate, setIncDate] = useState(toIsoDate(new Date()));
  const [incCat, setIncCat] = useState<IncomeCategory>('service_income');
  const [incDesc, setIncDesc] = useState('');
  const [incAmount, setIncAmount] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  const fs = useMemo(() => computeFinancialStatements(journalEntries), [journalEntries]);
  const cashIn = payments.filter((p) => p.direction === 'incoming').reduce((s, p) => s + p.amount, 0);
  const cashOut = payments.filter((p) => p.direction === 'outgoing').reduce((s, p) => s + p.amount, 0);

  const handleAddIncome = (e: React.FormEvent) => {
    e.preventDefault();
    if (!incDesc.trim() || incAmount <= 0) return;
    addIncomeEntry({
      entry_date: incDate,
      category: incCat,
      description: incDesc,
      amount: incAmount,
      payment_method: 'bank_transfer',
    });
    setIncDesc('');
    setIncAmount(0);
    setNotice('Recorded other business income and posted balanced double-entry journal.');
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
      <ErpPageHeader
        title="Business Accounting"
        description="Balanced double-entry ledger with Profit & Loss, Balance Sheet, Trial Balance, Cash Flow, Day Book, Cash/Bank Books, and Journals."
        actions={<button type="button" onClick={() => window.print()} className={erpBtnPrimary}>Print statement</button>}
      />

      <ErpNotice message={notice} tone="success" onClose={() => setNotice(null)} />

      <ErpKpiGrid
        cols={4}
        items={[
          { label: 'Net sales', value: mounted ? formatINR(fs.pnl.netSales, 0) : '—' },
          { label: 'Gross profit', value: mounted ? formatINR(fs.pnl.grossProfit, 0) : '—', tone: fs.pnl.grossProfit >= 0 ? 'positive' : 'danger' },
          { label: 'Net profit', value: mounted ? formatINR(fs.pnl.netProfit, 0) : '—', tone: fs.pnl.netProfit >= 0 ? 'positive' : 'danger' },
          {
            label: 'Trial balance',
            value: mounted ? (fs.trialBalance.balanced ? 'Balanced' : 'Check entries') : '—',
            meta: mounted ? `Dr ${formatINR(fs.trialBalance.totalDebit, 0)} = Cr ${formatINR(fs.trialBalance.totalCredit, 0)}` : '',
            tone: fs.trialBalance.balanced ? 'positive' : 'danger',
          },
        ]}
      />

      <div className="mt-5 overflow-x-auto">
        <ErpTabs
          active={tab}
          onChange={setTab}
          tabs={[
            { id: 'pnl', label: 'Profit & Loss' },
            { id: 'balance', label: 'Balance Sheet' },
            { id: 'trial', label: 'Trial Balance' },
            { id: 'cashflow', label: 'Cash & Bank Flow' },
            { id: 'journals', label: 'Journals', count: journalEntries.length },
            { id: 'daybook', label: 'Day Book' },
            { id: 'income', label: 'Record Income' },
          ]}
        />
      </div>

      <section className="print-area mt-4 rounded-xl border border-[#e5e5e0] bg-white p-6 dark:border-[#2a2f2c] dark:bg-[#181b19]">
        {tab === 'pnl' && (
          <div className="space-y-2 text-[14px]">
            <h2 className="text-[17px] font-semibold mb-4">Profit &amp; Loss Statement (Accrual / COGS-adjusted)</h2>
            <Line label="Sales Revenue" value={fs.pnl.salesRevenue} />
            <Line label="Less: Sales Returns & Credit Notes" value={-fs.pnl.salesReturns} />
            <Line label="Net Sales" value={fs.pnl.netSales} bold />
            <Line label="Less: Cost of Goods Sold (COGS)" value={-fs.pnl.netCogs} />
            <Line label="Gross Profit" value={fs.pnl.grossProfit} bold />
            <Line label="Add: Other Business Income" value={fs.pnl.otherIncome} />
            <div className="pt-2 text-[12px] font-semibold text-[#5c615a]">Operating Expenses</div>
            {fs.pnl.expenseBreakdown.map((e) => (
              <Line key={e.label} label={`  ${e.label}`} value={-e.amount} />
            ))}
            <Line label="Total Operating Expenses" value={-fs.pnl.operatingExpenses} bold />
            <div className="border-t border-[#1c4532] pt-3">
              <Line label="Net Profit / (Loss)" value={fs.pnl.netProfit} bold accent />
            </div>
          </div>
        )}

        {tab === 'balance' && (
          <div className="grid grid-cols-1 gap-8 md:grid-cols-2 text-[14px]">
            <div className="space-y-2">
              <h3 className="text-[16px] font-semibold border-b border-[#e5e5e0] pb-2 dark:border-[#2a2f2c]">Assets</h3>
              <Line label="Cash in Hand" value={fs.balanceSheet.assets.cash} />
              <Line label="Bank Account" value={fs.balanceSheet.assets.bank} />
              <Line label="Accounts Receivable" value={fs.balanceSheet.assets.ar} />
              <Line label="Inventory Asset" value={fs.balanceSheet.assets.inventory} />
              <Line label="Input GST Credit" value={fs.balanceSheet.assets.inputGst} />
              <div className="border-t border-[#e5e5e0] pt-2 dark:border-[#2a2f2c]">
                <Line label="Total Assets" value={fs.balanceSheet.assets.totalAssets} bold />
              </div>
            </div>
            <div className="space-y-2">
              <h3 className="text-[16px] font-semibold border-b border-[#e5e5e0] pb-2 dark:border-[#2a2f2c]">Liabilities &amp; Equity</h3>
              <Line label="Accounts Payable" value={fs.balanceSheet.liabilities.ap} />
              <Line label="Output GST Payable" value={fs.balanceSheet.liabilities.outputGst} />
              <Line label="Customer Advances" value={fs.balanceSheet.liabilities.customerAdvances} />
              <Line label="Total Liabilities" value={fs.balanceSheet.liabilities.totalLiabilities} bold />
              <Line label="Owner Equity" value={fs.balanceSheet.equity.ownerEquity} />
              <Line label="Current Period Earnings" value={fs.balanceSheet.equity.currentEarnings} />
              <div className="border-t border-[#e5e5e0] pt-2 dark:border-[#2a2f2c]">
                <Line label="Total Liabilities + Equity" value={fs.balanceSheet.liabilities.totalLiabilities + fs.balanceSheet.equity.totalEquity} bold />
              </div>
            </div>
          </div>
        )}

        {tab === 'trial' && (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#e5e5e0] text-[#5c615a] dark:border-[#2a2f2c]">
                  <th className="py-2">Code</th><th className="py-2">Account</th><th className="py-2">Type</th><th className="py-2 text-right">Debit</th><th className="py-2 text-right">Credit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e5e0] dark:divide-[#2a2f2c]">
                {fs.trialBalance.rows.map((r) => (
                  <tr key={r.code}>
                    <td className="py-2 font-mono-num">{r.code}</td>
                    <td className="py-2 font-medium">{r.name}</td>
                    <td className="py-2 capitalize text-[#5c615a]">{r.account_type}</td>
                    <td className="py-2 text-right font-mono-num">{r.net_debit > 0 ? formatINR(r.net_debit) : '—'}</td>
                    <td className="py-2 text-right font-mono-num">{r.net_credit > 0 ? formatINR(r.net_credit) : '—'}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-[#1c4532] font-semibold">
                  <td colSpan={3} className="py-2.5">Totals</td>
                  <td className="py-2.5 text-right font-mono-num">{formatINR(fs.trialBalance.totalDebit)}</td>
                  <td className="py-2.5 text-right font-mono-num">{formatINR(fs.trialBalance.totalCredit)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {tab === 'cashflow' && (
          <div className="space-y-3 text-[14px]">
            <h2 className="text-[16px] font-semibold">Cash &amp; Bank Book Summary</h2>
            <Line label="Cash in Hand (1000)" value={fs.balanceSheet.assets.cash} />
            <Line label="Bank Account (1010)" value={fs.balanceSheet.assets.bank} />
            <Line label="Total Cash & Bank Balance" value={fs.balanceSheet.assets.cash + fs.balanceSheet.assets.bank} bold accent />
            <Line label="Customer Receipts (Inflow)" value={cashIn} />
            <Line label="Supplier & Outgoing Payments" value={-cashOut} />
            <Line label="Net Recorded Flow" value={cashIn - cashOut} bold />
          </div>
        )}

        {(tab === 'journals' || tab === 'daybook') && (
          <div className="space-y-4">
            {journalEntries.length === 0 ? (
              <p className="py-8 text-center text-[13px] text-[#5c615a]">Journal entries are automatically generated when you issue invoices, record purchases, expenses, income, or payments.</p>
            ) : (
              journalEntries.map((jv) => {
                const check = isJournalBalanced(jv.lines);
                return (
                  <div key={jv.id} className="rounded-lg border border-[#e5e5e0] p-4 dark:border-[#2a2f2c]">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
                      <span className="font-mono-num font-semibold">{jv.entry_number} · {jv.entry_date}</span>
                      <span className={check.balanced ? 'text-[#15803d]' : 'text-[#b91c1c]'}>
                        {jv.is_reversal ? 'Reversal · ' : ''}
                        {check.balanced ? 'Balanced' : 'Unbalanced'}
                      </span>
                    </div>
                    <p className="mt-1 text-[13px] text-[#5c615a]">{jv.narration}</p>
                    <table className="mt-2 w-full text-[12px]">
                      <tbody>
                        {jv.lines.map((l, i) => (
                          <tr key={i} className="border-t border-[#efefef] dark:border-[#212522]">
                            <td className="py-1 font-mono-num w-16">{l.account_code}</td>
                            <td className="py-1">{l.account_name}</td>
                            <td className="py-1 text-right font-mono-num w-28">{l.debit > 0 ? formatINR(l.debit) : ''}</td>
                            <td className="py-1 text-right font-mono-num w-28">{l.credit > 0 ? formatINR(l.credit) : ''}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              })
            )}
          </div>
        )}

        {tab === 'income' && (
          <form onSubmit={handleAddIncome} className="grid max-w-2xl grid-cols-1 gap-4 sm:grid-cols-2">
            <div><label className={erpLabelCls}>Date</label><input type="date" value={incDate} onChange={(e) => setIncDate(e.target.value)} className={erpInputCls} /></div>
            <div>
              <label className={erpLabelCls}>Category</label>
              <select value={incCat} onChange={(e) => setIncCat(e.target.value as IncomeCategory)} className={erpInputCls}>
                <option value="service_income">Service / Consultation income</option>
                <option value="other_income">Other income</option>
                <option value="interest">Interest received</option>
                <option value="commission">Commission income</option>
              </select>
            </div>
            <div className="sm:col-span-2"><label className={erpLabelCls}>Description *</label><input required value={incDesc} onChange={(e) => setIncDesc(e.target.value)} className={erpInputCls} placeholder="e.g. Vastu consultation fee" /></div>
            <div><label className={erpLabelCls}>Amount (₹) *</label><input type="number" min="1" step="0.01" required value={incAmount || ''} onChange={(e) => setIncAmount(Number(e.target.value))} className={`${erpInputCls} font-mono-num`} /></div>
            <div className="flex items-end"><button type="submit" className={erpBtnPrimary}>Record income</button></div>
          </form>
        )}
      </section>
    </main>
  );
}

function Line({ label, value, bold = false, accent = false }: { label: string; value: number; bold?: boolean; accent?: boolean }) {
  return (
    <div className={`flex items-center justify-between py-1 ${bold ? 'font-semibold' : ''} ${accent ? 'text-[16px] text-[#1c4532] dark:text-[#7bc49f]' : ''}`}>
      <span className="whitespace-pre">{label}</span>
      <span className="font-mono-num">{formatINR(value)}</span>
    </div>
  );
}
