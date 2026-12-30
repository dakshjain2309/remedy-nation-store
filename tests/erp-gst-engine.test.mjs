import test from 'node:test';
import assert from 'node:assert/strict';

import {
  addGst,
  removeGst,
  validateGSTIN,
  determineSupplyType,
  calculateDocumentTotals,
  amountToIndianWords,
} from '../lib/erp/gst.ts';
import {
  getIndianFinancialYear,
  getNextUniqueNumber,
} from '../lib/erp/numbering.ts';
import {
  allocatePaymentFIFO,
  buildSalesInvoiceJournal,
  buildPurchaseJournal,
  isJournalBalanced,
  computeFinancialStatements,
} from '../lib/erp/accounting.ts';
import { reconcileGstRecords } from '../lib/erp/reconciliation.ts';

test('GST add/remove exclusive & inclusive math', () => {
  const added = addGst(1000, 18);
  assert.equal(added.taxable, 1000);
  assert.equal(added.gstAmount, 180);
  assert.equal(added.cgst, 90);
  assert.equal(added.sgst, 90);
  assert.equal(added.total, 1180);

  const removed = removeGst(1180, 18);
  assert.equal(removed.taxable, 1000);
  assert.equal(removed.gstAmount, 180);
  assert.equal(removed.total, 1180);
});

test('Place of supply determines intra-state vs inter-state vs export', () => {
  assert.equal(determineSupplyType({ sellerStateCode: '07', placeOfSupplyCode: '07' }), 'intra_state');
  assert.equal(determineSupplyType({ sellerStateCode: '07', placeOfSupplyCode: '27' }), 'inter_state');
  assert.equal(determineSupplyType({ sellerStateCode: '07', placeOfSupplyCode: '97', isExport: true }), 'export');
});

test('Document totals handle discounts, IGST, shipping, round-off, HSN summary & words', () => {
  const result = calculateDocumentTotals({
    supplyType: 'inter_state',
    isTaxInclusive: false,
    invoiceDiscountPercent: 10,
    shippingCharge: 100,
    shippingGstRate: 18,
    roundOffEnabled: true,
    items: [
      {
        id: '1',
        name: 'Brass Tortoise',
        hsn_sac: '8306',
        quantity: 2,
        unit: 'PCS',
        unit_price: 500,
        discount_percent: 0,
        gst_rate: 12,
      },
    ],
  });

  assert.equal(result.subtotal, 1000);
  assert.equal(result.invoice_discount_amount, 100);
  assert.equal(result.taxable_value, 900);
  assert.equal(result.cgst_total, 0);
  assert.equal(result.sgst_total, 0);
  // 900 * 12% = 108, shipping 100 * 18% = 18 -> total IGST 126
  assert.equal(result.igst_total, 126);
  assert.equal(result.grand_total, 1126);
  assert.equal(result.hsn_summary.length, 1);
  assert.equal(result.hsn_summary[0].hsn_sac, '8306');
  assert.equal(amountToIndianWords(125000), 'Indian Rupees One Lakh Twenty Five Thousand Only');
});

test('GSTIN validator checks format, state code, and Mod-36 checksum', () => {
  const bad = validateGSTIN('07ABCDE1234F1Z0');
  assert.equal(bad.formatValid, true);
  assert.equal(bad.valid, false);
  assert.equal(bad.checksumValid, false);

  // Extract expected checksum from message and verify round-trip
  const match = bad.errors.find((e) => e.includes('expected'))?.match(/expected "([0-9A-Z])"/);
  assert.ok(match, 'Should report expected checksum character');
  const valid = validateGSTIN(`07ABCDE1234F1Z${match[1]}`);
  assert.equal(valid.valid, true);
  assert.equal(valid.stateCode, '07');
  assert.equal(valid.stateName, 'Delhi');
  assert.match(valid.disclaimer, /does not verify active GSTIN registration/i);
});

test('Financial year & sequential duplicate-safe numbering', () => {
  assert.equal(getIndianFinancialYear('2026-04-01'), '2026-27');
  assert.equal(getIndianFinancialYear('2026-03-31'), '2025-26');

  const next = getNextUniqueNumber({
    prefix: 'RN-INV',
    date: '2026-12-29',
    existingNumbers: ['RN-INV/2026-27/0001', 'RN-INV/2026-27/0002'],
    startSequence: 1,
  });
  assert.equal(next.docNumber, 'RN-INV/2026-27/0003');
  assert.equal(next.financialYear, '2026-27');
});

test('FIFO payment allocation clears oldest invoices and stores advance credit', () => {
  const alloc = allocatePaymentFIFO(1500, [
    { id: 'b', number: 'INV-2', date: '2026-05-10', balance_due: 800 },
    { id: 'a', number: 'INV-1', date: '2026-05-01', balance_due: 500 },
  ]);
  assert.equal(alloc.allocations.length, 2);
  assert.equal(alloc.allocations[0].target_id, 'a');
  assert.equal(alloc.allocations[0].allocated_amount, 500);
  assert.equal(alloc.allocations[1].target_id, 'b');
  assert.equal(alloc.allocations[1].allocated_amount, 800);
  assert.equal(alloc.total_allocated, 1300);
  assert.equal(alloc.unallocated_advance, 200);
});

test('Double-entry accounting journals balance and compute COGS-adjusted P&L', () => {
  const saleLines = buildSalesInvoiceJournal({
    doc_number: 'RN-INV/2026-27/0001',
    taxable_value: 1000,
    shipping_charge: 0,
    additional_charges: 0,
    cgst_total: 90,
    sgst_total: 90,
    igst_total: 0,
    grand_total: 1180,
    items: [{ quantity: 2, unit_cost: 300 }],
  });
  assert.equal(isJournalBalanced(saleLines).balanced, true);

  const purLines = buildPurchaseJournal({
    purchase_number: 'RN-PUR/2026-27/0001',
    supplier_name: 'Vendor A',
    taxable_value: 600,
    cgst_total: 54,
    sgst_total: 54,
    igst_total: 0,
    grand_total: 708,
  });
  assert.equal(isJournalBalanced(purLines).balanced, true);

  const fs = computeFinancialStatements([
    { id: '1', entry_number: 'JV-1', entry_date: '2026-12-29', narration: 'Sale', source_type: 'tax_invoice', source_id: 's1', is_reversal: false, lines: saleLines, created_at: '' },
    { id: '2', entry_number: 'JV-2', entry_date: '2026-12-29', narration: 'Purchase', source_type: 'purchase', source_id: 'p1', is_reversal: false, lines: purLines, created_at: '' },
  ]);
  assert.equal(fs.trialBalance.balanced, true);
  assert.equal(fs.pnl.netSales, 1000);
  assert.equal(fs.pnl.netCogs, 600);
  assert.equal(fs.pnl.grossProfit, 400);
});

test('GST reconciliation flags matched, mismatched, missing, and duplicate invoices', () => {
  const result = reconcileGstRecords(
    [
      { gstin: '07ABCDE1234F1Z5', invoice_number: 'INV-1', invoice_date: '2026-12-01', taxable_value: 1000, gst_amount: 180 },
      { gstin: '07ABCDE1234F1Z5', invoice_number: 'INV-2', invoice_date: '2026-12-02', taxable_value: 1000, gst_amount: 180 },
      { gstin: '07ABCDE1234F1Z5', invoice_number: 'INV-3', invoice_date: '2026-12-03', taxable_value: 500, gst_amount: 90 },
    ],
    [
      { gstin: '07ABCDE1234F1Z5', invoice_number: 'INV-1', invoice_date: '2026-12-01', taxable_value: 1000, gst_amount: 180 },
      { gstin: '07ABCDE1234F1Z5', invoice_number: 'INV-2', invoice_date: '2026-12-02', taxable_value: 1200, gst_amount: 216 },
      { gstin: '27XYZAB5678G1Z1', invoice_number: 'INV-9', invoice_date: '2026-12-04', taxable_value: 400, gst_amount: 72 },
      { gstin: '27XYZAB5678G1Z1', invoice_number: 'INV-9', invoice_date: '2026-12-04', taxable_value: 400, gst_amount: 72 },
    ]
  );

  assert.equal(result.summary.matched_count, 1);
  assert.equal(result.summary.mismatched_count, 1);
  assert.equal(result.summary.missing_count, 1);
  assert.equal(result.summary.duplicate_count, 2);
});
