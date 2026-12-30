'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { computeFinancialStatements } from '@/lib/erp/accounting';
import { formatINR } from '@/lib/erp/export-excel';
import { isDateInRange, resolveDateRange, type DateRangePreset } from '@/lib/erp/numbering';
import { useErpStore } from '@/lib/store/erp-store';
import { useCombinedEcommerceOrders } from '@/lib/erp/use-live-orders';
import { useCatalog } from '@/lib/store/use-catalog';
import {
  ErpDateFilter,
  ErpKpiGrid,
  ErpNotice,
  ErpPageHeader,
  SimpleBarChart,
  erpBtnPrimary,
  erpBtnSecondary,
  useMounted,
} from '@/components/erp/ErpUI';

export default function BusinessDashboardPage() {
  const mounted = useMounted();
  const { products } = useCatalog();
  const { orders, liveCount } = useCombinedEcommerceOrders();

  const settings = useErpStore((s) => s.settings);
  const documents = useErpStore((s) => s.documents);
  const purchases = useErpStore((s) => s.purchases);
  const expenses = useErpStore((s) => s.expenses);
  const customers = useErpStore((s) => s.customers);
  const suppliers = useErpStore((s) => s.suppliers);
  const payments = useErpStore((s) => s.payments);
  const productMeta = useErpStore((s) => s.productMeta);
  const journalEntries = useErpStore((s) => s.journalEntries);
  const syncEcommerceOrder = useErpStore((s) => s.syncEcommerceOrder);

  const [preset, setPreset] = useState<DateRangePreset>('current_fy');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [notice, setNotice] = useState<{ msg: string; tone: 'success' | 'error' | 'info' } | null>(null);

  const range = useMemo(
    () => resolveDateRange(preset, customStart, customEnd),
    [preset, customStart, customEnd]
  );

  const metrics = useMemo(() => {
    const activeSalesDocs = documents.filter(
      (d) =>
        (d.doc_type === 'tax_invoice' || d.doc_type === 'bill_of_supply') &&
        d.status !== 'cancelled' &&
        isDateInRange(d.issue_date, range.start, range.end)
    );
    const creditNotes = documents.filter(
      (d) =>
        d.doc_type === 'credit_note' &&
        d.status !== 'cancelled' &&
        isDateInRange(d.issue_date, range.start, range.end)
    );
    const activePurchases = purchases.filter(
      (p) =>
        p.status !== 'cancelled' &&
        p.status !== 'returned' &&
        isDateInRange(p.purchase_date, range.start, range.end)
    );
    const filteredExpenses = expenses.filter((e) =>
      isDateInRange(e.expense_date, range.start, range.end)
    );
    const filteredJournals = journalEntries.filter((j) =>
      isDateInRange(j.entry_date, range.start, range.end)
    );

    const fs = computeFinancialStatements(filteredJournals);

    const totalSales =
      activeSalesDocs.reduce((s, d) => s + d.grand_total, 0) -
      creditNotes.reduce((s, d) => s + d.grand_total, 0);
    const totalPurchases = activePurchases.reduce((s, p) => s + p.grand_total, 0);
    const totalExpenses = filteredExpenses.reduce((s, e) => s + e.total_amount, 0);

    const gstCollected =
      activeSalesDocs.reduce((s, d) => s + d.cgst_total + d.sgst_total + d.igst_total, 0) -
      creditNotes.reduce((s, d) => s + d.cgst_total + d.sgst_total + d.igst_total, 0);
    const gstPaid =
      activePurchases.reduce((s, p) => s + p.cgst_total + p.sgst_total + p.igst_total, 0) +
      filteredExpenses.reduce((s, e) => s + e.gst_amount, 0);

    const outstandingCustomer = documents
      .filter(
        (d) =>
          (d.doc_type === 'tax_invoice' || d.doc_type === 'bill_of_supply') &&
          d.status !== 'cancelled'
      )
      .reduce((s, d) => s + d.balance_due, 0);

    const outstandingSupplier = purchases
      .filter((p) => p.status !== 'cancelled' && p.status !== 'returned')
      .reduce((s, p) => s + p.balance_due, 0);

    // Inventory valuation using real catalog + ERP meta
    let inventoryValue = 0;
    const lowStockProducts: Array<{ id: string; name: string; stock: number; min: number }> = [];
    for (const p of products) {
      const meta = productMeta[p.id];
      const stock = meta?.stock_override !== undefined ? meta.stock_override : p.stock_quantity;
      const cost = meta?.purchase_price && meta.purchase_price > 0 ? meta.purchase_price : p.price * 0.6;
      inventoryValue += stock * cost;
      const min = meta?.min_stock ?? settings.low_stock_threshold;
      if (stock <= min) {
        lowStockProducts.push({ id: p.id, name: p.name, stock, min });
      }
    }

    // Daily sales buckets (last 10 active dates)
    const dailyMap = new Map<string, number>();
    const monthlyMap = new Map<string, { sales: number; purchases: number; gst: number; expense: number }>();
    const productSales = new Map<string, { name: string; qty: number; revenue: number }>();

    for (const doc of activeSalesDocs) {
      const day = doc.issue_date.slice(5); // MM-DD
      dailyMap.set(day, (dailyMap.get(day) || 0) + doc.grand_total);
      const mon = doc.issue_date.slice(0, 7); // YYYY-MM
      const m = monthlyMap.get(mon) || { sales: 0, purchases: 0, gst: 0, expense: 0 };
      m.sales += doc.grand_total;
      m.gst += doc.cgst_total + doc.sgst_total + doc.igst_total;
      monthlyMap.set(mon, m);

      for (const item of doc.items) {
        const key = item.product_id || item.name;
        const cur = productSales.get(key) || { name: item.name, qty: 0, revenue: 0 };
        cur.qty += item.quantity;
        cur.revenue += item.line_total;
        productSales.set(key, cur);
      }
    }
    for (const p of activePurchases) {
      const mon = p.purchase_date.slice(0, 7);
      const m = monthlyMap.get(mon) || { sales: 0, purchases: 0, gst: 0, expense: 0 };
      m.purchases += p.grand_total;
      monthlyMap.set(mon, m);
    }
    for (const e of filteredExpenses) {
      const mon = e.expense_date.slice(0, 7);
      const m = monthlyMap.get(mon) || { sales: 0, purchases: 0, gst: 0, expense: 0 };
      m.expense += e.total_amount;
      monthlyMap.set(mon, m);
    }

    const dailySeries = Array.from(dailyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-10)
      .map(([label, value]) => ({ label, value }));

    const monthlyEntries = Array.from(monthlyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-8);

    const bestSellers = Array.from(productSales.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    return {
      totalSales,
      totalPurchases,
      totalRevenue: fs.pnl.netSales + fs.pnl.otherIncome,
      totalExpenses,
      grossProfit: fs.pnl.grossProfit,
      netProfit: fs.pnl.netProfit,
      gstCollected,
      gstPaid,
      gstLiability: gstCollected - gstPaid,
      outstandingCustomer,
      outstandingSupplier,
      inventoryValue,
      lowStockProducts,
      dailySeries,
      monthlyRevenue: monthlyEntries.map(([label, v]) => ({ label, value: v.sales })),
      purchaseVsSales: monthlyEntries.map(([label, v]) => ({ label, value: v.sales, secondary: v.purchases })),
      pnlSeries: monthlyEntries.map(([label, v]) => ({ label, value: v.sales, secondary: v.expense })),
      gstSeries: monthlyEntries.map(([label, v]) => ({ label, value: v.gst })),
      bestSellers,
      invoiceCount: activeSalesDocs.length,
    };
  }, [documents, purchases, expenses, journalEntries, products, productMeta, settings.low_stock_threshold, range]);

  const unsyncedOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.status !== 'cancelled' &&
          !documents.some((d) => d.ecommerce_order_id === o.id && d.status !== 'cancelled')
      ),
    [orders, documents]
  );

  const handleSyncAllOrders = () => {
    let created = 0;
    let errors = 0;
    for (const order of unsyncedOrders) {
      const res = syncEcommerceOrder(order, products);
      if (res.ok && !res.alreadySynced) created += 1;
      else if (!res.ok) errors += 1;
    }
    setNotice({
      msg: `Synced ${created} ecommerce order(s) into GST invoices${errors ? ` (${errors} skipped — check stock)` : ''}.`,
      tone: errors > 0 ? 'error' : 'success',
    });
  };

  const pendingOrders = orders.filter((o) => o.status === 'pending' || o.status === 'processing').length;
  const completedOrders = orders.filter((o) => o.status === 'delivered').length;
  const cancelledOrders = orders.filter((o) => o.status === 'cancelled').length;

  return (
    <main className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
      <ErpPageHeader
        title="Business Dashboard"
        description={`Real-time GST, sales, purchases, inventory, and accounting overview for ${settings.business_name} (${range.label}).`}
        actions={
          <>
            <ErpDateFilter
              preset={preset}
              onPresetChange={setPreset}
              customStart={customStart}
              customEnd={customEnd}
              onCustomChange={(s, e) => {
                setCustomStart(s);
                setCustomEnd(e);
              }}
            />
            <Link href="/admin/business/invoices?new=1" className={erpBtnPrimary}>
              + GST Invoice
            </Link>
          </>
        }
      />

      <ErpNotice message={notice?.msg ?? null} tone={notice?.tone} onClose={() => setNotice(null)} />

      {/* Ecommerce Order Sync Banner */}
      {mounted && unsyncedOrders.length > 0 && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1c4532]/25 bg-[#edf3ef] px-5 py-3.5 dark:border-[#3d7a5c]/40 dark:bg-[#1d2b24]">
          <p className="text-[13px] font-medium text-[#171916] dark:text-[#f1f2ee]">
            <strong className="font-mono-num">{unsyncedOrders.length}</strong>{' '}
            {liveCount > 0 ? 'live website' : 'ecommerce'} order(s) ready to sync into GST Tax Invoices (duplicate-safe).
          </p>
          <button type="button" onClick={handleSyncAllOrders} className={erpBtnPrimary}>
            Sync orders to GST Invoices
          </button>
        </div>
      )}

      {/* Financial KPIs */}
      <ErpKpiGrid
        cols={4}
        items={[
          { label: 'Total sales', value: mounted ? formatINR(metrics.totalSales, 0) : '—', meta: `${metrics.invoiceCount} GST invoices` },
          { label: 'Total purchases', value: mounted ? formatINR(metrics.totalPurchases, 0) : '—', meta: `${purchases.length} purchase bills` },
          { label: 'Total revenue (net)', value: mounted ? formatINR(metrics.totalRevenue, 0) : '—', meta: 'After sales returns' },
          { label: 'Total expenses', value: mounted ? formatINR(metrics.totalExpenses, 0) : '—', meta: `${expenses.length} recorded` },
          { label: 'Gross profit', value: mounted ? formatINR(metrics.grossProfit, 0) : '—', tone: metrics.grossProfit >= 0 ? 'positive' : 'danger' },
          { label: 'Net profit', value: mounted ? formatINR(metrics.netProfit, 0) : '—', tone: metrics.netProfit >= 0 ? 'positive' : 'danger' },
          { label: 'Output GST collected', value: mounted ? formatINR(metrics.gstCollected) : '—', meta: 'CGST + SGST + IGST' },
          { label: 'Input GST paid', value: mounted ? formatINR(metrics.gstPaid) : '—', meta: 'Purchases & expenses' },
        ]}
      />

      {/* Balances & Operations KPIs */}
      <ErpKpiGrid
        cols={4}
        items={[
          { label: 'Est. GST liability', value: mounted ? formatINR(metrics.gstLiability) : '—', meta: 'Output minus Input (est.)', tone: metrics.gstLiability > 0 ? 'warn' : 'positive' },
          { label: 'Customer receivables', value: mounted ? formatINR(metrics.outstandingCustomer, 0) : '—', meta: `${customers.length} customers` },
          { label: 'Supplier payables', value: mounted ? formatINR(metrics.outstandingSupplier, 0) : '—', meta: `${suppliers.length} suppliers` },
          { label: 'Inventory valuation', value: mounted ? formatINR(metrics.inventoryValue, 0) : '—', meta: `${products.length} products · ${metrics.lowStockProducts.length} low stock`, tone: metrics.lowStockProducts.length > 0 ? 'warn' : 'neutral' },
          { label: 'Total invoices', value: mounted ? String(metrics.invoiceCount) : '—' },
          { label: 'Pending orders', value: mounted ? String(pendingOrders) : '—' },
          { label: 'Completed orders', value: mounted ? String(completedOrders) : '—', tone: 'positive' },
          { label: 'Cancelled orders', value: mounted ? String(cancelledOrders) : '—', tone: cancelledOrders > 0 ? 'danger' : 'neutral' },
        ]}
      />

      {/* Graphs Grid */}
      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
        <SimpleBarChart title="Daily sales" data={metrics.dailySeries} primaryLabel="Sales (₹)" />
        <SimpleBarChart title="Monthly revenue" data={metrics.monthlyRevenue} primaryLabel="Revenue (₹)" color="#15803d" />
        <SimpleBarChart
          title="Purchases vs Sales"
          data={metrics.purchaseVsSales}
          primaryLabel="Sales"
          secondaryLabel="Purchases"
          color="#1c4532"
          secondaryColor="#b45309"
        />
        <SimpleBarChart
          title="Profit & Loss (Sales vs Expenses)"
          data={metrics.pnlSeries}
          primaryLabel="Sales"
          secondaryLabel="Expenses"
          color="#15803d"
          secondaryColor="#b91c1c"
        />
        <SimpleBarChart title="GST collection by month" data={metrics.gstSeries} primaryLabel="Output GST (₹)" color="#0f766e" />

        {/* Best-selling products */}
        <section className="rounded-xl border border-[#e5e5e0] bg-white p-5 dark:border-[#2a2f2c] dark:bg-[#181b19]">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[15px] font-semibold text-[#171916] dark:text-[#f1f2ee]">Best-selling products</h3>
            <Link href="/admin/business/sales" className="text-[12px] font-semibold text-[#1c4532] hover:underline dark:text-[#7bc49f]">
              Sales report
            </Link>
          </div>
          {metrics.bestSellers.length === 0 ? (
            <p className="py-10 text-center text-[13px] text-[#5c615a] dark:text-[#9aa097]">
              Issue invoices or sync ecommerce orders to see top products.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-[#e5e5e0] dark:divide-[#2a2f2c]">
              {metrics.bestSellers.map((item) => (
                <div key={item.name} className="flex items-center justify-between gap-3 py-2.5 text-[13px]">
                  <span className="truncate font-medium text-[#171916] dark:text-[#f1f2ee]">{item.name}</span>
                  <span className="font-mono-num text-[#5c615a] dark:text-[#9aa097] shrink-0">
                    {item.qty} sold · <strong className="text-[#171916] dark:text-[#f1f2ee]">{formatINR(item.revenue, 0)}</strong>
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Operational Snapshots */}
      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-3">
        <SnapshotCard
          title="Recent invoices"
          href="/admin/business/invoices"
          rows={documents
            .filter((d) => d.doc_type === 'tax_invoice' || d.doc_type === 'bill_of_supply')
            .slice(0, 5)
            .map((d) => ({ id: d.id, primary: d.doc_number, secondary: d.party_name, value: formatINR(d.grand_total, 0) }))}
          empty="No invoices issued yet."
        />
        <SnapshotCard
          title="Recent transactions"
          href="/admin/business/payments"
          rows={payments.slice(0, 5).map((p) => ({
            id: p.id,
            primary: `${p.receipt_number} (${p.direction === 'incoming' ? 'In' : 'Out'})`,
            secondary: p.party_name,
            value: formatINR(p.amount, 0),
          }))}
          empty="No payments recorded yet."
        />
        <SnapshotCard
          title="Low-stock alerts"
          href="/admin/business/inventory"
          rows={metrics.lowStockProducts.slice(0, 5).map((p) => ({
            id: p.id,
            primary: p.name,
            secondary: `Min ${p.min}`,
            value: `${p.stock} left`,
          }))}
          empty="All catalog products are above minimum stock."
        />
      </div>

      {/* Quick Actions */}
      <div className="mt-6 flex flex-wrap gap-2.5">
        <Link href="/admin/business/purchases" className={erpBtnSecondary}>Record purchase</Link>
        <Link href="/admin/business/expenses" className={erpBtnSecondary}>Record expense</Link>
        <Link href="/admin/business/payments" className={erpBtnSecondary}>Record payment</Link>
        <Link href="/admin/business/gst" className={erpBtnSecondary}>GST reports</Link>
        <Link href="/admin/business/reports" className={erpBtnSecondary}>All 15 reports</Link>
      </div>
    </main>
  );
}

function SnapshotCard({
  title,
  href,
  rows,
  empty,
}: {
  title: string;
  href: string;
  rows: Array<{ id: string; primary: string; secondary: string; value: string }>;
  empty: string;
}) {
  return (
    <section className="rounded-xl border border-[#e5e5e0] bg-white p-5 dark:border-[#2a2f2c] dark:bg-[#181b19]">
      <div className="flex items-center justify-between gap-2 mb-3">
        <h3 className="text-[15px] font-semibold text-[#171916] dark:text-[#f1f2ee]">{title}</h3>
        <Link href={href} className="text-[12px] font-semibold text-[#1c4532] hover:underline dark:text-[#7bc49f]">
          View all
        </Link>
      </div>
      {rows.length === 0 ? (
        <p className="py-6 text-[13px] text-[#5c615a] dark:text-[#9aa097]">{empty}</p>
      ) : (
        <div className="divide-y divide-[#e5e5e0] dark:divide-[#2a2f2c]">
          {rows.map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-3 py-2.5 text-[13px]">
              <div className="min-w-0">
                <p className="truncate font-medium text-[#171916] dark:text-[#f1f2ee]">{r.primary}</p>
                <p className="truncate text-[12px] text-[#5c615a] dark:text-[#9aa097]">{r.secondary}</p>
              </div>
              <span className="font-mono-num text-[13px] font-semibold text-[#171916] dark:text-[#f1f2ee] shrink-0">
                {r.value}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
