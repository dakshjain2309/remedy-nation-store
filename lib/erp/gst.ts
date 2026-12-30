import { findStateByCode } from './indian-states.ts';
import type {
  ErpCalculatedLine,
  ErpLineItemInput,
  SupplyType,
} from './types.ts';

export function round2(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100 + Number.EPSILON) / 100;
}

export interface GstinValidationResult {
  valid: boolean;
  normalized: string;
  stateCode?: string;
  stateName?: string;
  pan?: string;
  entityTypeCode?: string;
  checksumValid: boolean;
  formatValid: boolean;
  errors: string[];
  disclaimer: string;
}

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const GSTIN_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function computeGstinCheckChar(first14: string): string {
  let factor = 1;
  let sum = 0;
  for (let i = 0; i < first14.length; i += 1) {
    const codePoint = GSTIN_CHARS.indexOf(first14[i]);
    if (codePoint < 0) return '';
    let digit = factor * codePoint;
    factor = factor === 1 ? 2 : 1;
    digit = Math.floor(digit / 36) + (digit % 36);
    sum += digit;
  }
  const remainder = sum % 36;
  const checkCodePoint = (36 - remainder) % 36;
  return GSTIN_CHARS[checkCodePoint] || '';
}

/**
 * Validates Indian GSTIN syntax, state code, and Mod-36 checksum character.
 * Explicitly distinguishes offline format/checksum validation from live GST portal verification.
 */
export function validateGSTIN(input: string): GstinValidationResult {
  const normalized = input.trim().toUpperCase().replace(/\s+/g, '');
  const errors: string[] = [];
  const disclaimer =
    'Offline format & checksum validation only — does not verify active GSTIN registration on the official GST portal.';

  if (!normalized) {
    return {
      valid: false,
      normalized,
      checksumValid: false,
      formatValid: false,
      errors: ['GSTIN is empty.'],
      disclaimer,
    };
  }

  const formatValid = GSTIN_REGEX.test(normalized);
  if (normalized.length !== 15) {
    errors.push('GSTIN must be exactly 15 alphanumeric characters.');
  } else if (!formatValid) {
    errors.push('GSTIN format must follow SS + PAN(10) + Entity + Z + Checksum.');
  }

  const stateCode = normalized.slice(0, 2);
  const state = findStateByCode(stateCode);
  if (!state && normalized.length >= 2) {
    errors.push(`Unrecognized GST state code "${stateCode}".`);
  }

  let checksumValid = false;
  if (formatValid) {
    const expected = computeGstinCheckChar(normalized.slice(0, 14));
    checksumValid = normalized[14] === expected;
    if (!checksumValid) {
      errors.push(`Invalid checksum character (expected "${expected}").`);
    }
  }

  return {
    valid: formatValid && Boolean(state) && checksumValid,
    normalized,
    stateCode: state?.code,
    stateName: state?.name,
    pan: normalized.length >= 12 ? normalized.slice(2, 12) : undefined,
    entityTypeCode: normalized.length >= 13 ? normalized[12] : undefined,
    checksumValid,
    formatValid,
    errors,
    disclaimer,
  };
}

/**
 * Determines GST supply type using legally applicable Place of Supply code
 * rather than billing address alone.
 */
export function determineSupplyType(params: {
  sellerStateCode: string;
  placeOfSupplyCode: string;
  isExport?: boolean;
}): SupplyType {
  if (params.isExport || params.placeOfSupplyCode === '97') {
    return 'export';
  }
  const seller = params.sellerStateCode.trim().padStart(2, '0');
  const pos = params.placeOfSupplyCode.trim().padStart(2, '0');
  return seller === pos ? 'intra_state' : 'inter_state';
}

export function addGst(baseAmount: number, gstRate: number) {
  const taxable = round2(Math.max(0, baseAmount));
  const rate = Math.max(0, gstRate);
  const gstAmount = round2((taxable * rate) / 100);
  const total = round2(taxable + gstAmount);
  return {
    taxable,
    gstRate: rate,
    gstAmount,
    cgst: round2(gstAmount / 2),
    sgst: round2(gstAmount - round2(gstAmount / 2)),
    igst: gstAmount,
    total,
  };
}

export function removeGst(inclusiveAmount: number, gstRate: number) {
  const total = round2(Math.max(0, inclusiveAmount));
  const rate = Math.max(0, gstRate);
  const divisor = 1 + rate / 100;
  const taxable = round2(total / divisor);
  const gstAmount = round2(total - taxable);
  return {
    taxable,
    gstRate: rate,
    gstAmount,
    cgst: round2(gstAmount / 2),
    sgst: round2(gstAmount - round2(gstAmount / 2)),
    igst: gstAmount,
    total,
  };
}

export interface DocumentCalculationInput {
  items: ErpLineItemInput[];
  supplyType: SupplyType;
  isTaxInclusive: boolean;
  isBillOfSupply?: boolean;
  invoiceDiscountPercent?: number;
  invoiceDiscountAmount?: number;
  shippingCharge?: number;
  shippingGstRate?: number;
  additionalCharges?: number;
  roundOffEnabled?: boolean;
}

export interface HsnTaxSummaryRow {
  hsn_sac: string;
  gst_rate: number;
  quantity: number;
  taxable_value: number;
  cgst: number;
  sgst: number;
  igst: number;
  total_tax: number;
}

export interface DocumentCalculationResult {
  items: ErpCalculatedLine[];
  subtotal: number;
  item_discount_total: number;
  invoice_discount_percent: number;
  invoice_discount_amount: number;
  taxable_value: number;
  cgst_total: number;
  sgst_total: number;
  igst_total: number;
  tax_total: number;
  shipping_charge: number;
  shipping_gst: number;
  additional_charges: number;
  raw_total: number;
  round_off: number;
  grand_total: number;
  hsn_summary: HsnTaxSummaryRow[];
  amount_in_words: string;
}

export function calculateDocumentTotals(
  input: DocumentCalculationInput
): DocumentCalculationResult {
  const {
    items,
    supplyType,
    isTaxInclusive,
    isBillOfSupply = false,
    invoiceDiscountPercent = 0,
    invoiceDiscountAmount = 0,
    shippingCharge = 0,
    shippingGstRate = 0,
    additionalCharges = 0,
    roundOffEnabled = true,
  } = input;

  // Step 1: Compute per-line gross & item-level discount base
  const prelim = items.map((item) => {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const price = Math.max(0, Number(item.unit_price) || 0);
    const discPct = Math.min(100, Math.max(0, Number(item.discount_percent) || 0));
    const effectiveRate =
      isBillOfSupply ||
      item.supply_tax_category === 'exempt' ||
      item.supply_tax_category === 'nil_rated' ||
      item.supply_tax_category === 'non_gst'
        ? 0
        : Math.max(0, Number(item.gst_rate) || 0);

    const gross = round2(qty * price);
    const itemDiscount = round2((gross * discPct) / 100);
    const afterItemDiscount = round2(gross - itemDiscount);

    // Pre-tax base solely for proportional invoice-level discount allocation
    const baseBeforeInvDisc = isTaxInclusive
      ? round2(afterItemDiscount / (1 + effectiveRate / 100))
      : afterItemDiscount;

    return { item, qty, gross, itemDiscount, afterItemDiscount, baseBeforeInvDisc, effectiveRate };
  });

  const subtotal = round2(prelim.reduce((acc, p) => acc + p.gross, 0));
  const itemDiscountTotal = round2(prelim.reduce((acc, p) => acc + p.itemDiscount, 0));
  const totalBaseBeforeInvDisc = round2(
    prelim.reduce((acc, p) => acc + p.baseBeforeInvDisc, 0)
  );

  // Step 2: Invoice-level discount (percent takes precedence if > 0)
  const clampedInvPct = Math.min(100, Math.max(0, Number(invoiceDiscountPercent) || 0));
  const targetInvDiscount =
    clampedInvPct > 0
      ? round2((totalBaseBeforeInvDisc * clampedInvPct) / 100)
      : Math.min(totalBaseBeforeInvDisc, Math.max(0, round2(Number(invoiceDiscountAmount) || 0)));

  let allocatedInvDiscount = 0;
  const calculatedItems: ErpCalculatedLine[] = prelim.map((p, idx) => {
    let invShare = 0;
    if (totalBaseBeforeInvDisc > 0 && targetInvDiscount > 0) {
      if (idx === prelim.length - 1) {
        invShare = round2(targetInvDiscount - allocatedInvDiscount);
      } else {
        invShare = round2((targetInvDiscount * p.baseBeforeInvDisc) / totalBaseBeforeInvDisc);
        allocatedInvDiscount = round2(allocatedInvDiscount + invShare);
      }
    }

    const taxableValue = round2(Math.max(0, p.baseBeforeInvDisc - invShare));
    const totalLineTax = round2((taxableValue * p.effectiveRate) / 100);
    let cgst = 0;
    let sgst = 0;
    let igst = 0;

    if (p.effectiveRate > 0) {
      if (supplyType === 'intra_state') {
        cgst = round2(totalLineTax / 2);
        sgst = round2(totalLineTax - cgst);
      } else if (supplyType === 'inter_state' || supplyType === 'export') {
        // Export supplies under IGST route track integrated tax (zero-rated when rate is 0%)
        igst = totalLineTax;
      }
    }

    const lineTotal = round2(taxableValue + cgst + sgst + igst);

    return {
      ...p.item,
      gst_rate: p.effectiveRate,
      gross_amount: p.gross,
      discount_amount: p.itemDiscount,
      invoice_discount_share: invShare,
      taxable_value: taxableValue,
      cgst,
      sgst,
      igst,
      tax_amount: round2(cgst + sgst + igst),
      line_total: lineTotal,
    };
  });

  const cleanShipping = round2(Math.max(0, Number(shippingCharge) || 0));
  const cleanShippingRate = isBillOfSupply ? 0 : Math.max(0, Number(shippingGstRate) || 0);
  const shippingGst = round2((cleanShipping * cleanShippingRate) / 100);
  const shippingCgst = supplyType === 'intra_state' ? round2(shippingGst / 2) : 0;
  const shippingSgst = supplyType === 'intra_state' ? round2(shippingGst - shippingCgst) : 0;
  const shippingIgst = supplyType !== 'intra_state' ? shippingGst : 0;

  const cleanAdditional = round2(Math.max(0, Number(additionalCharges) || 0));

  const taxableValue = round2(calculatedItems.reduce((s, i) => s + i.taxable_value, 0));
  const cgstTotal = round2(calculatedItems.reduce((s, i) => s + i.cgst, 0) + shippingCgst);
  const sgstTotal = round2(calculatedItems.reduce((s, i) => s + i.sgst, 0) + shippingSgst);
  const igstTotal = round2(calculatedItems.reduce((s, i) => s + i.igst, 0) + shippingIgst);
  const taxTotal = round2(cgstTotal + sgstTotal + igstTotal);

  const rawTotal = round2(taxableValue + taxTotal + cleanShipping + cleanAdditional);
  const grandTotal = roundOffEnabled ? Math.round(rawTotal) : rawTotal;
  const roundOff = round2(grandTotal - rawTotal);

  // HSN-wise summary aggregation
  const hsnMap = new Map<string, HsnTaxSummaryRow>();
  for (const line of calculatedItems) {
    const code = (line.hsn_sac || 'UNSPECIFIED').trim();
    const key = `${code}__${line.gst_rate}`;
    const existing = hsnMap.get(key) || {
      hsn_sac: code,
      gst_rate: line.gst_rate,
      quantity: 0,
      taxable_value: 0,
      cgst: 0,
      sgst: 0,
      igst: 0,
      total_tax: 0,
    };
    existing.quantity = round2(existing.quantity + line.quantity);
    existing.taxable_value = round2(existing.taxable_value + line.taxable_value);
    existing.cgst = round2(existing.cgst + line.cgst);
    existing.sgst = round2(existing.sgst + line.sgst);
    existing.igst = round2(existing.igst + line.igst);
    existing.total_tax = round2(existing.cgst + existing.sgst + existing.igst);
    hsnMap.set(key, existing);
  }

  return {
    items: calculatedItems,
    subtotal,
    item_discount_total: itemDiscountTotal,
    invoice_discount_percent: clampedInvPct,
    invoice_discount_amount: targetInvDiscount,
    taxable_value: taxableValue,
    cgst_total: cgstTotal,
    sgst_total: sgstTotal,
    igst_total: igstTotal,
    tax_total: taxTotal,
    shipping_charge: cleanShipping,
    shipping_gst: shippingGst,
    additional_charges: cleanAdditional,
    raw_total: rawTotal,
    round_off: roundOff,
    grand_total: grandTotal,
    hsn_summary: Array.from(hsnMap.values()),
    amount_in_words: amountToIndianWords(grandTotal),
  };
}

const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitsToWords(n: number): string {
  if (n === 0) return '';
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o > 0 ? `${TENS[t]} ${ONES[o]}` : TENS[t];
}

function integerToIndianWords(num: number): string {
  if (num === 0) return 'Zero';
  const parts: string[] = [];
  const crore = Math.floor(num / 10000000);
  const lakh = Math.floor((num % 10000000) / 100000);
  const thousand = Math.floor((num % 100000) / 1000);
  const hundred = Math.floor((num % 1000) / 100);
  const rest = num % 100;

  if (crore > 0) parts.push(`${integerToIndianWords(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (hundred > 0) parts.push(`${ONES[hundred]} Hundred`);
  if (rest > 0) parts.push(twoDigitsToWords(rest));
  return parts.join(' ');
}

export function amountToIndianWords(amount: number): string {
  const safe = round2(Math.max(0, Number(amount) || 0));
  const rupees = Math.floor(safe);
  const paise = Math.round((safe - rupees) * 100);
  const rupeeWords = integerToIndianWords(rupees);
  if (paise > 0) {
    return `Indian Rupees ${rupeeWords} and ${twoDigitsToWords(paise)} Paise Only`;
  }
  return `Indian Rupees ${rupeeWords} Only`;
}
