'use client';

import { useMemo, useState } from 'react';
import { formatINR } from '@/lib/erp/export-excel';
import type { ErpDocument } from '@/lib/erp/types';
import { useErpStore } from '@/lib/store/erp-store';
import { useCatalog } from '@/lib/store/use-catalog';
import DocumentEditor from '@/components/erp/DocumentEditor';
import PrintableDocumentModal from '@/components/erp/PrintableDocumentModal';
import {
  ErpEmptyState,
  ErpNotice,
  ErpPageHeader,
  erpBtnDanger,
  erpBtnPrimary,
  erpBtnSecondary,
  erpInputCls,
  useMounted,
} from '@/components/erp/ErpUI';

export default function GstInvoicesPage() {
  const mounted = useMounted();
  const { products } = useCatalog();
  const settings = useErpStore((s) => s.settings);
  const documents = useErpStore((s) => s.documents);
  const cancelDocument = useErpStore((s) => s.cancelDocument);
  const convertDocument = useErpStore((s) => s.convertDocument);

  const [showCreator, setShowCreator] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'issued' | 'partially_paid' | 'paid' | 'cancelled'>('all');
  const [previewDoc, setPreviewDoc] = useState<ErpDocument | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [notice, setNotice] = useState<{ msg: string; tone: 'success' | 'error' } | null>(null);

  const invoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents
      .filter((d) => d.doc_type === 'tax_invoice' || d.doc_type === 'bill_of_supply')
      .filter((d) => (statusFilter === 'all' ? true : d.status === statusFilter))
      .filter(
        (d) =>
          !q ||
          d.doc_number.toLowerCase().includes(q) ||
          d.party_name.toLowerCase().includes(q) ||
          d.party_business_name.toLowerCase().includes(q) ||
          d.party_gstin.toLowerCase().includes(q)
      );
  }, [documents, search, statusFilter]);

  const handleConfirmCancel = (docId: string) => {
    const res = cancelDocument(docId, cancelReason || 'Cancelled by administrator');
    if (res.ok) {
      setNotice({ msg: 'Invoice cancelled with reversing journal entry and stock restoration. Original record preserved.', tone: 'success' });
    } else {
      setNotice({ msg: res.error || 'Could not cancel invoice.', tone: 'error' });
    }
    setConfirmCancelId(null);
    setCancelReason('');
  };

  const handleCreditNote = (docId: string) => {
    const res = convertDocument(docId, 'credit_note', products);
    if (res.ok && res.doc) {
      setNotice({ msg: `Created Credit Note ${res.doc.doc_number} linked to the original invoice.`, tone: 'success' });
      setPreviewDoc(res.doc);
    } else {
      setNotice({ msg: res.error || 'Could not issue credit note.', tone: 'error' });
    }
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
      <ErpPageHeader
        title="GST Invoices"
        description="Generate Indian GST Tax Invoices & Bills of Supply with HSN/SAC breakdown, Place of Supply rules, UPI QR codes, and printable A4 PDFs."
        actions={
          <button type="button" onClick={() => setShowCreator((v) => !v)} className={erpBtnPrimary}>
            {showCreator ? 'Close editor' : '+ New GST Invoice'}
          </button>
        }
      />

      <ErpNotice message={notice?.msg ?? null} tone={notice?.tone} onClose={() => setNotice(null)} />

      {showCreator && (
        <DocumentEditor
          defaultType="tax_invoice"
          allowedTypes={['tax_invoice', 'bill_of_supply']}
          catalogProducts={products}
          onCancel={() => setShowCreator(false)}
          onCreated={(doc) => {
            setShowCreator(false);
            setPreviewDoc(doc);
            setNotice({ msg: `Issued ${doc.doc_number} for ${formatINR(doc.grand_total)}.`, tone: 'success' });
          }}
        />
      )}

      {/* Filters */}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search invoice number, customer, GSTIN…"
          className={`${erpInputCls} max-w-sm`}
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          className="min-h-9 rounded-lg border border-[#e5e5e0] bg-white px-3 text-[13px] dark:border-[#2a2f2c] dark:bg-[#181b19]"
        >
          <option value="all">All statuses</option>
          <option value="issued">Issued (Unpaid)</option>
          <option value="partially_paid">Partially paid</option>
          <option value="paid">Paid</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {/* Invoices table */}
      <section className="mt-4 overflow-hidden rounded-xl border border-[#e5e5e0] bg-white dark:border-[#2a2f2c] dark:bg-[#181b19]">
        {!mounted || invoices.length === 0 ? (
          <ErpEmptyState
            title="No GST invoices yet"
            description="Create your first Tax Invoice or Bill of Supply, or sync confirmed ecommerce orders from the Business Dashboard."
            action={
              <button type="button" onClick={() => setShowCreator(true)} className={erpBtnPrimary}>
                Create GST Invoice
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#e5e5e0] text-[12px] font-medium text-[#5c615a] dark:border-[#2a2f2c] dark:text-[#9aa097]">
                  <th className="px-4 py-3">Invoice</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Supply</th>
                  <th className="px-4 py-3 text-right">Taxable</th>
                  <th className="px-4 py-3 text-right">GST</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Balance</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e5e0] dark:divide-[#2a2f2c]">
                {invoices.map((doc) => (
                  <tr key={doc.id} className="hover:bg-[#f6f6f4] dark:hover:bg-[#212522]">
                    <td className="px-4 py-3 font-mono-num font-semibold text-[#1c4532] dark:text-[#7bc49f]">
                      <button type="button" onClick={() => setPreviewDoc(doc)} className="hover:underline cursor-pointer">
                        {doc.doc_number}
                      </button>
                      <span className="block text-[11px] font-normal text-[#5c615a] dark:text-[#9aa097] capitalize">
                        {doc.source_channel}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono-num text-[#5c615a] dark:text-[#9aa097]">{doc.issue_date}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#171916] dark:text-[#f1f2ee]">
                        {doc.party_business_name || doc.party_name}
                      </p>
                      {doc.party_gstin && (
                        <p className="font-mono-num text-[11px] text-[#5c615a] dark:text-[#9aa097]">{doc.party_gstin}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[12px] text-[#5c615a] dark:text-[#9aa097]">
                      {doc.place_of_supply_code} · {doc.supply_type === 'intra_state' ? 'CGST/SGST' : doc.supply_type === 'export' ? 'Export' : 'IGST'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num">{formatINR(doc.taxable_value)}</td>
                    <td className="px-4 py-3 text-right font-mono-num">
                      {formatINR(doc.cgst_total + doc.sgst_total + doc.igst_total)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num font-semibold">{formatINR(doc.grand_total)}</td>
                    <td className="px-4 py-3 text-right font-mono-num">{formatINR(doc.balance_due)}</td>
                    <td
                      className={`px-4 py-3 text-[12px] font-medium capitalize ${
                        doc.status === 'paid'
                          ? 'text-[#15803d] dark:text-[#4ade80]'
                          : doc.status === 'cancelled'
                            ? 'text-[#b91c1c] dark:text-[#f87171]'
                            : 'text-[#b45309] dark:text-[#f59e0b]'
                      }`}
                    >
                      {doc.status.replace('_', ' ')}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {confirmCancelId === doc.id ? (
                        <div className="flex flex-col items-end gap-1.5">
                          <input
                            type="text"
                            value={cancelReason}
                            onChange={(e) => setCancelReason(e.target.value)}
                            placeholder="Reason for cancel"
                            className="w-40 rounded border border-[#e5e5e0] bg-white px-2 py-1 text-[11px] dark:border-[#2a2f2c] dark:bg-[#111312]"
                          />
                          <div className="flex gap-1.5">
                            <button type="button" onClick={() => handleConfirmCancel(doc.id)} className={erpBtnDanger}>
                              Confirm cancel
                            </button>
                            <button type="button" onClick={() => setConfirmCancelId(null)} className="text-[11px] text-[#5c615a] cursor-pointer">
                              Keep
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-end gap-1.5">
                          <button type="button" onClick={() => setPreviewDoc(doc)} className={erpBtnSecondary}>
                            PDF
                          </button>
                          {doc.status !== 'cancelled' && (
                            <>
                              <button type="button" onClick={() => handleCreditNote(doc.id)} className={erpBtnSecondary}>
                                Credit note
                              </button>
                              <button type="button" onClick={() => setConfirmCancelId(doc.id)} className={erpBtnDanger}>
                                Cancel
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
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
