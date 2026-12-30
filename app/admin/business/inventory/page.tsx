'use client';

import { useMemo, useState } from 'react';
import { formatINR } from '@/lib/erp/export-excel';
import type { InventoryMovementType } from '@/lib/erp/types';
import { useErpStore } from '@/lib/store/erp-store';
import { useCatalog } from '@/lib/store/use-catalog';
import {
  ErpKpiGrid,
  ErpNotice,
  ErpPageHeader,
  ErpTabs,
  erpBtnPrimary,
  erpBtnSecondary,
  erpInputCls,
  erpLabelCls,
  useMounted,
} from '@/components/erp/ErpUI';

export default function InventoryPage() {
  const mounted = useMounted();
  const { products, loading } = useCatalog();
  const settings = useErpStore((s) => s.settings);
  const productMeta = useErpStore((s) => s.productMeta);
  const movements = useErpStore((s) => s.inventoryMovements);
  const upsertProductMeta = useErpStore((s) => s.upsertProductMeta);
  const adjustStock = useErpStore((s) => s.adjustStock);
  const transferStock = useErpStore((s) => s.transferStock);

  const [tab, setTab] = useState<'stock' | 'low' | 'movements' | 'transfer'>('stock');
  const [search, setSearch] = useState('');
  const [adjProductId, setAdjProductId] = useState('');
  const [adjType, setAdjType] = useState<InventoryMovementType>('adjustment_in');
  const [adjQty, setAdjQty] = useState(1);
  const [adjReason, setAdjReason] = useState('');
  const [trFrom, setTrFrom] = useState('Main Warehouse');
  const [trTo, setTrTo] = useState('Showroom');
  const [trQty, setTrQty] = useState(1);
  const [notice, setNotice] = useState<{ msg: string; tone: 'success' | 'error' } | null>(null);

  const enriched = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .map((p) => {
        const meta = productMeta[p.id];
        const stock = meta?.stock_override !== undefined ? meta.stock_override : p.stock_quantity;
        const cost = meta?.purchase_price ?? 0;
        const min = meta?.min_stock ?? settings.low_stock_threshold;
        const hsn = meta?.hsn_code || '8306';
        const gst = meta?.gst_rate ?? settings.default_gst_rate;
        const location = meta?.location || 'Main Warehouse';
        return {
          ...p,
          erpStock: stock,
          cost,
          min,
          hsn,
          gst,
          location,
          valuation: stock * (cost > 0 ? cost : p.price * 0.6),
        };
      })
      .filter((p) => !q || p.name.toLowerCase().includes(q) || (p.sku || '').toLowerCase().includes(q) || p.hsn.includes(q));
  }, [products, productMeta, settings.low_stock_threshold, settings.default_gst_rate, search]);

  const lowStock = enriched.filter((p) => p.erpStock <= p.min);
  const outOfStock = enriched.filter((p) => p.erpStock <= 0);
  const totalValue = enriched.reduce((s, p) => s + p.valuation, 0);

  const handleAdjust = (e: React.FormEvent) => {
    e.preventDefault();
    const p = enriched.find((x) => x.id === adjProductId);
    if (!p) return;
    const isOut = ['adjustment_out', 'damaged', 'missing', 'purchase_return', 'sale'].includes(adjType);
    const delta = isOut ? -Math.abs(adjQty) : Math.abs(adjQty);
    const res = adjustStock({
      product_id: p.id,
      product_name: p.name,
      current_stock: p.erpStock,
      movement_type: adjType,
      quantity_delta: delta,
      unit_cost: p.cost,
      location: p.location,
      reason: adjReason || adjType.replace('_', ' '),
    });
    if (res.ok) {
      setNotice({ msg: `Updated ${p.name}: new balance is ${res.balance_after}. Movement logged.`, tone: 'success' });
      setAdjReason('');
    } else {
      setNotice({ msg: res.error || 'Adjustment failed.', tone: 'error' });
    }
  };

  const handleTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    const p = enriched.find((x) => x.id === adjProductId);
    if (!p) return;
    const res = transferStock({
      product_id: p.id,
      product_name: p.name,
      current_stock: p.erpStock,
      quantity: trQty,
      from_location: trFrom,
      to_location: trTo,
    });
    setNotice({
      msg: res.ok ? `Transferred ${trQty} of ${p.name} from ${trFrom} to ${trTo}.` : res.error || 'Transfer failed.',
      tone: res.ok ? 'success' : 'error',
    });
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
      <ErpPageHeader
        title="Inventory & Stock Management"
        description="Unified stock synced with the Remedy Nation catalog, purchases, and invoices. Every change creates an audit movement record."
      />

      <ErpNotice message={notice?.msg ?? null} tone={notice?.tone} onClose={() => setNotice(null)} />

      <ErpKpiGrid
        cols={4}
        items={[
          { label: 'Total products', value: loading ? '—' : String(enriched.length) },
          { label: 'Stock valuation', value: loading ? '—' : formatINR(totalValue, 0), meta: `Method: ${settings.inventory_valuation_method.replace('_', ' ')}` },
          { label: 'Low-stock alerts', value: loading ? '—' : String(lowStock.length), tone: lowStock.length > 0 ? 'warn' : 'positive' },
          { label: 'Out of stock', value: loading ? '—' : String(outOfStock.length), tone: outOfStock.length > 0 ? 'danger' : 'positive' },
        ]}
      />

      {/* Quick Adjustment Bar */}
      <form onSubmit={handleAdjust} className="mt-5 grid grid-cols-1 gap-3 rounded-xl border border-[#e5e5e0] bg-white p-4 dark:border-[#2a2f2c] dark:bg-[#181b19] sm:grid-cols-6">
        <div className="sm:col-span-2">
          <label className={erpLabelCls}>Product</label>
          <select required value={adjProductId} onChange={(e) => setAdjProductId(e.target.value)} className={erpInputCls}>
            <option value="">Select product…</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
        <div>
          <label className={erpLabelCls}>Operation</label>
          <select value={adjType} onChange={(e) => setAdjType(e.target.value as InventoryMovementType)} className={erpInputCls}>
            <option value="adjustment_in">Add stock</option>
            <option value="adjustment_out">Reduce stock</option>
            <option value="damaged">Damaged stock</option>
            <option value="missing">Missing stock</option>
            <option value="opening">Opening stock</option>
          </select>
        </div>
        <div>
          <label className={erpLabelCls}>Qty</label>
          <input type="number" min="1" step="any" required value={adjQty} onChange={(e) => setAdjQty(Number(e.target.value))} className={`${erpInputCls} font-mono-num`} />
        </div>
        <div>
          <label className={erpLabelCls}>Reason</label>
          <input value={adjReason} onChange={(e) => setAdjReason(e.target.value)} placeholder="Count / note" className={erpInputCls} />
        </div>
        <div className="flex items-end">
          <button type="submit" className={`${erpBtnPrimary} w-full`}>Apply</button>
        </div>
      </form>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <ErpTabs
          active={tab}
          onChange={setTab}
          tabs={[
            { id: 'stock', label: 'Current stock', count: enriched.length },
            { id: 'low', label: 'Low / Out of stock', count: lowStock.length },
            { id: 'movements', label: 'Movement history', count: movements.length },
            { id: 'transfer', label: 'Location transfer' },
          ]}
        />
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search product, SKU, HSN…" className={`${erpInputCls} max-w-xs`} />
      </div>

      <section className="mt-4 overflow-hidden rounded-xl border border-[#e5e5e0] bg-white dark:border-[#2a2f2c] dark:bg-[#181b19]">
        {(tab === 'stock' || tab === 'low') && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#e5e5e0] text-[12px] font-medium text-[#5c615a] dark:border-[#2a2f2c]">
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">HSN</th>
                  <th className="px-4 py-3">GST %</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3 text-right">Cost</th>
                  <th className="px-4 py-3 text-right">Sell Price</th>
                  <th className="px-4 py-3 text-right">Stock</th>
                  <th className="px-4 py-3 text-right">Valuation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e5e0] dark:divide-[#2a2f2c]">
                {(tab === 'low' ? lowStock : enriched).map((p) => (
                  <tr key={p.id} className="hover:bg-[#f6f6f4] dark:hover:bg-[#212522]">
                    <td className="px-4 py-3 font-medium">
                      <p className="max-w-[260px] truncate">{p.name}</p>
                      <p className="font-mono-num text-[11px] text-[#5c615a]">{p.sku || 'No SKU'}</p>
                    </td>
                    <td className="px-4 py-3">
                      <input
                        defaultValue={p.hsn}
                        onBlur={(e) => {
                          const existing = productMeta[p.id];
                          upsertProductMeta({
                            product_id: p.id,
                            barcode: existing?.barcode || '',
                            hsn_code: e.target.value.trim(),
                            purchase_price: existing?.purchase_price ?? p.cost,
                            mrp: existing?.mrp ?? p.price,
                            gst_rate: existing?.gst_rate ?? p.gst,
                            tax_supply_type: existing?.tax_supply_type || 'taxable',
                            unit: existing?.unit || 'PCS',
                            opening_stock: existing?.opening_stock ?? p.stock_quantity,
                            min_stock: existing?.min_stock ?? p.min,
                            max_stock: existing?.max_stock ?? 500,
                            default_supplier_id: existing?.default_supplier_id || '',
                            location: existing?.location || p.location,
                            stock_override: existing?.stock_override,
                          });
                        }}
                        className="w-20 rounded border border-[#e5e5e0] bg-transparent px-1.5 py-0.5 font-mono-num text-[12px] dark:border-[#2a2f2c]"
                      />
                    </td>
                    <td className="px-4 py-3 font-mono-num">{p.gst}%</td>
                    <td className="px-4 py-3 text-[#5c615a]">{p.location}</td>
                    <td className="px-4 py-3 text-right font-mono-num">{p.cost > 0 ? formatINR(p.cost, 0) : '—'}</td>
                    <td className="px-4 py-3 text-right font-mono-num">{formatINR(p.price, 0)}</td>
                    <td className={`px-4 py-3 text-right font-mono-num font-semibold ${p.erpStock <= 0 ? 'text-[#b91c1c]' : p.erpStock <= p.min ? 'text-[#b45309]' : ''}`}>
                      {p.erpStock}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num">{formatINR(p.valuation, 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'movements' && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-[#e5e5e0] text-[#5c615a] dark:border-[#2a2f2c]">
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3 text-right">Delta</th>
                  <th className="px-4 py-3 text-right">Balance</th>
                  <th className="px-4 py-3">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e5e0] dark:divide-[#2a2f2c]">
                {mounted && movements.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-2.5 font-mono-num text-[#5c615a]">{new Date(m.created_at).toLocaleString('en-IN')}</td>
                    <td className="px-4 py-2.5 font-medium">{m.product_name}</td>
                    <td className="px-4 py-2.5 capitalize">{m.movement_type.replace('_', ' ')}</td>
                    <td className="px-4 py-2.5 font-mono-num text-[11px]">{m.source_ref}</td>
                    <td className={`px-4 py-2.5 text-right font-mono-num font-semibold ${m.quantity_delta >= 0 ? 'text-[#15803d]' : 'text-[#b91c1c]'}`}>
                      {m.quantity_delta > 0 ? `+${m.quantity_delta}` : m.quantity_delta}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num">{m.balance_after}</td>
                    <td className="px-4 py-2.5 text-[#5c615a]">{m.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {movements.length === 0 && <p className="p-8 text-center text-[13px] text-[#5c615a]">No stock movements logged yet.</p>}
          </div>
        )}

        {tab === 'transfer' && (
          <form onSubmit={handleTransfer} className="grid grid-cols-1 gap-4 p-6 sm:grid-cols-5">
            <div className="sm:col-span-2">
              <label className={erpLabelCls}>Product</label>
              <select required value={adjProductId} onChange={(e) => setAdjProductId(e.target.value)} className={erpInputCls}>
                <option value="">Select product…</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div><label className={erpLabelCls}>From location</label><input value={trFrom} onChange={(e) => setTrFrom(e.target.value)} className={erpInputCls} /></div>
            <div><label className={erpLabelCls}>To location</label><input value={trTo} onChange={(e) => setTrTo(e.target.value)} className={erpInputCls} /></div>
            <div className="flex items-end gap-2">
              <input type="number" min="1" value={trQty} onChange={(e) => setTrQty(Number(e.target.value))} className={`${erpInputCls} w-20 font-mono-num`} />
              <button type="submit" className={erpBtnSecondary}>Transfer</button>
            </div>
          </form>
        )}
      </section>
    </main>
  );
}
