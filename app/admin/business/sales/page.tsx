'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { formatINR } from '@/lib/erp/export-excel';
import { useErpStore } from '@/lib/store/erp-store';
import { useCombinedEcommerceOrders } from '@/lib/erp/use-live-orders';
import { useCatalog } from '@/lib/store/use-catalog';
import type { ErpDocument } from '@/lib/erp/types';
import PrintableDocumentModal from '@/components/erp/PrintableDocumentModal';
import {
  ErpEmptyState,
  ErpKpiGrid,
  ErpNotice,
  ErpPageHeader,
  ErpTabs,
  erpBtnPrimary,
  erpBtnSecondary,
  useMounted,
} from '@/components/erp/ErpUI';

export default function SalesManagementPage() {
  const mounted = useMounted();
  const { products } = useCatalog();
  const { orders, loading: ordersLoading, error: ordersError, refresh: refreshOrders } = useCombinedEcommerceOrders();
  const settings = useErpStore((s) => s.settings);
  const documents = useErpStore((s) => s.documents);
  const syncEcommerceOrder = useErpStore((s) => s.syncEcommerceOrder);

  const [tab, setTab] = useState<'history' | 'ecommerce' | 'product' | 'customer' | 'gst' | 'b2b_b2c'>('history');
  const [notice, setNotice] = useState<{ msg: string; tone: 'success' | 'error' } | null>(null);
  const [previewDoc, setPreviewDoc] = useState<ErpDocument | null>(null);

  const salesDocs = useMemo(
    () =>
      documents.filter(
        (d) =>
          (d.doc_type === 'tax_invoice' || d.doc_type === 'bill_of_supply' || d.doc_type === 'credit_note') &&
          d.status !== 'cancelled'
      ),
    [documents]
  );

  const analytics = useMemo(() => {
    const invoices = salesDocs.filter((d) => d.doc_type !== 'credit_note');
    const returns = salesDocs.filter((d) => d.doc_type === 'credit_note');
    const grossSales = invoices.reduce((s, d) => s + d.grand_total, 0);
    const totalReturns = returns.reduce((s, d) => s + d.grand_total, 0);
    const b2bSales = invoices.filter((d) => Boolean(d.party_gstin)).reduce((s, d) => s + d.grand_total, 0);
    const b2cSales = grossSales - b2bSales;
    const outstanding = invoices.reduce((s, d) => s + d.balance_due, 0);

    const byProduct = new Map<string, { name: string; qty: number; taxable: number; total: number }>();
    const byCustomer = new Map<string, { name: string; count: number; total: number; due: number }>();
    const byGstRate = new Map<number, { taxable: number; cgst: number; sgst: number; igst: number }>();

    for (const inv of invoices) {
      const cKey = inv.customer_id || inv.party_name;
      const c = byCustomer.get(cKey) || { name: inv.party_business_name || inv.party_name, count: 0, total: 0, due: 0 };
      c.count += 1;
      c.total += inv.grand_total;
      c.due += inv.balance_due;
      byCustomer.set(cKey, c);

      for (const item of inv.items) {
        const pKey = item.product_id || item.name;
        const p = byProduct.get(pKey) || { name: item.name, qty: 0, taxable: 0, total: 0 };
        p.qty += item.quantity;
        p.taxable += item.taxable_value;
        p.total += item.line_total;
        byProduct.set(pKey, p);

        const g = byGstRate.get(item.gst_rate) || { taxable: 0, cgst: 0, sgst: 0, igst: 0 };
        g.taxable += item.taxable_value;
        g.cgst += item.cgst;
        g.sgst += item.sgst;
        g.igst += item.igst;
        byGstRate.set(item.gst_rate, g);
      }
    }

    return {
      grossSales,
      totalReturns,
      netSales: grossSales - totalReturns,
      b2bSales,
      b2cSales,
      outstanding,
      byProduct: Array.from(byProduct.values()).sort((a, b) => b.total - a.total),
      byCustomer: Array.from(byCustomer.values()).sort((a, b) => b.total - a.total),
      byGstRate: Array.from(byGstRate.entries()).sort(([a], [b]) => a - b),
      b2bInvoices: invoices.filter((d) => Boolean(d.party_gstin)),
      b2cInvoices: invoices.filter((d) => !d.party_gstin),
    };
  }, [salesDocs]);

  const handleSyncOne = (orderId: string) => {
    const order = orders.find((o) => o.id === orderId);
    if (!order) return;
    const res = syncEcommerceOrder(order, products);
    if (res.ok) {
      setNotice({
        msg: res.alreadySynced
          ? `Order ${order.order_number} is already invoiced as ${res.doc?.doc_number}. Duplicate skipped.`
          : `Generated GST Tax Invoice ${res.doc?.doc_number} for order ${order.order_number}.`,
        tone: 'success',
      });
      if (res.doc) setPreviewDoc(res.doc);
    } else {
      setNotice({ msg: res.error || 'Sync failed.', tone: 'error' });
    }
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
      <ErpPageHeader
        title="Sales Management"
        description="Unified ecommerce, offline, cash, and credit sales register with returns, GST slabs, and B2B/B2C reporting."
        actions={
          <Link href="/admin/business/invoices?new=1" className={erpBtnPrimary}>
            + Record Sale / Invoice
          </Link>
        }
      />

      <ErpNotice message={notice?.msg ?? null} tone={notice?.tone} onClose={() => setNotice(null)} />

      <ErpKpiGrid
        cols={4}
        items={[
          { label: 'Net sales', value: mounted ? formatINR(analytics.netSales, 0) : '—', meta: `Gross ${formatINR(analytics.grossSales, 0)}` },
          { label: 'Sales returns', value: mounted ? formatINR(analytics.totalReturns, 0) : '—', tone: analytics.totalReturns > 0 ? 'warn' : 'neutral' },
          { label: 'B2B vs B2C', value: mounted ? formatINR(analytics.b2bSales, 0) : '—', meta: `B2C: ${formatINR(analytics.b2cSales, 0)}` },
          { label: 'Receivables', value: mounted ? formatINR(analytics.outstanding, 0) : '—', tone: analytics.outstanding > 0 ? 'warn' : 'positive' },
        ]}
      />

      <div className="mt-5 overflow-x-auto">
        <ErpTabs
          active={tab}
          onChange={setTab}
          tabs={[
            { id: 'history', label: 'Sales history', count: salesDocs.length },
            { id: 'ecommerce', label: 'Ecommerce orders', count: orders.length },
            { id: 'product', label: 'Product-wise' },
            { id: 'customer', label: 'Customer-wise' },
            { id: 'gst', label: 'GST-wise' },
            { id: 'b2b_b2c', label: 'B2B / B2C' },
          ]}
        />
      </div>

      <section className="mt-4 overflow-hidden rounded-xl border border-[#e5e5e0] bg-white dark:border-[#2a2f2c] dark:bg-[#181b19]">
        {tab === 'history' &&
          (salesDocs.length === 0 ? (
            <ErpEmptyState
              title="No sales recorded yet"
              description="Create a GST invoice or sync an ecommerce order to populate the sales register."
              action={<Link href="/admin/business/invoices?new=1" className={erpBtnPrimary}>Create invoice</Link>}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[#e5e5e0] text-[12px] font-medium text-[#5c615a] dark:border-[#2a2f2c] dark:text-[#9aa097]">
                    <th className="px-4 py-3">Document</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Channel</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3 text-right">Paid</th>
                    <th className="px-4 py-3 text-right">Due</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e5e5e0] dark:divide-[#2a2f2c]">
                  {salesDocs.map((d) => (
                    <tr key={d.id} className="hover:bg-[#f6f6f4] dark:hover:bg-[#212522]">
                      <td className="px-4 py-3 font-mono-num font-semibold text-[#1c4532] dark:text-[#7bc49f]">
                        {d.doc_number}
                        {d.doc_type === 'credit_note' && <span className="ml-1.5 text-[11px] text-[#b91c1c]">Return</span>}
                      </td>
                      <td className="px-4 py-3 font-mono-num text-[#5c615a] dark:text-[#9aa097]">{d.issue_date}</td>
                      <td className="px-4 py-3 capitalize text-[#5c615a] dark:text-[#9aa097]">{d.source_channel}</td>
                      <td className="px-4 py-3 font-medium">{d.party_business_name || d.party_name}</td>
                      <td className="px-4 py-3 text-right font-mono-num">{formatINR(d.grand_total)}</td>
                      <td className="px-4 py-3 text-right font-mono-num text-[#15803d] dark:text-[#4ade80]">{formatINR(d.amount_paid)}</td>
                      <td className="px-4 py-3 text-right font-mono-num">{formatINR(d.balance_due)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

        {tab === 'ecommerce' && (
          <div>
            {ordersError && (
              <div className="flex items-center justify-between gap-3 border-b border-[#e5e5e0] bg-[#fef2f2] px-4 py-2.5 text-[12px] text-[#b91c1c] dark:border-[#2a2f2c]">
                <span>{ordersError}</span>
                <button type="button" onClick={refreshOrders} className="cursor-pointer font-semibold underline">
                  Retry
                </button>
              </div>
            )}
            {ordersLoading && orders.length === 0 ? (
              <p className="p-8 text-center text-[13px] text-[#5c615a]">Loading live website orders…</p>
            ) : orders.length === 0 ? (
              <ErpEmptyState
                title="No storefront orders yet"
                description="Confirmed prepaid, UPI QR, bank transfer, and COD orders placed on Remedy Nation appear here for one-click duplicate-safe GST invoicing."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-[#e5e5e0] text-[12px] font-medium text-[#5c615a] dark:border-[#2a2f2c] dark:text-[#9aa097]">
                      <th className="px-4 py-3">Order</th>
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-4 py-3">Method</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Total</th>
                      <th className="px-4 py-3 text-right">GST Invoice</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5e5e0] dark:divide-[#2a2f2c]">
                    {orders.map((o) => {
                      const linked = documents.find(
                        (d) =>
                          d.ecommerce_order_id === o.id &&
                          (d.doc_type === 'tax_invoice' || d.doc_type === 'bill_of_supply') &&
                          d.status !== 'cancelled'
                      );
                      return (
                        <tr key={o.id} className="hover:bg-[#f6f6f4] dark:hover:bg-[#212522]">
                          <td className="px-4 py-3 font-mono-num font-semibold">
                            {o.skip_stock_guard ? (
                              <Link href={`/admin/orders/${o.id}`} className="text-[#1c4532] hover:underline dark:text-[#7bc49f]">
                                {o.order_number}
                              </Link>
                            ) : (
                              o.order_number
                            )}
                          </td>
                          <td className="px-4 py-3">{o.customer_name}</td>
                          <td className="px-4 py-3 text-[12px]">{o.payment_option_label || o.payment_method.toUpperCase()}</td>
                          <td className="px-4 py-3 capitalize">
                            {o.status}
                            <span className="ml-1.5 text-[11px] text-[#5c615a] dark:text-[#9aa097]">({o.payment_status})</span>
                          </td>
                          <td className="px-4 py-3 text-right font-mono-num font-semibold">{formatINR(o.total)}</td>
                          <td className="px-4 py-3 text-right">
                            {linked ? (
                              <div className="inline-flex items-center gap-2">
                                <span className="font-mono-num text-[12px] font-semibold text-[#15803d] dark:text-[#4ade80]">
                                  {linked.doc_number}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setPreviewDoc(linked)}
                                  className={erpBtnSecondary}
                                >
                                  PDF
                                </button>
                              </div>
                            ) : o.status === 'cancelled' ? (
                              <span className="text-[12px] text-[#5c615a]">Cancelled</span>
                            ) : (
                              <button type="button" onClick={() => handleSyncOne(o.id)} className={erpBtnSecondary}>
                                Generate GST Invoice
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === 'product' && (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#e5e5e0] text-[12px] font-medium text-[#5c615a] dark:border-[#2a2f2c] dark:text-[#9aa097]">
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3 text-right">Qty sold</th>
                  <th className="px-4 py-3 text-right">Taxable</th>
                  <th className="px-4 py-3 text-right">Total sales</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e5e0] dark:divide-[#2a2f2c]">
                {analytics.byProduct.map((p) => (
                  <tr key={p.name}>
                    <td className="px-4 py-3 font-medium">{p.name}</td>
                    <td className="px-4 py-3 text-right font-mono-num">{p.qty}</td>
                    <td className="px-4 py-3 text-right font-mono-num">{formatINR(p.taxable)}</td>
                    <td className="px-4 py-3 text-right font-mono-num font-semibold">{formatINR(p.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {analytics.byProduct.length === 0 && <p className="p-8 text-center text-[13px] text-[#5c615a]">No product sales data yet.</p>}
          </div>
        )}

        {tab === 'customer' && (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#e5e5e0] text-[12px] font-medium text-[#5c615a] dark:border-[#2a2f2c] dark:text-[#9aa097]">
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3 text-right">Invoices</th>
                  <th className="px-4 py-3 text-right">Total sales</th>
                  <th className="px-4 py-3 text-right">Outstanding</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e5e0] dark:divide-[#2a2f2c]">
                {analytics.byCustomer.map((c) => (
                  <tr key={c.name}>
                    <td className="px-4 py-3 font-medium">{c.name}</td>
                    <td className="px-4 py-3 text-right font-mono-num">{c.count}</td>
                    <td className="px-4 py-3 text-right font-mono-num font-semibold">{formatINR(c.total)}</td>
                    <td className="px-4 py-3 text-right font-mono-num">{formatINR(c.due)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {analytics.byCustomer.length === 0 && <p className="p-8 text-center text-[13px] text-[#5c615a]">No customer sales data yet.</p>}
          </div>
        )}

        {tab === 'gst' && (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#e5e5e0] text-[12px] font-medium text-[#5c615a] dark:border-[#2a2f2c] dark:text-[#9aa097]">
                  <th className="px-4 py-3">GST Rate</th>
                  <th className="px-4 py-3 text-right">Taxable Value</th>
                  <th className="px-4 py-3 text-right">CGST</th>
                  <th className="px-4 py-3 text-right">SGST</th>
                  <th className="px-4 py-3 text-right">IGST</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e5e0] dark:divide-[#2a2f2c]">
                {analytics.byGstRate.map(([rate, v]) => (
                  <tr key={rate}>
                    <td className="px-4 py-3 font-mono-num font-semibold">{rate}%</td>
                    <td className="px-4 py-3 text-right font-mono-num">{formatINR(v.taxable)}</td>
                    <td className="px-4 py-3 text-right font-mono-num">{formatINR(v.cgst)}</td>
                    <td className="px-4 py-3 text-right font-mono-num">{formatINR(v.sgst)}</td>
                    <td className="px-4 py-3 text-right font-mono-num">{formatINR(v.igst)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {analytics.byGstRate.length === 0 && <p className="p-8 text-center text-[13px] text-[#5c615a]">No GST breakdown yet.</p>}
          </div>
        )}

        {tab === 'b2b_b2c' && (
          <div className="grid grid-cols-1 divide-y divide-[#e5e5e0] dark:divide-[#2a2f2c] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            <div className="p-6">
              <h3 className="text-[15px] font-semibold">B2B Sales (With GSTIN)</h3>
              <p className="font-mono-num mt-2 text-2xl font-semibold">{formatINR(analytics.b2bSales)}</p>
              <p className="mt-1 text-[13px] text-[#5c615a]">{analytics.b2bInvoices.length} invoices</p>
            </div>
            <div className="p-6">
              <h3 className="text-[15px] font-semibold">B2C Sales (Unregistered)</h3>
              <p className="font-mono-num mt-2 text-2xl font-semibold">{formatINR(analytics.b2cSales)}</p>
              <p className="mt-1 text-[13px] text-[#5c615a]">{analytics.b2cInvoices.length} invoices</p>
            </div>
          </div>
        )}
      </section>

      {previewDoc && (
        <PrintableDocumentModal
          document={previewDoc}
          settings={settings}
          onClose={() => setPreviewDoc(null)}
        />
      )}
    </main>
  );
}
