'use client';

import { useState } from 'react';
import Link from 'next/link';
import { downloadExcelSheet, parseSpreadsheetFile } from '@/lib/erp/export-excel';
import { useErpStore } from '@/lib/store/erp-store';
import { useCatalog } from '@/lib/store/use-catalog';
import {
  ErpNotice,
  ErpPageHeader,
  erpBtnPrimary,
  erpBtnSecondary,
} from '@/components/erp/ErpUI';

type ImportCategory = 'customers' | 'suppliers' | 'hsn' | 'expenses';

export default function ImportExportPage() {
  const { products } = useCatalog();
  const customers = useErpStore((s) => s.customers);
  const suppliers = useErpStore((s) => s.suppliers);
  const hsnCodes = useErpStore((s) => s.hsnCodes);
  const documents = useErpStore((s) => s.documents);
  const purchases = useErpStore((s) => s.purchases);
  const expenses = useErpStore((s) => s.expenses);
  const addCustomer = useErpStore((s) => s.addCustomer);
  const addSupplier = useErpStore((s) => s.addSupplier);
  const upsertHsnCode = useErpStore((s) => s.upsertHsnCode);
  const addExpense = useErpStore((s) => s.addExpense);

  const [category, setCategory] = useState<ImportCategory>('customers');
  const [previewRows, setPreviewRows] = useState<Array<Record<string, string>>>([]);
  const [notice, setNotice] = useState<{ msg: string; tone: 'success' | 'error' } | null>(null);

  const templates: Record<ImportCategory, Array<{ header: string; key: string; width?: number }>> = {
    customers: [
      { header: 'Name', key: 'name', width: 22 },
      { header: 'Business Name', key: 'business_name', width: 24 },
      { header: 'GSTIN', key: 'gstin', width: 18 },
      { header: 'Phone', key: 'phone', width: 16 },
      { header: 'Email', key: 'email', width: 24 },
      { header: 'State Code', key: 'state_code', width: 12 },
      { header: 'Address', key: 'address', width: 32 },
    ],
    suppliers: [
      { header: 'Name', key: 'name', width: 22 },
      { header: 'Business Name', key: 'business_name', width: 24 },
      { header: 'GSTIN', key: 'gstin', width: 18 },
      { header: 'Phone', key: 'phone', width: 16 },
      { header: 'Email', key: 'email', width: 24 },
      { header: 'State Code', key: 'state_code', width: 12 },
      { header: 'Address', key: 'address', width: 32 },
    ],
    hsn: [
      { header: 'Code', key: 'code', width: 14 },
      { header: 'Type', key: 'type', width: 10 },
      { header: 'Description', key: 'description', width: 40 },
      { header: 'GST Rate', key: 'gst_rate', width: 12 },
    ],
    expenses: [
      { header: 'Date', key: 'date', width: 14 },
      { header: 'Category', key: 'category', width: 16 },
      { header: 'Description', key: 'description', width: 32 },
      { header: 'Amount', key: 'amount', width: 14 },
      { header: 'GST Rate', key: 'gst_rate', width: 12 },
    ],
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseSpreadsheetFile(file);
      setPreviewRows(parsed.rows);
      setNotice({ msg: `Loaded ${parsed.rows.length} row(s) for preview. Click Apply Import to commit.`, tone: 'success' });
    } catch {
      setNotice({ msg: 'Could not read Excel/CSV file.', tone: 'error' });
    }
    e.target.value = '';
  };

  const handleCommit = () => {
    let added = 0;
    let skipped = 0;
    for (const r of previewRows) {
      if (category === 'customers') {
        const name = (r.Name || r.name || '').trim();
        if (!name || customers.some((c) => c.name.toLowerCase() === name.toLowerCase())) { skipped += 1; continue; }
        addCustomer({ name, business_name: r['Business Name'] || '', gstin: r.GSTIN || '', customer_type: r.GSTIN ? 'b2b' : 'b2c', phone: r.Phone || '', email: r.Email || '', billing_address: r.Address || '', shipping_address: r.Address || '', state: 'Delhi', state_code: r['State Code'] || '07', pin_code: '', opening_balance: 0 });
        added += 1;
      } else if (category === 'suppliers') {
        const name = (r.Name || r.name || '').trim();
        if (!name || suppliers.some((s) => s.name.toLowerCase() === name.toLowerCase())) { skipped += 1; continue; }
        addSupplier({ name, business_name: r['Business Name'] || '', gstin: r.GSTIN || '', phone: r.Phone || '', email: r.Email || '', address: r.Address || '', state: 'Delhi', state_code: r['State Code'] || '07', pin_code: '', opening_balance: 0, bank_name: '', bank_account_number: '', bank_ifsc: '' });
        added += 1;
      } else if (category === 'hsn') {
        const code = (r.Code || r.code || '').trim();
        if (!code) { skipped += 1; continue; }
        upsertHsnCode({ code, type: r.Type === 'SAC' ? 'SAC' : 'HSN', description: r.Description || '', gst_rate: Number(r['GST Rate'] || 18), is_exempt: false, is_nil_rated: false, notes: 'Imported via Excel' });
        added += 1;
      } else if (category === 'expenses') {
        const desc = (r.Description || '').trim();
        const amt = Number(r.Amount || 0);
        if (!desc || amt <= 0) { skipped += 1; continue; }
        addExpense({ expense_date: r.Date || new Date().toISOString().slice(0, 10), category: 'other', description: desc, amount: amt, gst_rate: Number(r['GST Rate'] || 0), payment_method: 'bank_transfer' });
        added += 1;
      }
    }
    setPreviewRows([]);
    setNotice({ msg: `Imported ${added} record(s); skipped ${skipped} invalid or duplicate row(s).`, tone: 'success' });
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-7 sm:px-6 lg:px-8">
      <ErpPageHeader
        title="Import & Export Centre"
        description="Download sample Excel templates, preview and validate imports with duplicate checks, or export complete ERP registers to .xlsx."
        actions={<Link href="/admin/products/bulk" className={erpBtnSecondary}>Product bulk Excel editor</Link>}
      />

      <ErpNotice message={notice?.msg ?? null} tone={notice?.tone} onClose={() => setNotice(null)} />

      {/* Import Section */}
      <section className="mt-5 rounded-xl border border-[#e5e5e0] bg-white p-6 dark:border-[#2a2f2c] dark:bg-[#181b19]">
        <h2 className="text-[16px] font-semibold">Import Excel / CSV</h2>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <select value={category} onChange={(e) => { setCategory(e.target.value as ImportCategory); setPreviewRows([]); }} className="min-h-9 rounded-lg border border-[#e5e5e0] bg-white px-3 text-[13px] dark:border-[#2a2f2c] dark:bg-[#111312]">
            <option value="customers">Customers</option>
            <option value="suppliers">Suppliers</option>
            <option value="hsn">HSN / SAC Codes</option>
            <option value="expenses">Expenses</option>
          </select>
          <button type="button" onClick={() => downloadExcelSheet(`${category}-template`, category, templates[category], [])} className={erpBtnSecondary}>
            Download template
          </button>
          <label className={erpBtnPrimary}>
            <span>Upload .xlsx / .csv</span>
            <input type="file" accept=".xlsx,.csv" onChange={handleUpload} className="hidden" />
          </label>
        </div>

        {previewRows.length > 0 && (
          <div className="mt-5">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-[13px] font-medium">Preview ({previewRows.length} rows ready)</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => setPreviewRows([])} className={erpBtnSecondary}>Clear</button>
                <button type="button" onClick={handleCommit} className={erpBtnPrimary}>Apply Import</button>
              </div>
            </div>
            <div className="max-h-64 overflow-auto rounded-lg border border-[#e5e5e0] dark:border-[#2a2f2c]">
              <table className="w-full text-left text-[12px]">
                <tbody>
                  {previewRows.slice(0, 10).map((r, idx) => (
                    <tr key={idx} className="border-b border-[#efefef] dark:border-[#212522]">
                      {Object.values(r).map((v, j) => <td key={j} className="px-3 py-1.5">{v}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Export Grid */}
      <section className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[
          { label: 'Export Products', run: () => downloadExcelSheet('remedy-nation-products', 'Products', [{ header: 'Name', key: 'name', width: 32 }, { header: 'SKU', key: 'sku', width: 16 }, { header: 'Price', key: 'price', width: 14 }, { header: 'Stock', key: 'stock_quantity', width: 12 }], products.map((p) => ({ name: p.name, sku: p.sku || '', price: p.price, stock_quantity: p.stock_quantity }))) },
          { label: 'Export Customers', run: () => downloadExcelSheet('remedy-nation-customers', 'Customers', templates.customers, customers.map((c) => ({ name: c.name, business_name: c.business_name, gstin: c.gstin, phone: c.phone, email: c.email, state_code: c.state_code, address: c.billing_address }))) },
          { label: 'Export Suppliers', run: () => downloadExcelSheet('remedy-nation-suppliers', 'Suppliers', templates.suppliers, suppliers.map((s) => ({ name: s.name, business_name: s.business_name, gstin: s.gstin, phone: s.phone, email: s.email, state_code: s.state_code, address: s.address }))) },
          { label: 'Export Sales & Invoices', run: () => downloadExcelSheet('remedy-nation-invoices', 'Invoices', [{ header: 'Invoice #', key: 'doc_number', width: 20 }, { header: 'Date', key: 'issue_date', width: 14 }, { header: 'Customer', key: 'party_name', width: 24 }, { header: 'Taxable', key: 'taxable_value', width: 14 }, { header: 'Total', key: 'grand_total', width: 14 }], documents.map((d) => ({ doc_number: d.doc_number, issue_date: d.issue_date, party_name: d.party_name, taxable_value: d.taxable_value, grand_total: d.grand_total }))) },
          { label: 'Export Purchases', run: () => downloadExcelSheet('remedy-nation-purchases', 'Purchases', [{ header: 'Purchase #', key: 'purchase_number', width: 20 }, { header: 'Supplier', key: 'supplier_name', width: 24 }, { header: 'Date', key: 'purchase_date', width: 14 }, { header: 'Total', key: 'grand_total', width: 14 }], purchases.map((p) => ({ purchase_number: p.purchase_number, supplier_name: p.supplier_name, purchase_date: p.purchase_date, grand_total: p.grand_total }))) },
          { label: 'Export Expenses', run: () => downloadExcelSheet('remedy-nation-expenses', 'Expenses', templates.expenses, expenses.map((e) => ({ date: e.expense_date, category: e.category, description: e.description, amount: e.total_amount, gst_rate: e.gst_rate }))) },
          { label: 'Export HSN/SAC Master', run: () => downloadExcelSheet('remedy-nation-hsn', 'HSN', templates.hsn, hsnCodes.map((h) => ({ code: h.code, type: h.type, description: h.description, gst_rate: h.gst_rate }))) },
        ].map((btn) => (
          <button key={btn.label} type="button" onClick={btn.run} className="flex items-center justify-between rounded-xl border border-[#e5e5e0] bg-white px-5 py-4 text-[14px] font-medium hover:border-[#1c4532]/40 dark:border-[#2a2f2c] dark:bg-[#181b19] cursor-pointer">
            <span>{btn.label}</span>
            <span className="text-[12px] font-semibold text-[#1c4532] dark:text-[#7bc49f]">.xlsx</span>
          </button>
        ))}
      </section>
    </main>
  );
}
