'use client';

import { useMemo, useState } from 'react';
import { calculateDocumentTotals, determineSupplyType, validateGSTIN } from '@/lib/erp/gst';
import { GST_RATE_OPTIONS, INDIAN_STATES, UNIT_OPTIONS } from '@/lib/erp/indian-states';
import { formatINR } from '@/lib/erp/export-excel';
import { toIsoDate } from '@/lib/erp/numbering';
import {
  DOCUMENT_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
  type ErpDocument,
  type ErpDocumentType,
  type ErpLineItemInput,
  type ErpPaymentMethod,
} from '@/lib/erp/types';
import { useErpStore } from '@/lib/store/erp-store';
import type { Product } from '@/types';
import { erpBtnPrimary, erpBtnSecondary, erpInputCls, erpLabelCls } from './ErpUI';

function newBlankLine(defaultRate: number): ErpLineItemInput {
  return {
    id: `ln-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: '',
    description: '',
    hsn_sac: '',
    quantity: 1,
    unit: 'PCS',
    unit_price: 0,
    discount_percent: 0,
    gst_rate: defaultRate,
    supply_tax_category: 'taxable',
  };
}

export default function DocumentEditor({
  defaultType = 'tax_invoice',
  allowedTypes,
  catalogProducts,
  onCreated,
  onCancel,
}: {
  defaultType?: ErpDocumentType;
  allowedTypes?: ErpDocumentType[];
  catalogProducts: Product[];
  onCreated: (doc: ErpDocument) => void;
  onCancel: () => void;
}) {
  const settings = useErpStore((s) => s.settings);
  const customers = useErpStore((s) => s.customers);
  const productMeta = useErpStore((s) => s.productMeta);
  const addCustomer = useErpStore((s) => s.addCustomer);
  const createDocument = useErpStore((s) => s.createDocument);

  const [docType, setDocType] = useState<ErpDocumentType>(defaultType);
  const [issueDate, setIssueDate] = useState(toIsoDate(new Date()));
  const [sourceChannel, setSourceChannel] = useState<ErpDocument['source_channel']>('offline');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [partyName, setPartyName] = useState('');
  const [partyBusinessName, setPartyBusinessName] = useState('');
  const [partyGstin, setPartyGstin] = useState('');
  const [partyPhone, setPartyPhone] = useState('');
  const [partyEmail, setPartyEmail] = useState('');
  const [billingAddress, setBillingAddress] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [posCode, setPosCode] = useState(settings.state_code);
  const [isExport, setIsExport] = useState(false);
  const [isTaxInclusive, setIsTaxInclusive] = useState(settings.default_tax_inclusive);
  const [saveNewCustomer, setSaveNewCustomer] = useState(true);
  const [items, setItems] = useState<ErpLineItemInput[]>([newBlankLine(settings.default_gst_rate)]);
  const [invDiscountPct, setInvDiscountPct] = useState(0);
  const [shippingCharge, setShippingCharge] = useState(0);
  const [shippingGstRate, setShippingGstRate] = useState(0);
  const [additionalCharges, setAdditionalCharges] = useState(0);
  const [markPaid, setMarkPaid] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<ErpPaymentMethod>('upi');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  const gstinCheck = useMemo(
    () => (partyGstin.trim() ? validateGSTIN(partyGstin) : null),
    [partyGstin]
  );

  const supplyType = determineSupplyType({
    sellerStateCode: settings.state_code,
    placeOfSupplyCode: posCode,
    isExport,
  });

  const calc = useMemo(
    () =>
      calculateDocumentTotals({
        items,
        supplyType,
        isTaxInclusive,
        isBillOfSupply: docType === 'bill_of_supply',
        invoiceDiscountPercent: invDiscountPct,
        shippingCharge,
        shippingGstRate,
        additionalCharges,
        roundOffEnabled: settings.round_off_enabled,
      }),
    [items, supplyType, isTaxInclusive, docType, invDiscountPct, shippingCharge, shippingGstRate, additionalCharges, settings.round_off_enabled]
  );

  const handleSelectCustomer = (id: string) => {
    setSelectedCustomerId(id);
    const c = customers.find((x) => x.id === id);
    if (!c) return;
    setPartyName(c.name);
    setPartyBusinessName(c.business_name);
    setPartyGstin(c.gstin);
    setPartyPhone(c.phone);
    setPartyEmail(c.email);
    setBillingAddress(c.billing_address);
    setShippingAddress(c.shipping_address || c.billing_address);
    setPosCode(c.state_code || settings.state_code);
  };

  const handlePickProduct = (lineId: string, productId: string) => {
    const prod = catalogProducts.find((p) => p.id === productId);
    if (!prod) return;
    const meta = productMeta[prod.id];
    setItems((prev) =>
      prev.map((ln) =>
        ln.id === lineId
          ? {
              ...ln,
              product_id: prod.id,
              name: prod.name,
              hsn_sac: meta?.hsn_code || '8306',
              unit: meta?.unit || 'PCS',
              unit_price: prod.price,
              unit_cost: meta?.purchase_price || 0,
              gst_rate: meta?.gst_rate ?? settings.default_gst_rate,
              supply_tax_category: meta?.tax_supply_type || 'taxable',
            }
          : ln
      )
    );
  };

  const updateLine = (lineId: string, patch: Partial<ErpLineItemInput>) => {
    setItems((prev) => prev.map((ln) => (ln.id === lineId ? { ...ln, ...patch } : ln)));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!partyName.trim()) {
      setError('Customer / party name is required.');
      return;
    }
    const validItems = items.filter((i) => i.name.trim() && i.quantity > 0);
    if (validItems.length === 0) {
      setError('Add at least one line item with a name and positive quantity.');
      return;
    }

    let customerId = selectedCustomerId || undefined;
    if (!customerId && saveNewCustomer) {
      const stateInfo = INDIAN_STATES.find((s) => s.code === posCode);
      const created = addCustomer({
        name: partyName.trim(),
        business_name: partyBusinessName.trim(),
        gstin: partyGstin.trim().toUpperCase(),
        customer_type: isExport ? 'export' : partyGstin.trim() ? 'b2b' : 'b2c',
        phone: partyPhone.trim(),
        email: partyEmail.trim(),
        billing_address: billingAddress.trim(),
        shipping_address: shippingAddress.trim() || billingAddress.trim(),
        state: stateInfo?.name || settings.state,
        state_code: posCode,
        pin_code: '',
        opening_balance: 0,
      });
      customerId = created.id;
    }

    const result = createDocument({
      doc_type: docType,
      issue_date: issueDate,
      source_channel: sourceChannel,
      customer_id: customerId,
      party_name: partyName,
      party_business_name: partyBusinessName,
      party_gstin: partyGstin,
      party_billing_address: billingAddress,
      party_shipping_address: shippingAddress,
      party_phone: partyPhone,
      party_email: partyEmail,
      place_of_supply_code: posCode,
      is_export: isExport,
      is_tax_inclusive: isTaxInclusive,
      items: validItems,
      invoice_discount_percent: invDiscountPct,
      shipping_charge: shippingCharge,
      shipping_gst_rate: shippingGstRate,
      additional_charges: additionalCharges,
      mark_paid: markPaid,
      payment_method: paymentMethod,
      notes,
      catalogProducts,
    });

    if (!result.ok || !result.doc) {
      setError(result.error || 'Could not create document.');
      return;
    }
    onCreated(result.doc);
  };

  const docTypeOptions = allowedTypes || (Object.keys(DOCUMENT_TYPE_LABELS) as ErpDocumentType[]);
  const isFinancialSale = docType === 'tax_invoice' || docType === 'bill_of_supply';

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-6 rounded-xl border border-[#e5e5e0] bg-white p-5 dark:border-[#2a2f2c] dark:bg-[#181b19] sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e5e5e0] pb-4 dark:border-[#2a2f2c]">
        <h2 className="text-[17px] font-semibold text-[#171916] dark:text-[#f1f2ee]">
          Create {DOCUMENT_TYPE_LABELS[docType]}
        </h2>
        <button type="button" onClick={onCancel} className={erpBtnSecondary}>
          Cancel
        </button>
      </div>

      {error && (
        <div className="mt-4 rounded-lg border border-[#b91c1c]/30 bg-[#fef2f2] px-4 py-2.5 text-[13px] text-[#7f1d1d] dark:bg-[#2a1414] dark:text-[#fca5a5]">
          {error}
        </div>
      )}

      {/* Document Meta */}
      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className={erpLabelCls}>Document type</label>
          <select value={docType} onChange={(e) => setDocType(e.target.value as ErpDocumentType)} className={erpInputCls}>
            {docTypeOptions.map((t) => (
              <option key={t} value={t}>
                {DOCUMENT_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={erpLabelCls}>Issue date</label>
          <input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} className={erpInputCls} />
        </div>
        <div>
          <label className={erpLabelCls}>Place of supply (State)</label>
          <select value={posCode} onChange={(e) => setPosCode(e.target.value)} className={erpInputCls}>
            {INDIAN_STATES.map((s) => (
              <option key={s.code} value={s.code}>
                {s.code} — {s.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={erpLabelCls}>Sale channel</label>
          <select
            value={sourceChannel}
            onChange={(e) => setSourceChannel(e.target.value as ErpDocument['source_channel'])}
            className={erpInputCls}
          >
            <option value="offline">Offline / Counter</option>
            <option value="cash">Cash Sale</option>
            <option value="credit">Credit Sale</option>
            <option value="ecommerce">Ecommerce</option>
          </select>
        </div>
      </div>

      {/* Buyer Details */}
      <div className="mt-5 border-t border-[#e5e5e0] pt-5 dark:border-[#2a2f2c]">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <h3 className="text-[14px] font-semibold text-[#171916] dark:text-[#f1f2ee]">
            Buyer / Party details
          </h3>
          {customers.length > 0 && (
            <select
              value={selectedCustomerId}
              onChange={(e) => handleSelectCustomer(e.target.value)}
              className="min-h-8 rounded-lg border border-[#e5e5e0] bg-white px-2.5 text-[12px] text-[#171916] dark:border-[#2a2f2c] dark:bg-[#111312] dark:text-[#f1f2ee]"
            >
              <option value="">Select existing customer…</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.business_name ? `${c.business_name} (${c.name})` : c.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className={erpLabelCls}>Customer name *</label>
            <input type="text" required value={partyName} onChange={(e) => setPartyName(e.target.value)} className={erpInputCls} placeholder="e.g. Rajesh Sharma" />
          </div>
          <div>
            <label className={erpLabelCls}>Business name</label>
            <input type="text" value={partyBusinessName} onChange={(e) => setPartyBusinessName(e.target.value)} className={erpInputCls} />
          </div>
          <div>
            <label className={erpLabelCls}>GSTIN (optional)</label>
            <input
              type="text"
              maxLength={15}
              value={partyGstin}
              onChange={(e) => setPartyGstin(e.target.value.toUpperCase())}
              className={`${erpInputCls} font-mono-num`}
              placeholder="07ABCDE1234F1Z5"
            />
            {gstinCheck && (
              <p className={`mt-1 text-[11px] ${gstinCheck.valid ? 'text-[#15803d] dark:text-[#4ade80]' : 'text-[#b91c1c] dark:text-[#f87171]'}`}>
                {gstinCheck.valid ? `Valid format/checksum · ${gstinCheck.stateName}` : gstinCheck.errors[0]}
              </p>
            )}
          </div>
          <div>
            <label className={erpLabelCls}>Phone</label>
            <input type="text" value={partyPhone} onChange={(e) => setPartyPhone(e.target.value)} className={erpInputCls} />
          </div>
          <div>
            <label className={erpLabelCls}>Email</label>
            <input type="email" value={partyEmail} onChange={(e) => setPartyEmail(e.target.value)} className={erpInputCls} />
          </div>
          <div className="flex items-end gap-4 pb-1.5 text-[13px]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={isTaxInclusive} onChange={(e) => setIsTaxInclusive(e.target.checked)} />
              <span>GST-inclusive prices</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={isExport} onChange={(e) => setIsExport(e.target.checked)} />
              <span>Export</span>
            </label>
          </div>
          <div>
            <label className={erpLabelCls}>Billing address</label>
            <input type="text" value={billingAddress} onChange={(e) => setBillingAddress(e.target.value)} className={erpInputCls} />
          </div>
          <div>
            <label className={erpLabelCls}>Shipping address</label>
            <input type="text" value={shippingAddress} onChange={(e) => setShippingAddress(e.target.value)} className={erpInputCls} placeholder="Same as billing if blank" />
          </div>
          {!selectedCustomerId && (
            <div className="flex items-end pb-1.5 text-[13px]">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={saveNewCustomer} onChange={(e) => setSaveNewCustomer(e.target.checked)} />
                <span>Save as new customer</span>
              </label>
            </div>
          )}
        </div>
      </div>

      {/* Items */}
      <div className="mt-6 border-t border-[#e5e5e0] pt-5 dark:border-[#2a2f2c]">
        <div className="flex items-center justify-between gap-3 mb-3">
          <h3 className="text-[14px] font-semibold text-[#171916] dark:text-[#f1f2ee]">
            Line items ({supplyType === 'intra_state' ? 'CGST + SGST' : supplyType === 'export' ? 'Export' : 'IGST'})
          </h3>
          <button
            type="button"
            onClick={() => setItems((prev) => [...prev, newBlankLine(settings.default_gst_rate)])}
            className={erpBtnSecondary}
          >
            + Add item
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-[#e5e5e0] text-[#5c615a] dark:border-[#2a2f2c] dark:text-[#9aa097]">
                <th className="py-2 pr-2 w-48">Catalog product</th>
                <th className="py-2 pr-2">Item name</th>
                <th className="py-2 pr-2 w-24">HSN/SAC</th>
                <th className="py-2 pr-2 w-20 text-right">Qty</th>
                <th className="py-2 pr-2 w-20">Unit</th>
                <th className="py-2 pr-2 w-24 text-right">Price</th>
                <th className="py-2 pr-2 w-20 text-right">Disc %</th>
                <th className="py-2 pr-2 w-20">GST %</th>
                <th className="py-2 pr-2 w-24 text-right">Line Total</th>
                <th className="py-2 w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5e5e0] dark:divide-[#2a2f2c]">
              {items.map((ln, idx) => {
                const cLine = calc.items[idx];
                return (
                  <tr key={ln.id}>
                    <td className="py-2 pr-2">
                      <select
                        value={ln.product_id || ''}
                        onChange={(e) => handlePickProduct(ln.id, e.target.value)}
                        className={erpInputCls}
                      >
                        <option value="">Custom item…</option>
                        {catalogProducts.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name.slice(0, 38)}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2 pr-2">
                      <input type="text" value={ln.name} onChange={(e) => updateLine(ln.id, { name: e.target.value })} className={erpInputCls} placeholder="Product / service" />
                    </td>
                    <td className="py-2 pr-2">
                      <input type="text" value={ln.hsn_sac} onChange={(e) => updateLine(ln.id, { hsn_sac: e.target.value })} className={`${erpInputCls} font-mono-num`} placeholder="8306" />
                    </td>
                    <td className="py-2 pr-2">
                      <input type="number" min="0.001" step="any" value={ln.quantity} onChange={(e) => updateLine(ln.id, { quantity: Number(e.target.value) })} className={`${erpInputCls} font-mono-num text-right`} />
                    </td>
                    <td className="py-2 pr-2">
                      <select value={ln.unit} onChange={(e) => updateLine(ln.id, { unit: e.target.value })} className={erpInputCls}>
                        {UNIT_OPTIONS.map((u) => (
                          <option key={u} value={u}>{u}</option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2 pr-2">
                      <input type="number" min="0" step="0.01" value={ln.unit_price} onChange={(e) => updateLine(ln.id, { unit_price: Number(e.target.value) })} className={`${erpInputCls} font-mono-num text-right`} />
                    </td>
                    <td className="py-2 pr-2">
                      <input type="number" min="0" max="100" step="0.1" value={ln.discount_percent} onChange={(e) => updateLine(ln.id, { discount_percent: Number(e.target.value) })} className={`${erpInputCls} font-mono-num text-right`} />
                    </td>
                    <td className="py-2 pr-2">
                      <select
                        value={ln.gst_rate}
                        disabled={docType === 'bill_of_supply'}
                        onChange={(e) => updateLine(ln.id, { gst_rate: Number(e.target.value) })}
                        className={`${erpInputCls} font-mono-num`}
                      >
                        {GST_RATE_OPTIONS.map((r) => (
                          <option key={r} value={r}>{r}%</option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2 pr-2 text-right font-mono-num font-semibold text-[#171916] dark:text-[#f1f2ee]">
                      {formatINR(cLine?.line_total ?? 0)}
                    </td>
                    <td className="py-2 text-right">
                      {items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setItems((prev) => prev.filter((x) => x.id !== ln.id))}
                          className="text-[#b91c1c] hover:underline text-[12px] cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Totals & Payment */}
      <div className="mt-6 grid grid-cols-1 gap-6 border-t border-[#e5e5e0] pt-5 dark:border-[#2a2f2c] lg:grid-cols-2">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className={erpLabelCls}>Invoice disc. %</label>
              <input type="number" min="0" max="100" step="0.1" value={invDiscountPct} onChange={(e) => setInvDiscountPct(Number(e.target.value))} className={`${erpInputCls} font-mono-num`} />
            </div>
            <div>
              <label className={erpLabelCls}>Shipping (₹)</label>
              <input type="number" min="0" step="0.01" value={shippingCharge} onChange={(e) => setShippingCharge(Number(e.target.value))} className={`${erpInputCls} font-mono-num`} />
            </div>
            <div>
              <label className={erpLabelCls}>Ship GST %</label>
              <select value={shippingGstRate} onChange={(e) => setShippingGstRate(Number(e.target.value))} className={erpInputCls}>
                {GST_RATE_OPTIONS.map((r) => (
                  <option key={r} value={r}>{r}%</option>
                ))}
              </select>
            </div>
            <div>
              <label className={erpLabelCls}>Other (₹)</label>
              <input type="number" min="0" step="0.01" value={additionalCharges} onChange={(e) => setAdditionalCharges(Number(e.target.value))} className={`${erpInputCls} font-mono-num`} />
            </div>
          </div>

          {isFinancialSale && (
            <div className="flex flex-wrap items-center gap-4 rounded-lg border border-[#e5e5e0] bg-[#fafaf8] px-4 py-3 dark:border-[#2a2f2c] dark:bg-[#111312]">
              <label className="inline-flex items-center gap-2 text-[13px] font-medium cursor-pointer">
                <input type="checkbox" checked={markPaid} onChange={(e) => setMarkPaid(e.target.checked)} />
                <span>Mark paid immediately</span>
              </label>
              {markPaid && (
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as ErpPaymentMethod)}
                  className="min-h-8 rounded-lg border border-[#e5e5e0] bg-white px-2.5 text-[13px] dark:border-[#2a2f2c] dark:bg-[#181b19]"
                >
                  {(Object.keys(PAYMENT_METHOD_LABELS) as ErpPaymentMethod[]).map((m) => (
                    <option key={m} value={m}>{PAYMENT_METHOD_LABELS[m]}</option>
                  ))}
                </select>
              )}
            </div>
          )}

          <div>
            <label className={erpLabelCls}>Notes</label>
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={erpInputCls} placeholder="Delivery instructions or reference details" />
          </div>
        </div>

        <div className="space-y-1.5 rounded-xl border border-[#e5e5e0] bg-[#fafaf8] p-4 text-[13px] dark:border-[#2a2f2c] dark:bg-[#111312]">
          <Row label="Subtotal" value={formatINR(calc.subtotal)} />
          <Row label="Taxable Value" value={formatINR(calc.taxable_value)} />
          {supplyType === 'intra_state' ? (
            <>
              <Row label="CGST" value={formatINR(calc.cgst_total)} />
              <Row label="SGST" value={formatINR(calc.sgst_total)} />
            </>
          ) : (
            <Row label="IGST" value={formatINR(calc.igst_total)} />
          )}
          {calc.shipping_charge > 0 && <Row label="Shipping" value={formatINR(calc.shipping_charge)} />}
          {calc.round_off !== 0 && <Row label="Round off" value={formatINR(calc.round_off)} />}
          <div className="flex items-center justify-between border-t border-[#d9dbd4] pt-2 text-[17px] font-bold text-[#171916] dark:border-[#2a2f2c] dark:text-[#f1f2ee]">
            <span>Grand Total</span>
            <span className="font-mono-num">{formatINR(calc.grand_total)}</span>
          </div>
          <p className="text-[11.5px] text-[#5c615a] dark:text-[#9aa097]">{calc.amount_in_words}</p>
        </div>
      </div>

      <div className="mt-5 flex justify-end gap-3">
        <button type="button" onClick={onCancel} className={erpBtnSecondary}>
          Cancel
        </button>
        <button type="submit" className={erpBtnPrimary}>
          Issue {DOCUMENT_TYPE_LABELS[docType]}
        </button>
      </div>
    </form>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-[#5c615a] dark:text-[#9aa097]">
      <span>{label}</span>
      <span className="font-mono-num font-medium text-[#171916] dark:text-[#f1f2ee]">{value}</span>
    </div>
  );
}
