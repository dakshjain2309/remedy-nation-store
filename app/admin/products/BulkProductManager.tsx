'use client';

import { useState } from 'react';
import type { ImportPreview } from '@/lib/admin/bulk-products';

type ImportResult = {
  success: boolean;
  totalRows: number;
  created: number;
  updated: number;
  failedRows: number;
};

export default function BulkProductManager() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');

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
    try {
      const body = new FormData();
      body.set('mode', mode);
      body.set('file', file);
      const response = await fetch('/api/admin/products/bulk', { method: 'POST', body });
      const data: {
        error?: string;
        preview?: ImportPreview;
        success?: boolean;
        totalRows?: number;
        created?: number;
        updated?: number;
        failedRows?: number;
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
          failedRows: data.failedRows ?? 0,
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
      <section className="rounded-xl border border-gray-200 bg-white p-5">
        <h2 className="text-lg font-semibold text-gray-900">Download Excel files</h2>
        <p className="mt-2 text-sm text-gray-600">
          The template includes the supported product fields. Export keeps existing images and variants in the workbook.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => window.open('/api/admin/products/bulk?download=template', '_self')}
            className="inline-flex min-h-11 items-center rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50"
          >
            Download .xlsx template
          </button>
        </div>

        <div className="mt-6 border-t border-gray-100 pt-5">
          <h3 className="font-medium text-gray-900">Export products</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto]">
            <label className="text-sm font-medium text-gray-700">
              Filter by name, SKU, or slug
              <input
                type="search"
                value={search}
                maxLength={100}
                onChange={(event) => setSearch(event.currentTarget.value)}
                className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3 font-normal"
              />
            </label>
            <label className="text-sm font-medium text-gray-700">
              Product status
              <select
                value={status}
                onChange={(event) => setStatus(event.currentTarget.value)}
                className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3"
              >
                <option value="all">All products</option>
                <option value="active">Active</option>
                <option value="hidden">Hidden</option>
              </select>
            </label>
          </div>
          <button
            type="button"
            onClick={() => window.open(`/api/admin/products/bulk?${exportParams.toString()}`, '_self')}
            className="mt-3 inline-flex min-h-11 items-center rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-700"
          >
            Export filtered products
          </button>
        </div>
      </section>

      <section className="rounded-xl border border-gray-200 bg-white p-5">
        <h2 className="text-lg font-semibold text-gray-900">Import products</h2>
        <p className="mt-2 text-sm text-gray-600">
          Upload an .xlsx workbook up to 5 MB. Blank cells on matching products preserve existing values.
          Invalid or conflicting rows block the complete import.
        </p>
        <label className="mt-4 block text-sm font-medium text-gray-700">
          Product workbook
          <input
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(event) => {
              setFile(event.currentTarget.files?.[0] ?? null);
              setPreview(null);
              setResult(null);
              setError('');
            }}
            className="mt-1 block min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
          />
        </label>
        <button
          type="button"
          disabled={busy || !file}
          onClick={() => void submitWorkbook('preview')}
          className="mt-4 min-h-11 rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? 'Validating…' : 'Preview and validate'}
        </button>

        {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {result && (
          <div
            role={result.success ? 'status' : 'alert'}
            className={`mt-4 rounded-lg p-3 text-sm ${result.success ? 'bg-green-50 text-green-900' : 'bg-red-50 text-red-800'}`}
          >
            {result.success ? 'Imported' : 'Import rolled back'} {result.totalRows} rows: {result.created} created, {result.updated} updated, {result.failedRows} failed.
          </div>
        )}

        {preview && (
          <div className="mt-5 border-t border-gray-100 pt-4">
            <h3 className="font-medium text-gray-900">Import preview</h3>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <PreviewCount label="Rows" value={preview.totalRows} />
              <PreviewCount label="New" value={preview.newProducts} />
              <PreviewCount label="Updates" value={preview.updatedProducts} />
              <PreviewCount label="Conflicts / invalid" value={preview.conflictingRows + preview.invalidRows} />
            </dl>
            <div className="mt-4 max-h-72 overflow-auto rounded-lg border border-gray-200">
              <table className="w-full min-w-[500px] text-left text-sm">
                <thead className="sticky top-0 bg-gray-50 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-3 py-2">Row</th>
                    <th className="px-3 py-2">Product</th>
                    <th className="px-3 py-2">Action</th>
                    <th className="px-3 py-2">Errors</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map((row) => (
                    <tr key={row.rowNumber} className="border-t border-gray-100 align-top">
                      <td className="px-3 py-2">{row.rowNumber}</td>
                      <td className="px-3 py-2">
                        <span className="block font-medium text-gray-900">{row.name || 'Unnamed row'}</span>
                        {row.sku && <span className="text-xs text-gray-500">{row.sku}</span>}
                      </td>
                      <td className="px-3 py-2 capitalize">{row.action}</td>
                      <td className="px-3 py-2 text-red-700">{row.errors.join(' ') || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              type="button"
              disabled={busy || !preview.ready}
              onClick={() => {
                if (window.confirm(
                  `Apply ${preview.totalRows} validated product rows? This operation is atomic; if any row fails, no rows will be imported.`
                )) void submitWorkbook('import');
              }}
              className="mt-4 min-h-11 rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? 'Importing…' : 'Import all validated rows'}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

function PreviewCount({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-gray-50 p-3">
      <dt className="text-xs text-gray-600">{label}</dt>
      <dd className="mt-1 text-lg font-semibold text-gray-900">{value}</dd>
    </div>
  );
}
