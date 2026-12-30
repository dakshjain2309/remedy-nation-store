'use client';

import { useMemo } from 'react';
import { useErpStore } from '@/lib/store/erp-store';
import { useMounted } from '@/components/erp/ErpUI';

export default function OrderInvoiceBadge({ orderId }: { orderId: string }) {
  const mounted = useMounted();
  const documents = useErpStore((s) => s.documents);

  const invoice = useMemo(
    () =>
      documents.find(
        (d) =>
          d.ecommerce_order_id === orderId &&
          (d.doc_type === 'tax_invoice' || d.doc_type === 'bill_of_supply') &&
          d.status !== 'cancelled'
      ) ?? null,
    [documents, orderId]
  );

  if (!mounted) {
    return <span className="text-[12px] text-[#9aa097]">—</span>;
  }

  if (invoice) {
    return (
      <span className="font-mono-num text-[12px] font-semibold text-[#15803d] dark:text-[#4ade80]">
        {invoice.doc_number}
      </span>
    );
  }

  return (
    <span className="text-[12px] text-[#5c615a] dark:text-[#9aa097]">
      Not generated
    </span>
  );
}
