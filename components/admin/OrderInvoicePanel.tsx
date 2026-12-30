'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { formatINR } from '@/lib/erp/export-excel';
import { toSyncableEcommerceOrder, type LiveOrderForErp } from '@/lib/erp/live-orders';
import type { ErpDocument } from '@/lib/erp/types';
import { useErpStore } from '@/lib/store/erp-store';
import { useCatalog } from '@/lib/store/use-catalog';
import PrintableDocumentModal from '@/components/erp/PrintableDocumentModal';
import { useMounted } from '@/components/erp/ErpUI';

const CONFIRMED_STATUSES = new Set<LiveOrderForErp['status']>([
  'processing',
  'shipped',
  'delivered',
]);

export default function OrderInvoicePanel({ order }: { order: LiveOrderForErp }) {
  const mounted = useMounted();
  const { products } = useCatalog();
  const settings = useErpStore((s) => s.settings);
  const documents = useErpStore((s) => s.documents);
  const autoInvoiceOnPaid = useErpStore((s) => s.autoInvoiceOnPaid);
  const setAutoInvoiceOnPaid = useErpStore((s) => s.setAutoInvoiceOnPaid);
  const syncEcommerceOrder = useErpStore((s) => s.syncEcommerceOrder);

  const [previewDoc, setPreviewDoc] = useState<ErpDocument | null>(null);
  const [notice, setNotice] = useState<{ msg: string; tone: 'success' | 'error' } | null>(null);
  const autoTriggeredRef = useRef<string | null>(null);

  const existingInvoice = useMemo(
    () =>
      documents.find(
        (d) =>
          d.ecommerce_order_id === order.id &&
          (d.doc_type === 'tax_invoice' || d.doc_type === 'bill_of_supply') &&
          d.status !== 'cancelled'
      ) ?? null,
    [documents, order.id]
  );

  const isEligibleForAuto =
    order.status !== 'cancelled' &&
    order.status !== 'refunded' &&
    (order.payment_status === 'paid' || CONFIRMED_STATUSES.has(order.status));

  const handleGenerate = (openPreview = true) => {
    const res = syncEcommerceOrder(toSyncableEcommerceOrder(order), products);
    if (res.ok && res.doc) {
      setNotice({
        msg: res.alreadySynced
          ? `Already invoiced as ${res.doc.doc_number}.`
          : `Generated GST Tax Invoice ${res.doc.doc_number} (${formatINR(res.doc.grand_total)}).`,
        tone: 'success',
      });
      if (openPreview) setPreviewDoc(res.doc);
    } else {
      setNotice({
        msg: res.error || 'Unable to generate GST invoice for this order.',
        tone: 'error',
      });
    }
  };

  useEffect(() => {
    if (!mounted || !autoInvoiceOnPaid || !isEligibleForAuto || existingInvoice) return;
    if (order.items.length === 0) return;
    const triggerKey = `${order.id}:${order.status}:${order.payment_status}`;
    if (autoTriggeredRef.current === triggerKey) return;
    autoTriggeredRef.current = triggerKey;

    const frame = window.requestAnimationFrame(() => {
      const res = syncEcommerceOrder(toSyncableEcommerceOrder(order), products);
      if (res.ok && res.doc && !res.alreadySynced) {
        setNotice({
          msg: `Auto-generated GST Tax Invoice ${res.doc.doc_number} because this order is ${
            order.payment_status === 'paid' ? 'paid' : 'confirmed'
          }.`,
          tone: 'success',
        });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [
    mounted,
    autoInvoiceOnPaid,
    isEligibleForAuto,
    existingInvoice,
    order,
    products,
    syncEcommerceOrder,
  ]);

  if (!mounted) {
    return (
      <section className="rounded-xl border border-gray-200 bg-white p-4 sm:p-6">
        <h2 className="text-lg font-semibold text-gray-900">GST Tax Invoice</h2>
        <p className="mt-2 text-sm text-gray-500">Checking invoice status…</p>
      </section>
    );
  }

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="text-lg font-semibold text-gray-900">GST Tax Invoice</h2>
        <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-gray-600">
          <input
            type="checkbox"
            checked={autoInvoiceOnPaid}
            onChange={(e) => setAutoInvoiceOnPaid(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-gray-300 accent-[#1c4532]"
          />
          Auto-generate when paid/confirmed
        </label>
      </div>

      {notice && (
        <p
          role={notice.tone === 'error' ? 'alert' : 'status'}
          className={`mt-3 rounded-lg px-3 py-2 text-xs font-medium ${
            notice.tone === 'error'
              ? 'bg-red-50 text-red-700'
              : 'bg-emerald-50 text-emerald-800'
          }`}
        >
          {notice.msg}
        </p>
      )}

      {existingInvoice ? (
        <div className="mt-4 space-y-3">
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-sm">
            <p className="font-mono font-semibold text-[#1c4532]">
              {existingInvoice.doc_number}
            </p>
            <p className="mt-1 text-xs text-emerald-900">
              {formatINR(existingInvoice.grand_total)} · Status:{' '}
              <span className="capitalize font-medium">
                {existingInvoice.status.replace('_', ' ')}
              </span>{' '}
              · {existingInvoice.supply_type === 'intra_state' ? 'CGST/SGST' : 'IGST'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setPreviewDoc(existingInvoice)}
              className="min-h-10 cursor-pointer rounded-lg bg-[#1c4532] px-4 py-2 text-sm font-semibold text-white hover:bg-[#153526]"
            >
              View / Print PDF
            </button>
            <Link
              href="/admin/business/invoices"
              className="inline-flex min-h-10 items-center rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50"
            >
              Open Invoices
            </Link>
          </div>
        </div>
      ) : order.status === 'cancelled' || order.status === 'refunded' ? (
        <p className="mt-3 text-sm text-gray-600">
          This order is {order.status}; no tax invoice is required.
        </p>
      ) : order.items.length === 0 ? (
        <p className="mt-3 text-sm text-gray-600">
          No line items found on this order to generate an invoice.
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          <p className="text-sm text-gray-600">
            No GST Tax Invoice generated yet for this order.
          </p>
          <button
            type="button"
            onClick={() => handleGenerate(true)}
            className="min-h-10 w-full cursor-pointer rounded-lg bg-[#1c4532] px-4 py-2 text-sm font-semibold text-white hover:bg-[#153526]"
          >
            Generate GST Invoice
          </button>
        </div>
      )}

      {previewDoc && (
        <PrintableDocumentModal
          document={previewDoc}
          settings={settings}
          onClose={() => setPreviewDoc(null)}
        />
      )}
    </section>
  );
}
