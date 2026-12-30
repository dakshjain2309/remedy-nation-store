'use client';

import { useMemo, useState } from 'react';
import { computeFinancialStatements } from '@/lib/erp/accounting';
import { downloadExcelSheet, formatINR } from '@/lib/erp/export-excel';
import { isDateInRange, resolveDateRange, type DateRangePreset } from '@/lib/erp/numbering';
import { useErpStore } from '@/lib/store/erp-store';
import { useDemoOrdersStore } from '@/lib/store/demo-orders';
import { useCatalog } from '@/lib/store/use-catalog';
import {
  ErpDateFilter,
  ErpNotice,
  ErpPageHeader,
  erpBtnPrimary,
  erpBtnSecondary,
} from '@/components/erp/ErpUI';

type ReportId =
  | 'sales'
  | 'purchase'
  | 'inventory'
  | 'stock_valuation'
  | 'pnl'
  | 'cash_flow'
  | 'balance_sheet'
  | 'customer_outstanding'
  | 'supplier_outstanding'
  | 'expense'
  | 'gst_summary'
  | 'hsn_sales'
  | 'product_profitability'
  | 'payment_collection'
  | 'ecommerce_orders';

const REPORT_LIST: Array<{ id: ReportId; label: string }> = [
  { id: 'sales', label: '1. Sales Report' },
  { id: 'purchase', label: '2. Purchase Report' },
  { id: 'inventory', label: '3. Inventory Report' },
  { id: 'stock_valuation', label: '4. Stock Valuation' },
  { id: 'pnl', label: '5. Profit & Loss' },
  { id: 'cash_flow', label: '6. Cash Flow' },
  { id: 'balance_sheet', label: '7. Balance Sheet' },
  { id: 'customer_outstanding', label: '8. Customer Outstanding' },
  { id: 'supplier_outstanding', label: '9. Supplier Outstanding' },
  { id: 'expense', label: '10. Expense Report' },
  { id: 'gst_summary', label: '11. GST Summary' },
  { id: 'hsn_sales', label: '12. HSN-Wise Sales' },
  { id: 'product_profitability', label: '13. Product Profitability' },
  { id: 'payment_collection', label: '14. Payment Collection' },
  { id: 'ecommerce_orders', label: '15. Ecommerce Order Report' },
];

export default function ReportsPage() {
  const { products } = useCatalog();
  const orders = useDemoOrdersStore((s) => s.orders);
  const documents = useErpStore((s) => s.documents);
  const purchases = useErpStore((s) => s.purchases);
  const expenses = useErpStore((s) => s.expenses);
  const payments = useErpStore((s) => s.payments);
  const journalEntries = useErpStore((s) => s.journalEntries);
  const productMeta = useErpStore((s) => s.productMeta);

  const [reportId, setReportId] = useState<ReportId>('sales');
  const [preset, setPreset] = useState<DateRangePreset>('current_fy');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const range = useMemo(() => resolveDateRange(preset, customStart, customEnd), [preset, customStart, customEnd]);

  const dataset = useMemo(() => {
    const invs = documents.filter((d) => (d.doc_type === 'tax_invoice' || d.doc_type === 'bill_of_supply') && d.status !== 'cancelled' && isDateInRange(d.issue_date, range.start, range.end));
    const pur = purchases.filter((p) => p.status !== 'cancelled' && isDateInRange(p.purchase_date, range.start, range.end));
    const exp = expenses.filter((e) => isDateInRange(e.expense_date, range.start, range.end));
    const pay = payments.filter((p) => isDateInRange(p.payment_date, range.start, range.end));
    const fs = computeFinancialStatements(journalEntries.filter((j) => isDateInRange(j.entry_date, range.start, range.end)));

    switch (reportId) {
      case 'sales':
        return {
          cols: ['Invoice', 'Date', 'Customer', 'Taxable', 'GST', 'Total'],
          rows: invs.map((d) => [d.doc_number, d.issue_date, d.party_name, d.taxable_value, d.cgst_total + d.sgst_total + d.igst_total, d.grand_total]),
        };
      case 'purchase':
        return {
          cols: ['Purchase #', 'Date', 'Supplier', 'Taxable', 'GST', 'Total'],
          rows: pur.map((p) => [p.purchase_number, p.purchase_date, p.supplier_name, p.taxable_value, p.cgst_total + p.sgst_total + p.igst_total, p.grand_total]),
        };
      case 'inventory':
      case 'stock_valuation':
        return {
          cols: ['Product', 'SKU', 'HSN', 'Stock', 'Unit Cost', 'Valuation'],
          rows: products.map((p) => {
            const m = productMeta[p.id];
            const st = m?.stock_override ?? p.stock_quantity;
            const cost = m?.purchase_price && m.purchase_price > 0 ? m.purchase_price : p.price * 0.6;
            return [p.name, p.sku || '—', m?.hsn_code || '8306', st, cost, Math.round(st * cost)];
          }),
        };
      case 'pnl':
        return {
          cols: ['Metric', 'Amount (INR)'],
          rows: [
            ['Net Sales', fs.pnl.netSales],
            ['Cost of Goods Sold', -fs.pnl.netCogs],
            ['Gross Profit', fs.pnl.grossProfit],
            ['Other Income', fs.pnl.otherIncome],
            ['Operating Expenses', -fs.pnl.operatingExpenses],
            ['Net Profit', fs.pnl.netProfit],
          ],
        };
      case 'cash_flow':
        return {
          cols: ['Component', 'Amount (INR)'],
          rows: [
            ['Cash in Hand', fs.balanceSheet.assets.cash],
            ['Bank Balance', fs.balanceSheet.assets.bank],
            ['Incoming Payments', pay.filter((p) => p.direction === 'incoming').reduce((s, p) => s + p.amount, 0)],
            ['Outgoing Payments', pay.filter((p) => p.direction === 'outgoing').reduce((s, p) => s + p.amount, 0)],
          ],
        };
      case 'balance_sheet':
        return {
          cols: ['Line Item', 'Amount (INR)'],
          rows: [
            ['Total Assets', fs.balanceSheet.assets.totalAssets],
            ['Total Liabilities', fs.balanceSheet.liabilities.totalLiabilities],
            ['Owner Equity', fs.balanceSheet.equity.ownerEquity],
            ['Current Earnings', fs.balanceSheet.equity.currentEarnings],
          ],
        };
      case 'customer_outstanding':
        return {
          cols: ['Invoice', 'Date', 'Customer', 'Total', 'Paid', 'Balance Due'],
          rows: invs.filter((d) => d.balance_due > 0).map((d) => [d.doc_number, d.issue_date, d.party_name, d.grand_total, d.amount_paid, d.balance_due]),
        };
      case 'supplier_outstanding':
        return {
          cols: ['Purchase #', 'Date', 'Supplier', 'Total', 'Paid', 'Balance Due'],
          rows: pur.filter((p) => p.balance_due > 0).map((p) => [p.purchase_number, p.purchase_date, p.supplier_name, p.grand_total, p.amount_paid, p.balance_due]),
        };
      case 'expense':
        return {
          cols: ['Ref', 'Date', 'Category', 'Description', 'Base', 'GST', 'Total'],
          rows: exp.map((e) => [e.expense_number, e.expense_date, e.category, e.description, e.amount, e.gst_amount, e.total_amount]),
        };
      case 'gst_summary': {
        const outGst = invs.reduce((s, d) => s + d.cgst_total + d.sgst_total + d.igst_total, 0);
        const inGst = pur.reduce((s, p) => s + p.cgst_total + p.sgst_total + p.igst_total, 0) + exp.reduce((s, e) => s + e.gst_amount, 0);
        return {
          cols: ['Summary Head', 'Amount (INR)'],
          rows: [['Output GST Collected', outGst], ['Input GST Paid', inGst], ['Estimated Net Liability', outGst - inGst]],
        };
      }
      case 'hsn_sales': {
        const hsn = new Map<string, { qty: number; taxable: number; tax: number }>();
        for (const d of invs) for (const i of d.items) {
          const k = i.hsn_sac || 'UNSPECIFIED';
          const c = hsn.get(k) || { qty: 0, taxable: 0, tax: 0 };
          c.qty += i.quantity; c.taxable += i.taxable_value; c.tax += i.tax_amount;
          hsn.set(k, c);
        }
        return {
          cols: ['HSN/SAC', 'Qty', 'Taxable Value', 'Total GST'],
          rows: Array.from(hsn.entries()).map(([code, v]) => [code, v.qty, v.taxable, v.tax]),
        };
      }
      case 'product_profitability': {
        const map = new Map<string, { qty: number; rev: number; cost: number }>();
        for (const d of invs) for (const i of d.items) {
          const c = map.get(i.name) || { qty: 0, rev: 0, cost: 0 };
          c.qty += i.quantity; c.rev += i.taxable_value; c.cost += (i.unit_cost || 0) * i.quantity;
          map.set(i.name, c);
        }
        return {
          cols: ['Product', 'Qty', 'Net Revenue', 'Est. Cost', 'Gross Margin'],
          rows: Array.from(map.entries()).map(([name, v]) => [name, v.qty, v.rev, v.cost, v.rev - v.cost]),
        };
      }
      case 'payment_collection':
        return {
          cols: ['Receipt', 'Date', 'Party', 'Direction', 'Method', 'Amount'],
          rows: pay.map((p) => [p.receipt_number, p.payment_date, p.party_name, p.direction, p.payment_method, p.amount]),
        };
      case 'ecommerce_orders':
        return {
          cols: ['Order #', 'Date', 'Customer', 'Method', 'Status', 'Total'],
          rows: orders.filter((o) => isDateInRange(o.created_at, range.start, range.end)).map((o) => [o.order_number, o.created_at.slice(0, 10), o.customer_name, o.payment_method, o.status, o.total]),
        };
    }
  }, [reportId, documents, purchases, expenses, payments, journalEntries, products, productMeta, orders, range]);

  const handleExport = async () => {
    await downloadExcelSheet(
      `Remedy-Nation-${reportId}-${range.start}`,
      reportId,
      dataset.cols.map((c, i) => ({ header: c, key: `c${i}`, width: 20 })),
      dataset.rows.map((r) => Object.fromEntries(r.map((val, i) => [`c${i}`, val])))
    );
    setNotice(`Exported ${reportId.replace('_', ' ')} report to Excel (.xlsx).`);
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
      <ErpPageHeader
        title="Reports & Analytics"
        description={`All 15 real-time business, GST, inventory, and financial reports (${range.label}).`}
        actions={
          <>
            <ErpDateFilter preset={preset} onPresetChange={setPreset} customStart={customStart} customEnd={customEnd} onCustomChange={(s, e) => { setCustomStart(s); setCustomEnd(e); }} />
            <button type="button" onClick={handleExport} className={erpBtnPrimary}>Export Excel</button>
            <button type="button" onClick={() => window.print()} className={erpBtnSecondary}>Print / PDF</button>
          </>
        }
      />
      <ErpNotice message={notice} tone="success" onClose={() => setNotice(null)} />

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-4">
        <nav className="no-print space-y-1 rounded-xl border border-[#e5e5e0] bg-white p-2.5 dark:border-[#2a2f2c] dark:bg-[#181b19]">
          {REPORT_LIST.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setReportId(r.id)}
              className={`block w-full rounded-lg px-3 py-2 text-left text-[13px] transition-colors cursor-pointer ${
                reportId === r.id
                  ? 'bg-[#edf3ef] font-semibold text-[#1c4532] dark:bg-[#1d2b24] dark:text-[#7bc49f]'
                  : 'text-[#5c615a] hover:bg-[#f6f6f4] dark:text-[#9aa097] dark:hover:bg-[#212522]'
              }`}
            >
              {r.label}
            </button>
          ))}
        </nav>

        <section className="print-area overflow-hidden rounded-xl border border-[#e5e5e0] bg-white p-5 dark:border-[#2a2f2c] dark:bg-[#181b19] lg:col-span-3">
          <h2 className="text-[16px] font-semibold mb-4">
            {REPORT_LIST.find((r) => r.id === reportId)?.label} · {range.label}
          </h2>
          {dataset.rows.length === 0 ? (
            <p className="py-10 text-center text-[13px] text-[#5c615a]">No data available for the selected date range.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[#e5e5e0] text-[#5c615a] dark:border-[#2a2f2c]">
                    {dataset.cols.map((c) => <th key={c} className="px-3 py-2">{c}</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e5e5e0] dark:divide-[#2a2f2c]">
                  {dataset.rows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className={`px-3 py-2 ${typeof cell === 'number' ? 'font-mono-num' : ''}`}>
                          {typeof cell === 'number' && !dataset.cols[cIdx].toLowerCase().includes('qty') && !dataset.cols[cIdx].toLowerCase().includes('stock')
                            ? formatINR(cell)
                            : String(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
