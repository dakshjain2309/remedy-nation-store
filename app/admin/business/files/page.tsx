'use client';

import { useMemo, useState } from 'react';
import type { DocumentVaultCategory } from '@/lib/erp/types';
import { useErpStore } from '@/lib/store/erp-store';
import {
  ErpEmptyState,
  ErpNotice,
  ErpPageHeader,
  erpBtnDanger,
  erpBtnPrimary,
  erpInputCls,
  erpLabelCls,
  useMounted,
} from '@/components/erp/ErpUI';

const CAT_LABELS: Record<DocumentVaultCategory, string> = {
  sales_invoice: 'Sales Invoice',
  purchase_invoice: 'Purchase Invoice',
  quotation: 'Quotation',
  receipt: 'Receipt',
  credit_note: 'Credit Note',
  debit_note: 'Debit Note',
  expense_receipt: 'Expense Receipt',
  supplier_doc: 'Supplier Document',
  customer_doc: 'Customer Document',
  gst_report: 'GST Report',
  other: 'Other',
};

export default function DocumentCentrePage() {
  const mounted = useMounted();
  const files = useErpStore((s) => s.documentFiles);
  const addFile = useErpStore((s) => s.addDocumentFile);
  const removeFile = useErpStore((s) => s.removeDocumentFile);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<DocumentVaultCategory>('purchase_invoice');
  const [linkedRef, setLinkedRef] = useState('');
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState<'all' | DocumentVaultCategory>('all');
  const [notice, setNotice] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return files
      .filter((f) => (filterCat === 'all' ? true : f.category === filterCat))
      .filter((f) => !q || f.title.toLowerCase().includes(q) || f.file_name.toLowerCase().includes(q) || (f.linked_entity_ref || '').toLowerCase().includes(q));
  }, [files, filterCat, search]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    let dataUrl: string | undefined;
    if (file.size <= 300_000) {
      dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.readAsDataURL(file);
      });
    }
    addFile({
      title: title.trim() || file.name,
      category,
      file_name: file.name,
      mime_type: file.type || 'application/octet-stream',
      file_size_bytes: file.size,
      data_url: dataUrl,
      linked_entity_ref: linkedRef.trim() || undefined,
    });
    setTitle('');
    setLinkedRef('');
    setNotice(`Stored "${file.name}" in Document Centre.`);
    e.target.value = '';
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-7 sm:px-6 lg:px-8">
      <ErpPageHeader
        title="Document Centre"
        description="Organize invoices, purchase bills, expense receipts, supplier/customer documents, and GST reports in one searchable vault."
      />
      <ErpNotice message={notice} tone="success" onClose={() => setNotice(null)} />

      <div className="mt-5 grid grid-cols-1 gap-4 rounded-xl border border-[#e5e5e0] bg-white p-5 dark:border-[#2a2f2c] dark:bg-[#181b19] sm:grid-cols-4">
        <div><label className={erpLabelCls}>Title</label><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Oct rent receipt" className={erpInputCls} /></div>
        <div>
          <label className={erpLabelCls}>Category</label>
          <select value={category} onChange={(e) => setCategory(e.target.value as DocumentVaultCategory)} className={erpInputCls}>
            {(Object.keys(CAT_LABELS) as DocumentVaultCategory[]).map((c) => <option key={c} value={c}>{CAT_LABELS[c]}</option>)}
          </select>
        </div>
        <div><label className={erpLabelCls}>Linked Ref (Invoice/Bill)</label><input value={linkedRef} onChange={(e) => setLinkedRef(e.target.value)} placeholder="RN-INV/..." className={`${erpInputCls} font-mono-num`} /></div>
        <div className="flex items-end">
          <label className={`${erpBtnPrimary} w-full`}>
            <span>Upload file</span>
            <input type="file" onChange={handleUpload} className="hidden" />
          </label>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-3">
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search title, file, ref…" className={`${erpInputCls} max-w-xs`} />
        <select value={filterCat} onChange={(e) => setFilterCat(e.target.value as typeof filterCat)} className="min-h-9 rounded-lg border border-[#e5e5e0] bg-white px-3 text-[13px] dark:border-[#2a2f2c] dark:bg-[#181b19]">
          <option value="all">All categories</option>
          {(Object.keys(CAT_LABELS) as DocumentVaultCategory[]).map((c) => <option key={c} value={c}>{CAT_LABELS[c]}</option>)}
        </select>
      </div>

      <section className="mt-4 overflow-hidden rounded-xl border border-[#e5e5e0] bg-white dark:border-[#2a2f2c] dark:bg-[#181b19]">
        {!mounted || filtered.length === 0 ? (
          <ErpEmptyState title="No documents uploaded yet" description="Upload receipts, PDFs, or supplier records above to keep them linked with your transactions." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead><tr className="border-b border-[#e5e5e0] text-[#5c615a] dark:border-[#2a2f2c]"><th className="px-4 py-3">Title</th><th className="px-4 py-3">Category</th><th className="px-4 py-3">Ref</th><th className="px-4 py-3">Size</th><th className="px-4 py-3 text-right">Action</th></tr></thead>
              <tbody className="divide-y divide-[#e5e5e0] dark:divide-[#2a2f2c]">
                {filtered.map((f) => (
                  <tr key={f.id}>
                    <td className="px-4 py-3"><p className="font-medium">{f.title}</p><p className="text-[11px] text-[#5c615a]">{f.file_name}</p></td>
                    <td className="px-4 py-3">{CAT_LABELS[f.category]}</td>
                    <td className="px-4 py-3 font-mono-num text-[#5c615a]">{f.linked_entity_ref || '—'}</td>
                    <td className="px-4 py-3 font-mono-num text-[#5c615a]">{(f.file_size_bytes / 1024).toFixed(1)} KB</td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-2">
                        {f.data_url && (
                          <a href={f.data_url} download={f.file_name} className="text-[12px] font-semibold text-[#1c4532] hover:underline dark:text-[#7bc49f]">Download</a>
                        )}
                        <button type="button" onClick={() => removeFile(f.id)} className={erpBtnDanger}>Remove</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
