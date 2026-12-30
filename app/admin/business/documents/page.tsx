'use client';

import { useMemo, useState } from 'react';
import { formatINR } from '@/lib/erp/export-excel';
import {
  DOCUMENT_TYPE_LABELS,
  type ErpDocument,
  type ErpDocumentType,
} from '@/lib/erp/types';
import { useErpStore } from '@/lib/store/erp-store';
import { useCatalog } from '@/lib/store/use-catalog';
import DocumentEditor from '@/components/erp/DocumentEditor';
import PrintableDocumentModal from '@/components/erp/PrintableDocumentModal';
import {
  ErpEmptyState,
  ErpNotice,
  ErpPageHeader,
  ErpTabs,
  erpBtnPrimary,
  erpBtnSecondary,
  useMounted,
} from '@/components/erp/ErpUI';

export default function DocumentsPage() {
  const mounted = useMounted();
  const { products } = useCatalog();
  const settings = useErpStore((s) => s.settings);
  const documents = useErpStore((s) => s.documents);
  const suppliers = useErpStore((s) => s.suppliers);
  const convertDocument = useErpStore((s) => s.convertDocument);
  const createPurchase = useErpStore((s) => s.createPurchase);

  const [filterType, setFilterType] = useState<'all' | ErpDocumentType>('all');
  const [showEditor, setShowEditor] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<ErpDocument | null>(null);
  const [notice, setNotice] = useState<{ msg: string; tone: 'success' | 'error' } | null>(null);

  const visibleDocs = useMemo(
    () => (filterType === 'all' ? documents : documents.filter((d) => d.doc_type === filterType)),
    [documents, filterType]
  );

  const handleConvertToInvoice = (docId: string) => {
    const res = convertDocument(docId, 'tax_invoice', products);
    if (res.ok && res.doc) {
      setNotice({ msg: `Converted to GST Tax Invoice ${res.doc.doc_number} with source link preserved.`, tone: 'success' });
      setPreviewDoc(res.doc);
    } else {
      setNotice({ msg: res.error || 'Conversion failed.', tone: 'error' });
    }
  };

  const handleConvertPoToPurchase = (po: ErpDocument) => {
    const supplier =
      suppliers.find((s) => s.id === po.supplier_id) ||
      suppliers.find((s) => s.name.toLowerCase() === po.party_name.toLowerCase()) ||
      suppliers[0];
    if (!supplier) {
      setNotice({ msg: 'Add a supplier first in Suppliers before converting a Purchase Order to a purchase entry.', tone: 'error' });
      return;
    }
    const res = createPurchase({
      supplier_id: supplier.id,
      supplier_invoice_number: `FROM-${po.doc_number}`,
      source_po_id: po.id,
      place_of_supply_code: po.place_of_supply_code,
      items: po.items.map((i) => ({
        product_id: i.product_id,
        name: i.name,
        hsn_sac: i.hsn_sac,
        quantity: i.quantity,
        unit: i.unit,
        unit_cost: i.unit_price,
        discount_amount: i.discount_amount,
        gst_rate: i.gst_rate,
      })),
      notes: `Converted from Purchase Order ${po.doc_number}`,
      catalogProducts: products,
    });
    if (res.ok && res.purchase) {
      setNotice({ msg: `Converted ${po.doc_number} into Purchase ${res.purchase.purchase_number} and updated stock.`, tone: 'success' });
    } else {
      setNotice({ msg: res.error || 'Could not convert PO.', tone: 'error' });
    }
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
      <ErpPageHeader
        title="Quotations & Business Documents"
        description="Manage all 10 business document types and convert Quotations, Proformas, and Purchase Orders while preserving full lineage."
        actions={
          <button type="button" onClick={() => setShowEditor((v) => !v)} className={erpBtnPrimary}>
            {showEditor ? 'Close editor' : '+ New document'}
          </button>
        }
      />

      <ErpNotice message={notice?.msg ?? null} tone={notice?.tone} onClose={() => setNotice(null)} />

      <div className="mt-5 overflow-x-auto">
        <ErpTabs
          active={filterType}
          onChange={setFilterType}
          tabs={[
            { id: 'all', label: 'All', count: documents.length },
            { id: 'quotation', label: 'Quotations' },
            { id: 'proforma', label: 'Proforma' },
            { id: 'estimate', label: 'Estimates' },
            { id: 'delivery_challan', label: 'Challans' },
            { id: 'credit_note', label: 'Credit Notes' },
            { id: 'debit_note', label: 'Debit Notes' },
            { id: 'purchase_order', label: 'Purchase Orders' },
          ]}
        />
      </div>

      {showEditor && (
        <DocumentEditor
          defaultType={filterType === 'all' ? 'quotation' : filterType}
          catalogProducts={products}
          onCancel={() => setShowEditor(false)}
          onCreated={(doc) => {
            setShowEditor(false);
            setPreviewDoc(doc);
            setNotice({ msg: `Created ${DOCUMENT_TYPE_LABELS[doc.doc_type]} ${doc.doc_number}.`, tone: 'success' });
          }}
        />
      )}

      <section className="mt-5 overflow-hidden rounded-xl border border-[#e5e5e0] bg-white dark:border-[#2a2f2c] dark:bg-[#181b19]">
        {!mounted || visibleDocs.length === 0 ? (
          <ErpEmptyState
            title="No documents in this category"
            description="Create quotations, proforma invoices, estimates, delivery challans, credit/debit notes, or purchase orders."
            action={
              <button type="button" onClick={() => setShowEditor(true)} className={erpBtnPrimary}>
                Create document
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#e5e5e0] text-[12px] font-medium text-[#5c615a] dark:border-[#2a2f2c] dark:text-[#9aa097]">
                  <th className="px-4 py-3">Document</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Party</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e5e0] dark:divide-[#2a2f2c]">
                {visibleDocs.map((doc) => {
                  const sourceDoc = doc.source_document_id
                    ? documents.find((d) => d.id === doc.source_document_id)
                    : undefined;
                  return (
                    <tr key={doc.id} className="hover:bg-[#f6f6f4] dark:hover:bg-[#212522]">
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(doc)}
                          className="font-mono-num font-semibold text-[#1c4532] hover:underline dark:text-[#7bc49f] cursor-pointer"
                        >
                          {doc.doc_number}
                        </button>
                        {sourceDoc && (
                          <p className="font-mono-num text-[11px] text-[#5c615a] dark:text-[#9aa097]">
                            From {sourceDoc.doc_number}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[#5c615a] dark:text-[#9aa097]">
                        {DOCUMENT_TYPE_LABELS[doc.doc_type]}
                      </td>
                      <td className="px-4 py-3 font-mono-num text-[#5c615a] dark:text-[#9aa097]">{doc.issue_date}</td>
                      <td className="px-4 py-3 font-medium text-[#171916] dark:text-[#f1f2ee]">
                        {doc.party_business_name || doc.party_name}
                      </td>
                      <td className="px-4 py-3 capitalize text-[12px] text-[#5c615a] dark:text-[#9aa097]">
                        {doc.status.replace('_', ' ')}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num font-semibold">{formatINR(doc.grand_total)}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button type="button" onClick={() => setPreviewDoc(doc)} className={erpBtnSecondary}>
                            PDF
                          </button>
                          {(doc.doc_type === 'quotation' || doc.doc_type === 'proforma' || doc.doc_type === 'estimate') &&
                            doc.status !== 'converted' &&
                            doc.status !== 'cancelled' && (
                              <button type="button" onClick={() => handleConvertToInvoice(doc.id)} className={erpBtnPrimary}>
                                Convert to Invoice
                              </button>
                            )}
                          {doc.doc_type === 'purchase_order' && doc.status !== 'converted' && (
                            <button type="button" onClick={() => handleConvertPoToPurchase(doc)} className={erpBtnPrimary}>
                              Convert to Purchase
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {previewDoc && (
        <PrintableDocumentModal document={previewDoc} settings={settings} onClose={() => setPreviewDoc(null)} />
      )}
    </main>
  );
}
