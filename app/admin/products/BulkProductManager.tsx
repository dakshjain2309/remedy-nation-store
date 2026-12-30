'use client';

import { useState } from 'react';
import type { ImportPreview } from '@/lib/admin/bulk-products';

type ImportResult = {
  success: boolean;
  totalRows: number;
  created: number;
  updated: number;
  categoriesCreated?: number;
  createdCategoryNames?: string[];
  failedRows: number;
  warning?: string;
};

export default function BulkProductManager() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [autoCreateCategories, setAutoCreateCategories] = useState(true);

  const exportParams = new URLSearchParams({ download: 'export' });
  if (search.trim()) exportParams.set('q', search.trim());
  if (status !== 'all') exportParams.set('status', status);

  async function submitWorkbook(mode: 'preview' | 'import') {
    if (!file) {
      setError('Choose an .xlsx workbook first.');
      return;
    }

    setBusy(true);
    setError('');
    setResult(null);
    setConfirming(false);
    try {
      const body = new FormData();
      body.set('mode', mode);
      body.set('file', file);
      body.set('autoCreateCategories', autoCreateCategories ? 'true' : 'false');
      const response = await fetch('/api/admin/products/bulk', { method: 'POST', body });
      const data: {
        error?: string;
        preview?: ImportPreview;
        success?: boolean;
        totalRows?: number;
        created?: number;
        updated?: number;
        categoriesCreated?: number;
        createdCategoryNames?: string[];
        failedRows?: number;
        warning?: string;
      } = await response.json();

      if (!response.ok) {
        if (data.preview) setPreview(data.preview);
        if (mode === 'import' && typeof data.failedRows === 'number') {
          setResult({
            success: false,
            totalRows: data.totalRows ?? data.failedRows,
            created: data.created ?? 0,
            updated: data.updated ?? 0,
            failedRows: data.failedRows,
          });
        }
        throw new Error(data.error || 'Bulk product request failed.');
      }
      if (mode === 'preview') {
        if (!data.preview) throw new Error('The server did not return an import preview.');
        setPreview(data.preview);
      } else {
        setResult({
          success: Boolean(data.success),
          totalRows: data.totalRows ?? 0,
          created: data.created ?? 0,
          updated: data.updated ?? 0,
          categoriesCreated: data.categoriesCreated ?? 0,
          createdCategoryNames: data.createdCategoryNames ?? [],
          failedRows: data.failedRows ?? 0,
          warning: data.warning,
        });
        setPreview(null);
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Bulk product request failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-2">
      <section className="rounded-xl border border-[#e5e5e0] bg-white p-6 dark:border-[#2a2f2c] dark:bg-[#181b19]">
        <h2 className="text-[16px] font-semibold tracking-tight text-[#171916] dark:text-[#f1f2ee]">
          Download Excel files
        </h2>
        <p className="mt-2 text-[13px] text-[#5c615a] dark:text-[#9aa097]">
          The template includes supported product fields including HSN code and GST tax rate (%). Export keeps existing images, variants, HSN codes, and tax rates in the workbook for bulk editing.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => window.location.assign('/api/admin/products/bulk?download=template')}
            className="inline-flex min-h-10 items-center rounded-lg border border-[#e5e5e0] bg-white px-4 py-2 text-[13px] font-medium text-[#171916] hover:bg-[#efefeb] dark:border-[#2a2f2c] dark:bg-[#181b19] dark:text-[#f1f2ee] dark:hover:bg-[#212522] cursor-pointer"
          >
            Download .xlsx template
          </button>
        </div>

        <div className="mt-6 border-t border-[#e5e5e0] pt-5 dark:border-[#2a2f2c]">
          <h3 className="text-[14px] font-semibold text-[#171916] dark:text-[#f1f2ee]">
            Export products
          </h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto]">
            <label className="text-[13px] font-medium text-[#171916] dark:text-[#f1f2ee]">
              Filter by name, SKU, or slug
              <input
                type="search"
                value={search}
                maxLength={100}
                onChange={(event) => setSearch(event.currentTarget.value)}
                className="mt-1 min-h-10 w-full rounded-lg border border-[#e5e5e0] bg-white px-3 text-[13px] font-normal text-[#171916] dark:border-[#2a2f2c] dark:bg-[#111312] dark:text-[#f1f2ee]"
              />
            </label>
            <label className="text-[13px] font-medium text-[#171916] dark:text-[#f1f2ee]">
              Status
              <select
                value={status}
                onChange={(event) => setStatus(event.currentTarget.value)}
                className="mt-1 min-h-10 w-full rounded-lg border border-[#e5e5e0] bg-white px-3 text-[13px] font-normal text-[#171916] dark:border-[#2a2f2c] dark:bg-[#111312] dark:text-[#f1f2ee]"
              >
                <option value="all">All products</option>
                <option value="active">Active</option>
                <option value="hidden">Hidden</option>
              </select>
            </label>
          </div>
          <button
            type="button"
            onClick={() => window.location.assign(`/api/admin/products/bulk?${exportParams.toString()}`)}
            className="mt-4 inline-flex min-h-10 items-center rounded-lg bg-[#1c4532] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#153526] dark:bg-[#3d7a5c] cursor-pointer"
          >
            Export filtered products
          </button>
        </div>
      </section>

      <section className="rounded-xl border border-[#e5e5e0] bg-white p-6 dark:border-[#2a2f2c] dark:bg-[#181b19]">
        <h2 className="text-[16px] font-semibold tracking-tight text-[#171916] dark:text-[#f1f2ee]">
          Import products
        </h2>
        <p className="mt-2 text-[13px] text-[#5c615a] dark:text-[#9aa097]">
          Upload an .xlsx workbook up to 5 MB. Blank cells on matching products preserve existing values. Invalid or conflicting rows block the import.
        </p>
        <label className="mt-4 block text-[13px] font-medium text-[#171916] dark:text-[#f1f2ee]">
          Product workbook
          <input
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(event) => {
              setFile(event.currentTarget.files?.[0] ?? null);
              setPreview(null);
              setConfirming(false);
              setResult(null);
              setError('');
            }}
            className="mt-1 block min-h-10 w-full rounded-lg border border-[#e5e5e0] bg-white px-3 py-2 text-[13px] font-normal text-[#171916] dark:border-[#2a2f2c] dark:bg-[#111312] dark:text-[#f1f2ee]"
          />
        </label>
        <label className="mt-3 flex items-center gap-2 text-[13px] text-[#171916] dark:text-[#f1f2ee] cursor-pointer">
          <input
            type="checkbox"
            checked={autoCreateCategories}
            onChange={(event) => {
              setAutoCreateCategories(event.currentTarget.checked);
              setPreview(null);
              setConfirming(false);
              setError('');
            }}
            className="h-4 w-4 accent-[#1c4532]"
          />
          <span>Auto-create missing categories from Category slug</span>
        </label>
        <button
          type="button"
          disabled={busy || !file}
          onClick={() => void submitWorkbook('preview')}
          className="mt-4 min-h-10 rounded-lg bg-[#1c4532] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#153526] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#3d7a5c] cursor-pointer"
        >
          {busy ? 'Validating…' : 'Preview and validate'}
        </button>

        {error && (
          <p role="alert" className="mt-4 rounded-lg border border-[#b91c1c]/25 bg-[#fef2f2] p-3 text-[13px] text-[#b91c1c] dark:border-[#f87171]/25 dark:bg-[#2b1a1a] dark:text-[#f87171]">
            {error}
          </p>
        )}
        {result && (
          <div
            role={result.success ? 'status' : 'alert'}
            className={`mt-4 rounded-lg border p-3 text-[13px] ${
              result.success
                ? 'border-[#15803d]/25 bg-[#edf3ef] text-[#1c4532] dark:border-[#4ade80]/25 dark:bg-[#1d2b24] dark:text-[#7bc49f]'
                : 'border-[#b91c1c]/25 bg-[#fef2f2] text-[#b91c1c] dark:border-[#f87171]/25 dark:bg-[#2b1a1a] dark:text-[#f87171]'
            }`}
          >
            {result.success ? 'Imported' : 'Import rolled back'} {result.totalRows} rows: {result.created} created, {result.updated} updated, {result.failedRows} failed.
            {result.success && (result.categoriesCreated ?? 0) > 0 && (
              <span className="mt-1 block text-[12px]">
                Created {result.categoriesCreated} new {result.categoriesCreated === 1 ? 'category' : 'categories'}: {result.createdCategoryNames?.join(', ')}.
              </span>
            )}
            {result.warning && (
              <span className="mt-1.5 block text-[12px] text-[#9a6309] dark:text-[#fbbf24]">
                {result.warning}
              </span>
            )}
          </div>
        )}

        {preview && (
          <div className="mt-5 border-t border-[#e5e5e0] pt-4 dark:border-[#2a2f2c]">
            <h3 className="text-[14px] font-semibold text-[#171916] dark:text-[#f1f2ee]">
              Import preview
            </h3>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-[13px] sm:grid-cols-4">
              <PreviewCount label="Rows" value={preview.totalRows} />
              <PreviewCount label="New" value={preview.newProducts} />
              <PreviewCount label="Updates" value={preview.updatedProducts} />
              <PreviewCount label="Issues" value={preview.conflictingRows + preview.invalidRows} />
            </dl>
            {preview.newCategories?.length > 0 && (
              <p className="mt-3 rounded-lg border border-[#c8a052]/30 bg-[#fbf8f1] p-2.5 text-[12px] text-[#6d521a] dark:border-[#c8a052]/30 dark:bg-[#231f16] dark:text-[#e6c982]">
                Will create {preview.newCategories.length} new {preview.newCategories.length === 1 ? 'category' : 'categories'}:{' '}
                {preview.newCategories.map((category) => category.name).join(', ')}.
              </p>
            )}
            <div className="mt-4 max-h-72 overflow-auto rounded-lg border border-[#e5e5e0] dark:border-[#2a2f2c]">
              <table className="w-full min-w-[500px] text-left text-[13px]">
                <thead className="sticky top-0 border-b border-[#e5e5e0] bg-[#f6f6f4] text-[12px] font-medium text-[#5c615a] dark:border-[#2a2f2c] dark:bg-[#212522] dark:text-[#9aa097]">
                  <tr>
                    <th className="px-3 py-2">Row</th>
                    <th className="px-3 py-2">Product</th>
                    <th className="px-3 py-2">Action</th>
                    <th className="px-3 py-2">Errors</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e5e5e0] dark:divide-[#2a2f2c]">
                  {preview.rows.map((row) => (
                    <tr key={row.rowNumber} className="align-top">
                      <td className="px-3 py-2 font-mono-num text-[#5c615a]">{row.rowNumber}</td>
                      <td className="px-3 py-2">
                        <span className="block font-medium text-[#171916] dark:text-[#f1f2ee]">
                          {row.name || 'Unnamed row'}
                        </span>
                        {row.sku && (
                          <span className="font-mono-num text-[12px] text-[#5c615a]">{row.sku}</span>
                        )}
                      </td>
                      <td className="px-3 py-2 capitalize text-[#171916] dark:text-[#f1f2ee]">
                        {row.action}
                      </td>
                      <td className="px-3 py-2 text-[#b91c1c] dark:text-[#f87171]">
                        {row.errors.join(' ') || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              {confirming ? (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void submitWorkbook('import')}
                    className="min-h-10 rounded-lg bg-[#15803d] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#166534] disabled:opacity-50 cursor-pointer"
                  >
                    {busy ? 'Importing…' : `Confirm import (${preview.totalRows} rows)`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirming(false)}
                    className="min-h-10 rounded-lg border border-[#e5e5e0] px-3 text-[13px] font-medium text-[#171916] dark:border-[#2a2f2c] dark:text-[#f1f2ee] cursor-pointer"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={busy || !preview.ready}
                  onClick={() => setConfirming(true)}
                  className="min-h-10 rounded-lg bg-[#1c4532] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#153526] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#3d7a5c] cursor-pointer"
                >
                  Import all validated rows
                </button>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function PreviewCount({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-[#f6f6f4] p-3 dark:bg-[#212522]">
      <dt className="text-[12px] text-[#5c615a] dark:text-[#9aa097]">{label}</dt>
      <dd className="font-mono-num mt-1 text-[18px] font-semibold text-[#171916] dark:text-[#f1f2ee]">
        {value}
      </dd>
    </div>
  );
}
