'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { amountToIndianWords, calculateDocumentTotals } from '@/lib/erp/gst';
import { formatINR } from '@/lib/erp/export-excel';
import {
  DOCUMENT_TYPE_LABELS,
  type ErpBusinessSettings,
  type ErpDocument,
} from '@/lib/erp/types';
import { erpBtnPrimary, erpBtnSecondary } from './ErpUI';

export default function PrintableDocumentModal({
  document: doc,
  settings,
  onClose,
}: {
  document: ErpDocument;
  settings: ErpBusinessSettings;
  onClose: () => void;
}) {
  const [qrState, setQrState] = useState<{ uri: string; dataUrl: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const summary = calculateDocumentTotals({
    items: doc.items,
    supplyType: doc.supply_type,
    isTaxInclusive: false,
    isBillOfSupply: doc.doc_type === 'bill_of_supply',
    roundOffEnabled: false,
  });

  const upi = settings.upi_id.trim();
  const upiUri =
    upi && doc.balance_due > 0
      ? `upi://pay?pa=${encodeURIComponent(upi)}&pn=${encodeURIComponent(
          settings.business_name
        )}&am=${doc.balance_due.toFixed(2)}&cu=INR&tn=${encodeURIComponent(doc.doc_number)}`
      : '';
  const qrDataUrl = upiUri && qrState?.uri === upiUri ? qrState.dataUrl : '';

  useEffect(() => {
    if (!upiUri) return;
    let active = true;

    QRCode.toDataURL(upiUri, { width: 140, margin: 1 })
      .then((url) => {
        if (active) setQrState({ uri: upiUri, dataUrl: url });
      })
      .catch(() => {
        if (active) setQrState(null);
      });

    return () => {
      active = false;
    };
  }, [upiUri]);

  const shareText = `${DOCUMENT_TYPE_LABELS[doc.doc_type]} ${doc.doc_number}\nParty: ${
    doc.party_business_name || doc.party_name
  }\nDate: ${doc.issue_date}\nTotal: ${formatINR(doc.grand_total)}\nBalance Due: ${formatINR(
    doc.balance_due
  )}`;

  const handleShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${DOCUMENT_TYPE_LABELS[doc.doc_type]} ${doc.doc_number}`,
          text: shareText,
        });
        return;
      }
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore canceled share
    }
  };

  const mailtoHref = `mailto:${encodeURIComponent(doc.party_email || '')}?subject=${encodeURIComponent(
    `${DOCUMENT_TYPE_LABELS[doc.doc_type]} ${doc.doc_number} - ${settings.business_name}`
  )}&body=${encodeURIComponent(shareText)}`;

  const isIntra = doc.supply_type === 'intra_state';

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 p-4 print:static print:bg-white print:p-0">
      <div className="mx-auto max-w-4xl">
        {/* Action bar (hidden when printing) */}
        <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e5e5e0] bg-white px-4 py-3 dark:border-[#2a2f2c] dark:bg-[#181b19]">
          <p className="text-[14px] font-semibold text-[#171916] dark:text-[#f1f2ee]">
            {DOCUMENT_TYPE_LABELS[doc.doc_type]} · <span className="font-mono-num">{doc.doc_number}</span>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => window.print()} className={erpBtnPrimary}>
              Print / Save PDF
            </button>
            <button type="button" onClick={handleShare} className={erpBtnSecondary}>
              {copied ? 'Copied summary' : 'Share'}
            </button>
            <a href={mailtoHref} className={erpBtnSecondary}>
              Email
            </a>
            <button type="button" onClick={onClose} className={erpBtnSecondary}>
              Close
            </button>
          </div>
        </div>

        {/* Printable A4 Sheet */}
        <article className="print-area rounded-xl border border-[#e5e5e0] bg-white p-8 text-[#111312] shadow-sm">
          {/* Seller Header */}
          <div className="flex items-start justify-between gap-6 border-b border-[#d9dbd4] pb-5">
            <div className="flex items-start gap-4">
              {settings.logo_url && (
                <img
                  src={settings.logo_url}
                  alt={settings.business_name}
                  className="h-14 w-14 rounded-lg object-contain border border-[#e5e5e0] bg-white p-1"
                />
              )}
              <div>
                <h2 className="text-xl font-bold text-[#111312]">{settings.business_name}</h2>
                {settings.legal_name && (
                  <p className="text-[12px] font-medium text-[#4a4f49]">{settings.legal_name}</p>
                )}
                <p className="mt-1 text-[12px] text-[#4a4f49]">
                  {[settings.address_line1, settings.address_line2, settings.city, settings.state, settings.pin_code]
                    .filter(Boolean)
                    .join(', ')}
                </p>
                <p className="text-[12px] text-[#4a4f49]">
                  State: {settings.state} ({settings.state_code})
                  {settings.gstin ? ` · GSTIN: ${settings.gstin}` : ' · GSTIN: Not configured'}
                </p>
                <p className="text-[12px] text-[#4a4f49]">
                  {[settings.phone && `Ph: ${settings.phone}`, settings.email, settings.website]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
            </div>

            <div className="text-right shrink-0">
              <p className="text-[16px] font-bold tracking-tight text-[#1c4532]">
                {DOCUMENT_TYPE_LABELS[doc.doc_type].toUpperCase()}
              </p>
              <p className="font-mono-num mt-1 text-[13px] font-semibold">{doc.doc_number}</p>
              <p className="font-mono-num mt-0.5 text-[12px] text-[#4a4f49]">
                Date: {doc.issue_date}
              </p>
              <p className="font-mono-num text-[12px] text-[#4a4f49]">
                Due: {doc.due_date}
              </p>
              <p className="text-[11px] text-[#4a4f49] mt-0.5 capitalize">
                Status: {doc.status.replace('_', ' ')}
              </p>
            </div>
          </div>

          {/* Buyer & Supply Info */}
          <div className="grid grid-cols-2 gap-6 border-b border-[#d9dbd4] py-4 text-[12px]">
            <div>
              <p className="font-semibold text-[#4a4f49]">Bill To</p>
              <p className="mt-1 text-[13px] font-semibold text-[#111312]">
                {doc.party_business_name || doc.party_name}
              </p>
              {doc.party_business_name && <p>{doc.party_name}</p>}
              {doc.party_billing_address && <p className="mt-0.5 whitespace-pre-line">{doc.party_billing_address}</p>}
              {doc.party_gstin && <p className="font-mono-num mt-0.5">GSTIN: {doc.party_gstin}</p>}
              {(doc.party_phone || doc.party_email) && (
                <p className="mt-0.5 text-[#4a4f49]">
                  {[doc.party_phone, doc.party_email].filter(Boolean).join(' · ')}
                </p>
              )}
            </div>
            <div>
              <p className="font-semibold text-[#4a4f49]">Ship To &amp; Place of Supply</p>
              <p className="mt-1 whitespace-pre-line">
                {doc.party_shipping_address || doc.party_billing_address || 'Same as billing address'}
              </p>
              <p className="mt-1 font-medium">
                Place of Supply: {doc.place_of_supply_state} ({doc.place_of_supply_code})
              </p>
              <p className="text-[#4a4f49]">
                Supply Type:{' '}
                {doc.supply_type === 'intra_state'
                  ? 'Intra-State (CGST + SGST)'
                  : doc.supply_type === 'export'
                    ? 'Export Supply'
                    : 'Inter-State (IGST)'}
              </p>
              {doc.ecommerce_order_number && (
                <p className="font-mono-num mt-0.5 text-[#4a4f49]">
                  Order Ref: {doc.ecommerce_order_number}
                </p>
              )}
            </div>
          </div>

          {/* Line Items */}
          <table className="mt-4 w-full border-collapse text-left text-[11.5px]">
            <thead>
              <tr className="border-y border-[#1c4532] bg-[#f4f7f5] text-[#111312]">
                <th className="px-2 py-2">#</th>
                <th className="px-2 py-2">Item &amp; Description</th>
                <th className="px-2 py-2">HSN/SAC</th>
                <th className="px-2 py-2 text-right">Qty</th>
                <th className="px-2 py-2 text-right">Rate</th>
                <th className="px-2 py-2 text-right">Disc.</th>
                <th className="px-2 py-2 text-right">Taxable</th>
                {isIntra ? (
                  <>
                    <th className="px-2 py-2 text-right">CGST</th>
                    <th className="px-2 py-2 text-right">SGST</th>
                  </>
                ) : (
                  <th className="px-2 py-2 text-right">IGST</th>
                )}
                <th className="px-2 py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5e5e0]">
              {doc.items.map((item, idx) => (
                <tr key={item.id}>
                  <td className="font-mono-num px-2 py-2">{idx + 1}</td>
                  <td className="px-2 py-2">
                    <p className="font-medium text-[#111312]">{item.name}</p>
                    {item.description && (
                      <p className="text-[10.5px] text-[#5c615a]">{item.description}</p>
                    )}
                  </td>
                  <td className="font-mono-num px-2 py-2">{item.hsn_sac || '—'}</td>
                  <td className="font-mono-num px-2 py-2 text-right">
                    {item.quantity} {item.unit}
                  </td>
                  <td className="font-mono-num px-2 py-2 text-right">{item.unit_price.toFixed(2)}</td>
                  <td className="font-mono-num px-2 py-2 text-right">
                    {item.discount_amount > 0 ? item.discount_amount.toFixed(2) : '—'}
                  </td>
                  <td className="font-mono-num px-2 py-2 text-right">{item.taxable_value.toFixed(2)}</td>
                  {isIntra ? (
                    <>
                      <td className="font-mono-num px-2 py-2 text-right">
                        {item.cgst.toFixed(2)}
                        <span className="block text-[9.5px] text-[#5c615a]">{(item.gst_rate / 2).toFixed(1)}%</span>
                      </td>
                      <td className="font-mono-num px-2 py-2 text-right">
                        {item.sgst.toFixed(2)}
                        <span className="block text-[9.5px] text-[#5c615a]">{(item.gst_rate / 2).toFixed(1)}%</span>
                      </td>
                    </>
                  ) : (
                    <td className="font-mono-num px-2 py-2 text-right">
                      {item.igst.toFixed(2)}
                      <span className="block text-[9.5px] text-[#5c615a]">{item.gst_rate}%</span>
                    </td>
                  )}
                  <td className="font-mono-num px-2 py-2 text-right font-semibold">
                    {item.line_total.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Totals & Amount in words */}
          <div className="mt-5 grid grid-cols-1 gap-6 border-t border-[#d9dbd4] pt-4 sm:grid-cols-2">
            <div className="text-[12px]">
              <p className="font-semibold text-[#4a4f49]">Total in words</p>
              <p className="mt-1 font-medium text-[#111312]">{amountToIndianWords(doc.grand_total)}</p>

              {/* HSN Tax Summary */}
              {summary.hsn_summary.length > 0 && (
                <div className="mt-4">
                  <p className="font-semibold text-[#4a4f49] mb-1">HSN/SAC Tax Summary</p>
                  <table className="w-full border-collapse text-[10.5px]">
                    <thead>
                      <tr className="border-y border-[#d9dbd4] bg-[#fafaf8]">
                        <th className="py-1 text-left">HSN/SAC</th>
                        <th className="py-1 text-right">Rate</th>
                        <th className="py-1 text-right">Taxable</th>
                        <th className="py-1 text-right">Tax</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.hsn_summary.map((row) => (
                        <tr key={`${row.hsn_sac}-${row.gst_rate}`} className="border-b border-[#efefef]">
                          <td className="font-mono-num py-1">{row.hsn_sac}</td>
                          <td className="font-mono-num py-1 text-right">{row.gst_rate}%</td>
                          <td className="font-mono-num py-1 text-right">{row.taxable_value.toFixed(2)}</td>
                          <td className="font-mono-num py-1 text-right">{row.total_tax.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="space-y-1.5 text-[12.5px]">
              <SummaryRow label="Subtotal" value={formatINR(doc.subtotal)} />
              {doc.item_discount_total + doc.invoice_discount_amount > 0 && (
                <SummaryRow
                  label="Total Discounts"
                  value={`- ${formatINR(doc.item_discount_total + doc.invoice_discount_amount)}`}
                />
              )}
              <SummaryRow label="Taxable Value" value={formatINR(doc.taxable_value)} />
              {isIntra ? (
                <>
                  <SummaryRow label="CGST" value={formatINR(doc.cgst_total)} />
                  <SummaryRow label="SGST" value={formatINR(doc.sgst_total)} />
                </>
              ) : (
                <SummaryRow label="IGST" value={formatINR(doc.igst_total)} />
              )}
              {doc.shipping_charge > 0 && (
                <SummaryRow label="Shipping Charges" value={formatINR(doc.shipping_charge)} />
              )}
              {doc.additional_charges > 0 && (
                <SummaryRow label="Additional Charges" value={formatINR(doc.additional_charges)} />
              )}
              {doc.round_off !== 0 && (
                <SummaryRow label="Round Off" value={formatINR(doc.round_off)} />
              )}
              <div className="mt-2 flex items-center justify-between border-t border-[#1c4532] pt-2 text-[15px] font-bold">
                <span>Grand Total</span>
                <span className="font-mono-num">{formatINR(doc.grand_total)}</span>
              </div>
              <SummaryRow label="Amount Paid" value={formatINR(doc.amount_paid)} />
              <SummaryRow label="Balance Due" value={formatINR(doc.balance_due)} bold />
            </div>
          </div>

          {/* Bank, UPI QR, Signature */}
          <div className="mt-6 grid grid-cols-3 gap-5 border-t border-[#d9dbd4] pt-4 text-[11.5px]">
            <div>
              <p className="font-semibold text-[#4a4f49]">Bank Details</p>
              {settings.bank_account_number ? (
                <div className="mt-1 space-y-0.5">
                  <p>{settings.bank_name}</p>
                  <p className="font-mono-num">A/C: {settings.bank_account_number}</p>
                  <p className="font-mono-num">IFSC: {settings.bank_ifsc}</p>
                  {settings.bank_branch && <p>Branch: {settings.bank_branch}</p>}
                </div>
              ) : (
                <p className="mt-1 text-[#5c615a]">Add bank details in Business Settings.</p>
              )}
              {settings.upi_id && (
                <p className="font-mono-num mt-1">UPI: {settings.upi_id}</p>
              )}
            </div>

            <div className="flex flex-col items-center justify-center">
              {qrDataUrl ? (
                <>
                  <img src={qrDataUrl} alt="Scan to pay via UPI" className="h-24 w-24 border border-[#e5e5e0] p-1" />
                  <p className="mt-1 text-[10px] text-[#4a4f49]">Scan to pay balance due</p>
                </>
              ) : (
                <p className="text-[10.5px] text-[#5c615a] text-center">
                  {doc.balance_due <= 0 ? 'Paid in full' : 'Set UPI ID in Business Settings for QR code'}
                </p>
              )}
            </div>

            <div className="flex flex-col items-end justify-between text-right">
              <p className="font-semibold">For {settings.business_name}</p>
              {settings.signature_url && (
                <img src={settings.signature_url} alt="Authorized signature" className="h-10 object-contain my-1" />
              )}
              <p className="mt-6 border-t border-[#d9dbd4] pt-1 text-[11px] text-[#4a4f49]">
                {settings.authorized_signatory_name || 'Authorized Signatory'}
              </p>
            </div>
          </div>

          {/* Terms & Footer */}
          <div className="mt-5 border-t border-[#e5e5e0] pt-3 text-[10.5px] text-[#5c615a]">
            {doc.notes && <p className="mb-1"><strong className="text-[#111312]">Notes:</strong> {doc.notes}</p>}
            {doc.terms && <p><strong className="text-[#111312]">Terms:</strong> {doc.terms}</p>}
            {settings.invoice_footer && <p className="mt-2 text-center font-medium text-[#1c4532]">{settings.invoice_footer}</p>}
          </div>
        </article>
      </div>
    </div>
  );
}

function SummaryRow({ label, value, bold = false }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={`flex items-center justify-between ${bold ? 'font-semibold text-[#111312]' : 'text-[#4a4f49]'}`}>
      <span>{label}</span>
      <span className="font-mono-num">{value}</span>
    </div>
  );
}
