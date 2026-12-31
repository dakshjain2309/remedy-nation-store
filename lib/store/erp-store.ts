'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  DEFAULT_HSN_CODES,
  findStateByCode,
  findStateByName,
} from '@/lib/erp/indian-states';
import {
  calculateDocumentTotals,
  determineSupplyType,
  round2,
} from '@/lib/erp/gst';
import {
  allocatePaymentFIFO,
  buildCreditNoteJournal,
  buildCustomerPaymentJournal,
  buildExpenseJournal,
  buildOtherIncomeJournal,
  buildPurchaseJournal,
  buildReversalLines,
  buildSalesInvoiceJournal,
  buildSupplierPaymentJournal,
} from '@/lib/erp/accounting';
import { getNextUniqueNumber, toIsoDate } from '@/lib/erp/numbering';
import type {
  ErpAuditLog,
  ErpBusinessSettings,
  ErpCustomer,
  ErpDocument,
  ErpDocumentFile,
  ErpDocumentType,
  ErpExpense,
  ErpHsnCode,
  ErpIncomeEntry,
  ErpInventoryMovement,
  ErpJournalEntry,
  ErpJournalLine,
  ErpLineItemInput,
  ErpPayment,
  ErpPaymentMethod,
  ErpProductMeta,
  ErpPurchase,
  ErpReconciliationBatch,
  ErpRole,
  ErpSupplier,
  ExpenseCategory,
  IncomeCategory,
  InventoryMovementType,
} from '@/lib/erp/types';
import type { DemoOrder } from '@/lib/store/demo-orders';
import { mapPaymentOptionToErpMethod } from '@/lib/erp/live-orders';
import type { Product } from '@/types';

export type SyncableEcommerceOrder = Omit<DemoOrder, 'items'> & {
  customer_phone?: string;
  customer_state?: string;
  customer_city?: string;
  customer_pin_code?: string;
  payment_option_label?: string;
  payment_reference?: string;
  skip_stock_guard?: boolean;
  items: Array<{
    product_id?: string;
    name: string;
    quantity: number;
    price: number;
  }>;
};

export const DEFAULT_BUSINESS_SETTINGS: ErpBusinessSettings = {
  business_name: 'Remedy Nation',
  legal_name: 'Rishabh Trading Company',
  logo_url: '/assets/aistudio/logo_New_RN_47b05d87.jpg',
  gstin: '',
  gst_registration_type: 'regular',
  address_line1: '',
  address_line2: '',
  city: 'Delhi',
  state: 'Delhi',
  state_code: '07',
  pin_code: '110032',
  phone: '9069315737',
  email: 'remedynationn@gmail.com',
  website: 'https://remedy-nation-store.dakshjain5737.workers.dev',
  bank_name: '',
  bank_account_number: '',
  bank_ifsc: '',
  bank_branch: '',
  upi_id: '',
  authorized_signatory_name: 'Authorized Signatory',
  signature_url: '',
  currency: 'INR',
  decimal_precision: 2,
  round_off_enabled: true,
  financial_year_start_month: 4,
  default_payment_terms_days: 15,
  default_gst_rate: 18,
  default_tax_inclusive: false,
  invoice_terms:
    'Goods once sold are subject to our return policy. Interest @18% p.a. applies on overdue balances. Subject to Delhi jurisdiction.',
  invoice_footer: 'Thank you for choosing Remedy Nation.',
  low_stock_threshold: 5,
  allow_negative_stock: false,
  inventory_valuation_method: 'weighted_average',
  number_format: '{PREFIX}/{FY}/{SEQ}',
  prefixes: {
    tax_invoice: 'RN-INV',
    bill_of_supply: 'RN-BOS',
    proforma: 'RN-PI',
    quotation: 'RN-QT',
    estimate: 'RN-EST',
    delivery_challan: 'RN-DC',
    payment_receipt: 'RN-REC',
    credit_note: 'RN-CN',
    debit_note: 'RN-DN',
    purchase_order: 'RN-PO',
    purchase_invoice: 'RN-PUR',
    expense: 'RN-EXP',
  },
  active_role: 'admin',
};

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export interface CreateDocumentPayload {
  doc_type: ErpDocumentType;
  issue_date?: string;
  due_date?: string;
  source_channel?: ErpDocument['source_channel'];
  ecommerce_order_id?: string;
  ecommerce_order_number?: string;
  customer_id?: string;
  supplier_id?: string;
  source_document_id?: string;
  party_name: string;
  party_business_name?: string;
  party_gstin?: string;
  party_billing_address?: string;
  party_shipping_address?: string;
  party_phone?: string;
  party_email?: string;
  place_of_supply_code: string;
  is_export?: boolean;
  is_tax_inclusive?: boolean;
  items: ErpLineItemInput[];
  invoice_discount_percent?: number;
  invoice_discount_amount?: number;
  shipping_charge?: number;
  shipping_gst_rate?: number;
  additional_charges?: number;
  payment_method?: ErpPaymentMethod;
  mark_paid?: boolean;
  notes?: string;
  terms?: string;
  catalogProducts?: Product[];
  skip_stock_guard?: boolean;
}

export interface CreatePurchasePayload {
  supplier_id: string;
  supplier_invoice_number: string;
  purchase_date?: string;
  due_date?: string;
  source_po_id?: string;
  place_of_supply_code?: string;
  items: Array<{
    product_id?: string;
    name: string;
    hsn_sac: string;
    quantity: number;
    unit: string;
    unit_cost: number;
    discount_amount?: number;
    gst_rate: number;
  }>;
  itc_eligibility?: ErpPurchase['itc_eligibility'];
  notes?: string;
  mark_paid?: boolean;
  payment_method?: ErpPaymentMethod;
  catalogProducts?: Product[];
}

export interface ErpStoreState {
  settings: ErpBusinessSettings;
  hsnCodes: ErpHsnCode[];
  productMeta: Record<string, ErpProductMeta>;
  customers: ErpCustomer[];
  suppliers: ErpSupplier[];
  documents: ErpDocument[];
  purchases: ErpPurchase[];
  inventoryMovements: ErpInventoryMovement[];
  payments: ErpPayment[];
  expenses: ErpExpense[];
  incomeEntries: ErpIncomeEntry[];
  journalEntries: ErpJournalEntry[];
  reconciliationBatches: ErpReconciliationBatch[];
  documentFiles: ErpDocumentFile[];
  auditLogs: ErpAuditLog[];

  // Settings & Master Data
  updateSettings: (patch: Partial<ErpBusinessSettings>) => void;
  setActiveRole: (role: ErpRole) => void;
  upsertHsnCode: (entry: Omit<ErpHsnCode, 'id'> & { id?: string }) => ErpHsnCode;
  deleteHsnCode: (id: string) => void;
  upsertProductMeta: (meta: ErpProductMeta) => void;
  bulkUpsertProductMeta: (rows: ErpProductMeta[]) => void;

  // Parties
  addCustomer: (data: Omit<ErpCustomer, 'id' | 'created_at' | 'advance_balance'> & { advance_balance?: number }) => ErpCustomer;
  updateCustomer: (id: string, patch: Partial<ErpCustomer>) => void;
  addSupplier: (data: Omit<ErpSupplier, 'id' | 'created_at' | 'advance_balance'> & { advance_balance?: number }) => ErpSupplier;
  updateSupplier: (id: string, patch: Partial<ErpSupplier>) => void;

  // Documents & Sales
  createDocument: (payload: CreateDocumentPayload) => { ok: boolean; doc?: ErpDocument; error?: string };
  convertDocument: (sourceId: string, targetType: ErpDocumentType, catalogProducts?: Product[]) => { ok: boolean; doc?: ErpDocument; error?: string };
  cancelDocument: (docId: string, reason: string) => { ok: boolean; error?: string };

  // Purchases
  createPurchase: (payload: CreatePurchasePayload) => { ok: boolean; purchase?: ErpPurchase; error?: string };
  updatePurchaseItcStatus: (id: string, status: ErpPurchase['itc_eligibility']) => void;
  returnPurchase: (purchaseId: string, reason: string) => { ok: boolean; error?: string };

  // Inventory
  adjustStock: (params: {
    product_id: string;
    product_name: string;
    current_stock: number;
    movement_type: InventoryMovementType;
    quantity_delta: number;
    unit_cost?: number;
    location?: string;
    reason: string;
  }) => { ok: boolean; balance_after?: number; error?: string };
  transferStock: (params: {
    product_id: string;
    product_name: string;
    current_stock: number;
    quantity: number;
    from_location: string;
    to_location: string;
    reason?: string;
  }) => { ok: boolean; error?: string };

  // Payments (FIFO + Manual + Idempotency)
  recordCustomerPayment: (params: {
    customer_id: string;
    amount: number;
    payment_date?: string;
    payment_method: ErpPaymentMethod;
    reference_number?: string;
    allocation_mode?: 'fifo' | 'manual';
    manual_allocations?: Array<{ document_id: string; amount: number }>;
    idempotency_key?: string;
    notes?: string;
  }) => { ok: boolean; payment?: ErpPayment; error?: string };
  recordSupplierPayment: (params: {
    supplier_id: string;
    amount: number;
    payment_date?: string;
    payment_method: ErpPaymentMethod;
    reference_number?: string;
    allocation_mode?: 'fifo' | 'manual';
    manual_allocations?: Array<{ purchase_id: string; amount: number }>;
    idempotency_key?: string;
    notes?: string;
  }) => { ok: boolean; payment?: ErpPayment; error?: string };

  // Expenses & Other Income
  addExpense: (data: {
    expense_date: string;
    category: ExpenseCategory;
    description: string;
    supplier_id?: string;
    amount: number;
    gst_rate: number;
    payment_method: Exclude<ErpPaymentMethod, 'cod'>;
    receipt_name?: string;
    notes?: string;
  }) => ErpExpense;
  addIncomeEntry: (data: {
    entry_date: string;
    category: IncomeCategory;
    description: string;
    amount: number;
    payment_method: Exclude<ErpPaymentMethod, 'cod'>;
  }) => ErpIncomeEntry;

  // Reconciliation & Vault
  saveReconciliationBatch: (batch: Omit<ErpReconciliationBatch, 'id' | 'created_at'>) => ErpReconciliationBatch;
  addDocumentFile: (file: Omit<ErpDocumentFile, 'id' | 'created_at'>) => ErpDocumentFile;
  removeDocumentFile: (id: string) => void;

  // Ecommerce Order Integration (idempotent!)
  autoInvoiceOnPaid: boolean;
  setAutoInvoiceOnPaid: (enabled: boolean) => void;
  syncEcommerceOrder: (order: SyncableEcommerceOrder, catalogProducts: Product[]) => { ok: boolean; doc?: ErpDocument; alreadySynced?: boolean; error?: string };

  // Reset (only for explicit user confirmation if needed)
  resetErpTransactions: () => void;
}

function makeJournalEntry(
  existing: ErpJournalEntry[],
  date: string,
  narration: string,
  sourceType: string,
  sourceId: string,
  lines: ErpJournalLine[],
  reversesEntryId?: string
): ErpJournalEntry {
  const { docNumber } = getNextUniqueNumber({
    prefix: 'JV',
    date,
    existingNumbers: existing.map((e) => e.entry_number),
    padLength: 4,
    startSequence: existing.length + 1,
  });
  return {
    id: makeId('jv'),
    entry_number: docNumber,
    entry_date: date,
    narration,
    source_type: sourceType,
    source_id: sourceId,
    is_reversal: Boolean(reversesEntryId),
    reverses_entry_id: reversesEntryId,
    lines,
    created_at: new Date().toISOString(),
  };
}

function makeAudit(
  entityType: string,
  entityId: string,
  action: string,
  summary: string,
  actor: string
): ErpAuditLog {
  return {
    id: makeId('aud'),
    entity_type: entityType,
    entity_id: entityId,
    action,
    summary,
    actor,
    created_at: new Date().toISOString(),
  };
}

export const useErpStore = create<ErpStoreState>()(
  persist(
    (set, get) => ({
      settings: DEFAULT_BUSINESS_SETTINGS,
      hsnCodes: DEFAULT_HSN_CODES,
      productMeta: {},
      customers: [],
      suppliers: [],
      documents: [],
      purchases: [],
      inventoryMovements: [],
      payments: [],
      expenses: [],
      incomeEntries: [],
      journalEntries: [],
      reconciliationBatches: [],
      documentFiles: [],
      auditLogs: [],
      autoInvoiceOnPaid: true,

      setAutoInvoiceOnPaid: (enabled) => set({ autoInvoiceOnPaid: enabled }),

      updateSettings: (patch) => {
        set((state) => {
          const next = { ...state.settings, ...patch };
          return {
            settings: next,
            auditLogs: [
              makeAudit('settings', 'default', 'updated', 'Updated business/GST settings', next.active_role),
              ...state.auditLogs,
            ].slice(0, 500),
          };
        });
      },

      setActiveRole: (role) => {
        set((state) => ({
          settings: { ...state.settings, active_role: role },
        }));
      },

      upsertHsnCode: (entry) => {
        const existing = entry.id ? get().hsnCodes.find((h) => h.id === entry.id) : undefined;
        const saved: ErpHsnCode = {
          id: existing?.id || makeId('hsn'),
          code: entry.code.trim().toUpperCase(),
          type: entry.type,
          description: entry.description.trim(),
          gst_rate: Number(entry.gst_rate) || 0,
          is_exempt: Boolean(entry.is_exempt),
          is_nil_rated: Boolean(entry.is_nil_rated),
          notes: entry.notes || '',
        };
        set((state) => ({
          hsnCodes: existing
            ? state.hsnCodes.map((h) => (h.id === existing.id ? saved : h))
            : [saved, ...state.hsnCodes.filter((h) => h.code !== saved.code)],
          auditLogs: [
            makeAudit('hsn', saved.code, existing ? 'updated' : 'created', `${saved.type} ${saved.code} set to ${saved.gst_rate}%`, state.settings.active_role),
            ...state.auditLogs,
          ].slice(0, 500),
        }));
        return saved;
      },

      deleteHsnCode: (id) => {
        set((state) => ({
          hsnCodes: state.hsnCodes.filter((h) => h.id !== id),
        }));
      },

      upsertProductMeta: (meta) => {
        set((state) => ({
          productMeta: { ...state.productMeta, [meta.product_id]: meta },
        }));
      },

      bulkUpsertProductMeta: (rows) => {
        set((state) => {
          const next = { ...state.productMeta };
          for (const row of rows) {
            next[row.product_id] = { ...(next[row.product_id] || {}), ...row };
          }
          return { productMeta: next };
        });
      },

      addCustomer: (data) => {
        const stateInfo = findStateByCode(data.state_code) || findStateByName(data.state);
        const customer: ErpCustomer = {
          id: makeId('cust'),
          name: data.name.trim(),
          business_name: (data.business_name || '').trim(),
          gstin: (data.gstin || '').trim().toUpperCase(),
          customer_type: data.customer_type || (data.gstin ? 'b2b' : 'b2c'),
          phone: (data.phone || '').trim(),
          email: (data.email || '').trim().toLowerCase(),
          billing_address: (data.billing_address || '').trim(),
          shipping_address: (data.shipping_address || data.billing_address || '').trim(),
          state: stateInfo?.name || data.state || 'Delhi',
          state_code: stateInfo?.code || data.state_code || '07',
          pin_code: (data.pin_code || '').trim(),
          opening_balance: round2(Number(data.opening_balance) || 0),
          advance_balance: round2(Number(data.advance_balance) || 0),
          created_at: new Date().toISOString(),
        };
        set((state) => ({
          customers: [customer, ...state.customers],
          auditLogs: [
            makeAudit('customer', customer.id, 'created', `Added customer ${customer.name}`, state.settings.active_role),
            ...state.auditLogs,
          ].slice(0, 500),
        }));
        return customer;
      },

      updateCustomer: (id, patch) => {
        set((state) => ({
          customers: state.customers.map((c) => (c.id === id ? { ...c, ...patch } : c)),
          auditLogs: [
            makeAudit('customer', id, 'updated', `Updated customer profile`, state.settings.active_role),
            ...state.auditLogs,
          ].slice(0, 500),
        }));
      },

      addSupplier: (data) => {
        const stateInfo = findStateByCode(data.state_code) || findStateByName(data.state);
        const supplier: ErpSupplier = {
          id: makeId('sup'),
          name: data.name.trim(),
          business_name: (data.business_name || '').trim(),
          gstin: (data.gstin || '').trim().toUpperCase(),
          phone: (data.phone || '').trim(),
          email: (data.email || '').trim().toLowerCase(),
          address: (data.address || '').trim(),
          state: stateInfo?.name || data.state || 'Delhi',
          state_code: stateInfo?.code || data.state_code || '07',
          pin_code: (data.pin_code || '').trim(),
          opening_balance: round2(Number(data.opening_balance) || 0),
          advance_balance: round2(Number(data.advance_balance) || 0),
          bank_name: (data.bank_name || '').trim(),
          bank_account_number: (data.bank_account_number || '').trim(),
          bank_ifsc: (data.bank_ifsc || '').trim().toUpperCase(),
          created_at: new Date().toISOString(),
        };
        set((state) => ({
          suppliers: [supplier, ...state.suppliers],
          auditLogs: [
            makeAudit('supplier', supplier.id, 'created', `Added supplier ${supplier.name}`, state.settings.active_role),
            ...state.auditLogs,
          ].slice(0, 500),
        }));
        return supplier;
      },

      updateSupplier: (id, patch) => {
        set((state) => ({
          suppliers: state.suppliers.map((s) => (s.id === id ? { ...s, ...patch } : s)),
          auditLogs: [
            makeAudit('supplier', id, 'updated', `Updated supplier profile`, state.settings.active_role),
            ...state.auditLogs,
          ].slice(0, 500),
        }));
      },

      createDocument: (payload) => {
        const state = get();
        if (!payload.items || payload.items.length === 0) {
          return { ok: false, error: 'Add at least one line item.' };
        }
        if (!payload.party_name.trim()) {
          return { ok: false, error: 'Enter a customer or party name.' };
        }

        // Guard against duplicate invoice for the same ecommerce order
        if (
          payload.ecommerce_order_id &&
          (payload.doc_type === 'tax_invoice' || payload.doc_type === 'bill_of_supply')
        ) {
          const dup = state.documents.find(
            (d) =>
              d.ecommerce_order_id === payload.ecommerce_order_id &&
              (d.doc_type === 'tax_invoice' || d.doc_type === 'bill_of_supply') &&
              d.status !== 'cancelled'
          );
          if (dup) {
            return { ok: false, error: `Order already invoiced as ${dup.doc_number}.` };
          }
        }

        const issueDate = payload.issue_date || toIsoDate(new Date());
        const dueDateObj = new Date(issueDate);
        dueDateObj.setDate(dueDateObj.getDate() + (state.settings.default_payment_terms_days || 15));
        const dueDate = payload.due_date || toIsoDate(dueDateObj);

        const posInfo =
          findStateByCode(payload.place_of_supply_code) ||
          findStateByCode(state.settings.state_code) || { code: '07', name: 'Delhi' };

        const supplyType = determineSupplyType({
          sellerStateCode: state.settings.state_code,
          placeOfSupplyCode: posInfo.code,
          isExport: payload.is_export,
        });

        // Negative stock guard for tax invoices / bills of supply
        const affectsStock =
          payload.doc_type === 'tax_invoice' ||
          payload.doc_type === 'bill_of_supply' ||
          payload.doc_type === 'credit_note';

        if (
          (payload.doc_type === 'tax_invoice' || payload.doc_type === 'bill_of_supply') &&
          !payload.skip_stock_guard &&
          !state.settings.allow_negative_stock &&
          payload.catalogProducts
        ) {
          for (const item of payload.items) {
            if (!item.product_id) continue;
            const catProd = payload.catalogProducts.find((p) => p.id === item.product_id);
            const meta = state.productMeta[item.product_id];
            const available =
              meta?.stock_override !== undefined ? meta.stock_override : catProd?.stock_quantity ?? 0;
            if (item.quantity > available) {
              return {
                ok: false,
                error: `Insufficient stock for "${item.name}" (available: ${available}, requested: ${item.quantity}). Enable negative stock in Business Settings only if required.`,
              };
            }
          }
        }

        // Enrich line item unit_cost for accurate COGS
        const enrichedItems: ErpLineItemInput[] = payload.items.map((item) => {
          const meta = item.product_id ? state.productMeta[item.product_id] : undefined;
          return {
            ...item,
            unit_cost: item.unit_cost !== undefined ? item.unit_cost : meta?.purchase_price ?? 0,
          };
        });

        const calc = calculateDocumentTotals({
          items: enrichedItems,
          supplyType,
          isTaxInclusive: payload.is_tax_inclusive ?? state.settings.default_tax_inclusive,
          isBillOfSupply: payload.doc_type === 'bill_of_supply',
          invoiceDiscountPercent: payload.invoice_discount_percent,
          invoiceDiscountAmount: payload.invoice_discount_amount,
          shippingCharge: payload.shipping_charge,
          shippingGstRate: payload.shipping_gst_rate ?? 0,
          additionalCharges: payload.additional_charges,
          roundOffEnabled: state.settings.round_off_enabled,
        });

        const prefix = state.settings.prefixes[payload.doc_type] || 'RN-DOC';
        const existingNumbers = state.documents
          .filter((d) => d.doc_type === payload.doc_type)
          .map((d) => d.doc_number);

        const { docNumber, financialYear } = getNextUniqueNumber({
          prefix,
          date: issueDate,
          existingNumbers,
          formatTemplate: state.settings.number_format,
          fyStartMonth: state.settings.financial_year_start_month,
          startSequence: existingNumbers.length + 1,
        });

        const isPaidImmediately =
          payload.mark_paid &&
          (payload.doc_type === 'tax_invoice' || payload.doc_type === 'bill_of_supply');

        const doc: ErpDocument = {
          id: makeId('doc'),
          doc_type: payload.doc_type,
          doc_number: docNumber,
          financial_year: financialYear,
          issue_date: issueDate,
          due_date: dueDate,
          status: isPaidImmediately ? 'paid' : 'issued',
          source_channel: payload.source_channel || 'offline',
          ecommerce_order_id: payload.ecommerce_order_id,
          ecommerce_order_number: payload.ecommerce_order_number,
          customer_id: payload.customer_id,
          supplier_id: payload.supplier_id,
          source_document_id: payload.source_document_id,
          party_name: payload.party_name.trim(),
          party_business_name: (payload.party_business_name || '').trim(),
          party_gstin: (payload.party_gstin || '').trim().toUpperCase(),
          party_billing_address: (payload.party_billing_address || '').trim(),
          party_shipping_address: (payload.party_shipping_address || payload.party_billing_address || '').trim(),
          party_phone: (payload.party_phone || '').trim(),
          party_email: (payload.party_email || '').trim(),
          place_of_supply_state: posInfo.name,
          place_of_supply_code: posInfo.code,
          supply_type: supplyType,
          is_tax_inclusive: payload.is_tax_inclusive ?? state.settings.default_tax_inclusive,
          items: calc.items,
          subtotal: calc.subtotal,
          item_discount_total: calc.item_discount_total,
          invoice_discount_percent: calc.invoice_discount_percent,
          invoice_discount_amount: calc.invoice_discount_amount,
          taxable_value: calc.taxable_value,
          cgst_total: calc.cgst_total,
          sgst_total: calc.sgst_total,
          igst_total: calc.igst_total,
          shipping_charge: calc.shipping_charge,
          shipping_gst: calc.shipping_gst,
          additional_charges: calc.additional_charges,
          round_off: calc.round_off,
          grand_total: calc.grand_total,
          amount_paid: isPaidImmediately ? calc.grand_total : 0,
          balance_due: isPaidImmediately ? 0 : calc.grand_total,
          payment_method: payload.payment_method,
          notes: payload.notes || '',
          terms: payload.terms || state.settings.invoice_terms,
          created_at: new Date().toISOString(),
        };

        // Update stock + movements
        const nextProductMeta = { ...state.productMeta };
        const newMovements: ErpInventoryMovement[] = [];

        if (affectsStock) {
          const isReturn = payload.doc_type === 'credit_note';
          for (const item of doc.items) {
            if (!item.product_id) continue;
            const catProd = payload.catalogProducts?.find((p) => p.id === item.product_id);
            const existingMeta: ErpProductMeta = nextProductMeta[item.product_id] || {
              product_id: item.product_id,
              barcode: '',
              hsn_code: item.hsn_sac || '',
              purchase_price: item.unit_cost || 0,
              mrp: item.unit_price,
              gst_rate: item.gst_rate,
              tax_supply_type: item.supply_tax_category || 'taxable',
              unit: item.unit || 'PCS',
              opening_stock: catProd?.stock_quantity ?? 0,
              min_stock: state.settings.low_stock_threshold,
              max_stock: 500,
              default_supplier_id: '',
              location: 'Main Warehouse',
            };
            const current =
              existingMeta.stock_override !== undefined
                ? existingMeta.stock_override
                : catProd?.stock_quantity ?? 0;
            const delta = isReturn ? item.quantity : -item.quantity;
            const after = round2(current + delta);
            nextProductMeta[item.product_id] = { ...existingMeta, stock_override: after };
            newMovements.push({
              id: makeId('mov'),
              product_id: item.product_id,
              product_name: item.name,
              movement_type: isReturn ? 'sales_return' : 'sale',
              quantity_delta: delta,
              balance_after: after,
              unit_cost: item.unit_cost || 0,
              location: existingMeta.location,
              source_type: doc.doc_type,
              source_ref: doc.doc_number,
              reason: isReturn ? `Sales return via ${doc.doc_number}` : `Sold on ${doc.doc_number}`,
              created_at: new Date().toISOString(),
            });
          }
        }

        // Balanced Double-Entry Journals
        const newJournals: ErpJournalEntry[] = [...state.journalEntries];
        const newPayments: ErpPayment[] = [...state.payments];

        if (doc.doc_type === 'tax_invoice' || doc.doc_type === 'bill_of_supply') {
          const lines = buildSalesInvoiceJournal(doc);
          if (lines.length > 0) {
            newJournals.unshift(
              makeJournalEntry(newJournals, doc.issue_date, `Sales invoice ${doc.doc_number} (${doc.party_name})`, doc.doc_type, doc.id, lines)
            );
          }
        } else if (doc.doc_type === 'credit_note') {
          const lines = buildCreditNoteJournal(doc);
          if (lines.length > 0) {
            newJournals.unshift(
              makeJournalEntry(newJournals, doc.issue_date, `Credit note ${doc.doc_number} (${doc.party_name})`, 'credit_note', doc.id, lines)
            );
          }
        }

        if (isPaidImmediately && doc.grand_total > 0) {
          const { docNumber: recNumber } = getNextUniqueNumber({
            prefix: state.settings.prefixes.payment_receipt || 'RN-REC',
            date: issueDate,
            existingNumbers: newPayments.map((p) => p.receipt_number),
            startSequence: newPayments.length + 1,
          });
          const payment: ErpPayment = {
            id: makeId('pay'),
            receipt_number: recNumber,
            direction: 'incoming',
            party_type: 'customer',
            party_id: doc.customer_id,
            party_name: doc.party_name,
            payment_date: issueDate,
            amount: doc.grand_total,
            unallocated_advance: 0,
            payment_method: payload.payment_method || 'upi',
            payment_kind: 'invoice_payment',
            allocation_mode: 'manual',
            reference_number: doc.doc_number,
            allocations: [
              {
                id: makeId('alloc'),
                payment_id: '',
                target_type: 'sales_document',
                target_id: doc.id,
                target_number: doc.doc_number,
                allocated_amount: doc.grand_total,
                created_at: new Date().toISOString(),
              },
            ],
            notes: `Immediate settlement for ${doc.doc_number}`,
            created_at: new Date().toISOString(),
          };
          payment.allocations[0].payment_id = payment.id;
          newPayments.unshift(payment);
          const payLines = buildCustomerPaymentJournal(payment);
          newJournals.unshift(
            makeJournalEntry(newJournals, issueDate, `Payment ${recNumber} for ${doc.doc_number}`, 'payment', payment.id, payLines)
          );
        }

        set((prev) => ({
          documents: [doc, ...prev.documents],
          productMeta: nextProductMeta,
          inventoryMovements: [...newMovements, ...prev.inventoryMovements],
          payments: newPayments,
          journalEntries: newJournals,
          auditLogs: [
            makeAudit(doc.doc_type, doc.doc_number, 'issued', `Issued ${doc.doc_number} for ₹${doc.grand_total.toLocaleString('en-IN')}`, prev.settings.active_role),
            ...prev.auditLogs,
          ].slice(0, 500),
        }));

        return { ok: true, doc };
      },

      convertDocument: (sourceId, targetType, catalogProducts) => {
        const source = get().documents.find((d) => d.id === sourceId);
        if (!source) return { ok: false, error: 'Source document not found.' };
        if (source.status === 'cancelled') {
          return { ok: false, error: 'Cancelled documents cannot be converted.' };
        }

        const result = get().createDocument({
          doc_type: targetType,
          source_channel: 'converted',
          customer_id: source.customer_id,
          supplier_id: source.supplier_id,
          source_document_id: source.id,
          party_name: source.party_name,
          party_business_name: source.party_business_name,
          party_gstin: source.party_gstin,
          party_billing_address: source.party_billing_address,
          party_shipping_address: source.party_shipping_address,
          party_phone: source.party_phone,
          party_email: source.party_email,
          place_of_supply_code: source.place_of_supply_code,
          is_export: source.supply_type === 'export',
          is_tax_inclusive: source.is_tax_inclusive,
          items: source.items.map((i) => ({
            id: makeId('ln'),
            product_id: i.product_id,
            name: i.name,
            description: i.description,
            hsn_sac: i.hsn_sac,
            quantity: i.quantity,
            unit: i.unit,
            unit_price: i.unit_price,
            unit_cost: i.unit_cost,
            discount_percent: i.discount_percent,
            gst_rate: i.gst_rate,
            supply_tax_category: i.supply_tax_category,
          })),
          invoice_discount_percent: source.invoice_discount_percent,
          invoice_discount_amount:
            source.invoice_discount_percent > 0 ? 0 : source.invoice_discount_amount,
          shipping_charge: source.shipping_charge,
          additional_charges: source.additional_charges,
          notes: `Converted from ${source.doc_number}. ${source.notes}`.trim(),
          terms: source.terms,
          catalogProducts,
        });

        if (result.ok && result.doc) {
          set((state) => ({
            documents: state.documents.map((d) =>
              d.id === source.id
                ? {
                    ...d,
                    converted_to_id: result.doc!.id,
                    status:
                      targetType === 'credit_note' ? d.status : 'converted',
                  }
                : d
            ),
            auditLogs: [
              makeAudit('document', source.doc_number, 'converted', `Converted ${source.doc_number} -> ${result.doc!.doc_number}`, state.settings.active_role),
              ...state.auditLogs,
            ].slice(0, 500),
          }));
        }

        return result;
      },

      cancelDocument: (docId, reason) => {
        const state = get();
        const doc = state.documents.find((d) => d.id === docId);
        if (!doc) return { ok: false, error: 'Document not found.' };
        if (doc.status === 'cancelled') return { ok: false, error: 'Already cancelled.' };

        // Preserve original document; reverse journal entries & restore stock!
        const originalJournals = state.journalEntries.filter(
          (j) => j.source_id === doc.id && !j.is_reversal
        );
        const nextJournals = [...state.journalEntries];
        for (const orig of originalJournals) {
          nextJournals.unshift(
            makeJournalEntry(
              nextJournals,
              toIsoDate(new Date()),
              `Reversal for cancelled ${doc.doc_number}: ${reason}`,
              doc.doc_type,
              doc.id,
              buildReversalLines(orig),
              orig.id
            )
          );
        }

        const nextMeta = { ...state.productMeta };
        const restoreMovements: ErpInventoryMovement[] = [];
        if (doc.doc_type === 'tax_invoice' || doc.doc_type === 'bill_of_supply') {
          for (const item of doc.items) {
            if (!item.product_id || !nextMeta[item.product_id]) continue;
            const current = nextMeta[item.product_id].stock_override ?? 0;
            const after = round2(current + item.quantity);
            nextMeta[item.product_id] = { ...nextMeta[item.product_id], stock_override: after };
            restoreMovements.push({
              id: makeId('mov'),
              product_id: item.product_id,
              product_name: item.name,
              movement_type: 'sales_return',
              quantity_delta: item.quantity,
              balance_after: after,
              unit_cost: item.unit_cost || 0,
              location: nextMeta[item.product_id].location,
              source_type: 'cancellation',
              source_ref: doc.doc_number,
              reason: `Stock restored — ${doc.doc_number} cancelled: ${reason}`,
              created_at: new Date().toISOString(),
            });
          }
        }

        set((prev) => ({
          documents: prev.documents.map((d) =>
            d.id === docId
              ? {
                  ...d,
                  status: 'cancelled',
                  balance_due: 0,
                  cancellation_reason: reason.trim() || 'Cancelled by administrator',
                  cancelled_at: new Date().toISOString(),
                }
              : d
          ),
          productMeta: nextMeta,
          inventoryMovements: [...restoreMovements, ...prev.inventoryMovements],
          journalEntries: nextJournals,
          auditLogs: [
            makeAudit(doc.doc_type, doc.doc_number, 'cancelled', `Cancelled ${doc.doc_number}: ${reason}`, prev.settings.active_role),
            ...prev.auditLogs,
          ].slice(0, 500),
        }));

        return { ok: true };
      },

      createPurchase: (payload) => {
        const state = get();
        const supplier = state.suppliers.find((s) => s.id === payload.supplier_id);
        if (!supplier) return { ok: false, error: 'Select a valid supplier.' };
        if (!payload.supplier_invoice_number.trim()) {
          return { ok: false, error: 'Enter the supplier invoice number.' };
        }
        if (payload.items.length === 0) {
          return { ok: false, error: 'Add at least one purchase item.' };
        }

        const dup = state.purchases.find(
          (p) =>
            p.supplier_id === supplier.id &&
            p.supplier_invoice_number.trim().toUpperCase() ===
              payload.supplier_invoice_number.trim().toUpperCase() &&
            p.status !== 'cancelled'
        );
        if (dup) {
          return {
            ok: false,
            error: `Supplier invoice ${payload.supplier_invoice_number} is already recorded (${dup.purchase_number}).`,
          };
        }

        const pDate = payload.purchase_date || toIsoDate(new Date());
        const dueDateObj = new Date(pDate);
        dueDateObj.setDate(dueDateObj.getDate() + 30);
        const posCode = payload.place_of_supply_code || supplier.state_code || state.settings.state_code;
        const supplyType =
          posCode === state.settings.state_code ? 'intra_state' : 'inter_state';

        const calculatedItems = payload.items.map((item) => {
          const qty = Math.max(0.001, Number(item.quantity) || 0);
          const cost = Math.max(0, Number(item.unit_cost) || 0);
          const disc = Math.max(0, Number(item.discount_amount) || 0);
          const taxable = round2(Math.max(0, qty * cost - disc));
          const tax = round2((taxable * (Number(item.gst_rate) || 0)) / 100);
          const cgst = supplyType === 'intra_state' ? round2(tax / 2) : 0;
          const sgst = supplyType === 'intra_state' ? round2(tax - cgst) : 0;
          const igst = supplyType === 'inter_state' ? tax : 0;
          return {
            id: makeId('pitem'),
            product_id: item.product_id,
            name: item.name,
            hsn_sac: item.hsn_sac || '',
            quantity: qty,
            unit: item.unit || 'PCS',
            unit_cost: cost,
            discount_amount: disc,
            taxable_value: taxable,
            gst_rate: Number(item.gst_rate) || 0,
            cgst,
            sgst,
            igst,
            line_total: round2(taxable + cgst + sgst + igst),
          };
        });

        const taxableValue = round2(calculatedItems.reduce((s, i) => s + i.taxable_value, 0));
        const cgstTotal = round2(calculatedItems.reduce((s, i) => s + i.cgst, 0));
        const sgstTotal = round2(calculatedItems.reduce((s, i) => s + i.sgst, 0));
        const igstTotal = round2(calculatedItems.reduce((s, i) => s + i.igst, 0));
        const grandTotal = round2(taxableValue + cgstTotal + sgstTotal + igstTotal);

        const { docNumber } = getNextUniqueNumber({
          prefix: state.settings.prefixes.purchase_invoice || 'RN-PUR',
          date: pDate,
          existingNumbers: state.purchases.map((p) => p.purchase_number),
          formatTemplate: state.settings.number_format,
          startSequence: state.purchases.length + 1,
        });

        const purchase: ErpPurchase = {
          id: makeId('pur'),
          purchase_number: docNumber,
          supplier_id: supplier.id,
          supplier_name: supplier.business_name || supplier.name,
          supplier_gstin: supplier.gstin,
          supplier_invoice_number: payload.supplier_invoice_number.trim(),
          purchase_date: pDate,
          due_date: payload.due_date || toIsoDate(dueDateObj),
          source_po_id: payload.source_po_id,
          place_of_supply_code: posCode,
          supply_type: supplyType,
          status: payload.mark_paid ? 'paid' : 'confirmed',
          items: calculatedItems,
          taxable_value: taxableValue,
          cgst_total: cgstTotal,
          sgst_total: sgstTotal,
          igst_total: igstTotal,
          grand_total: grandTotal,
          amount_paid: payload.mark_paid ? grandTotal : 0,
          balance_due: payload.mark_paid ? 0 : grandTotal,
          itc_eligibility: payload.itc_eligibility || 'review_required',
          notes: payload.notes || '',
          created_at: new Date().toISOString(),
        };

        // Update inventory & purchase price automatically
        const nextMeta = { ...state.productMeta };
        const newMovements: ErpInventoryMovement[] = [];
        for (const item of purchase.items) {
          if (!item.product_id) continue;
          const catProd = payload.catalogProducts?.find((p) => p.id === item.product_id);
          const existingMeta: ErpProductMeta = nextMeta[item.product_id] || {
            product_id: item.product_id,
            barcode: '',
            hsn_code: item.hsn_sac,
            purchase_price: item.unit_cost,
            mrp: catProd?.price || item.unit_cost,
            gst_rate: item.gst_rate,
            tax_supply_type: 'taxable',
            unit: item.unit,
            opening_stock: catProd?.stock_quantity ?? 0,
            min_stock: state.settings.low_stock_threshold,
            max_stock: 500,
            default_supplier_id: supplier.id,
            location: 'Main Warehouse',
          };
          const current =
            existingMeta.stock_override !== undefined
              ? existingMeta.stock_override
              : catProd?.stock_quantity ?? 0;
          const after = round2(current + item.quantity);
          // Weighted average cost update
          const totalVal = current * existingMeta.purchase_price + item.quantity * item.unit_cost;
          const avgCost = after > 0 ? round2(totalVal / after) : item.unit_cost;
          nextMeta[item.product_id] = {
            ...existingMeta,
            stock_override: after,
            purchase_price:
              state.settings.inventory_valuation_method === 'weighted_average'
                ? avgCost
                : item.unit_cost,
            default_supplier_id: supplier.id,
          };
          newMovements.push({
            id: makeId('mov'),
            product_id: item.product_id,
            product_name: item.name,
            movement_type: 'purchase',
            quantity_delta: item.quantity,
            balance_after: after,
            unit_cost: item.unit_cost,
            location: existingMeta.location,
            source_type: 'purchase',
            source_ref: purchase.purchase_number,
            reason: `Purchased from ${supplier.name} (Inv ${purchase.supplier_invoice_number})`,
            created_at: new Date().toISOString(),
          });
        }

        const nextJournals = [...state.journalEntries];
        nextJournals.unshift(
          makeJournalEntry(
            nextJournals,
            pDate,
            `Purchase ${purchase.purchase_number} from ${purchase.supplier_name}`,
            'purchase',
            purchase.id,
            buildPurchaseJournal(purchase)
          )
        );

        const nextPayments = [...state.payments];
        if (payload.mark_paid && grandTotal > 0) {
          const { docNumber: recNumber } = getNextUniqueNumber({
            prefix: 'RN-PAY',
            date: pDate,
            existingNumbers: nextPayments.map((p) => p.receipt_number),
            startSequence: nextPayments.length + 1,
          });
          const pay: ErpPayment = {
            id: makeId('pay'),
            receipt_number: recNumber,
            direction: 'outgoing',
            party_type: 'supplier',
            party_id: supplier.id,
            party_name: purchase.supplier_name,
            payment_date: pDate,
            amount: grandTotal,
            unallocated_advance: 0,
            payment_method: payload.payment_method || 'bank_transfer',
            payment_kind: 'invoice_payment',
            allocation_mode: 'manual',
            reference_number: purchase.supplier_invoice_number,
            allocations: [
              {
                id: makeId('alloc'),
                payment_id: '',
                target_type: 'purchase',
                target_id: purchase.id,
                target_number: purchase.purchase_number,
                allocated_amount: grandTotal,
                created_at: new Date().toISOString(),
              },
            ],
            notes: `Settled on entry for ${purchase.purchase_number}`,
            created_at: new Date().toISOString(),
          };
          pay.allocations[0].payment_id = pay.id;
          nextPayments.unshift(pay);
          nextJournals.unshift(
            makeJournalEntry(nextJournals, pDate, `Supplier payment ${recNumber}`, 'payment', pay.id, buildSupplierPaymentJournal(pay))
          );
        }

        set((prev) => ({
          purchases: [purchase, ...prev.purchases],
          productMeta: nextMeta,
          inventoryMovements: [...newMovements, ...prev.inventoryMovements],
          payments: nextPayments,
          journalEntries: nextJournals,
          documents: payload.source_po_id
            ? prev.documents.map((d) =>
                d.id === payload.source_po_id ? { ...d, status: 'converted' } : d
              )
            : prev.documents,
          auditLogs: [
            makeAudit('purchase', purchase.purchase_number, 'created', `Recorded purchase ${purchase.purchase_number} (₹${grandTotal.toLocaleString('en-IN')})`, prev.settings.active_role),
            ...prev.auditLogs,
          ].slice(0, 500),
        }));

        return { ok: true, purchase };
      },

      updatePurchaseItcStatus: (id, status) => {
        set((state) => ({
          purchases: state.purchases.map((p) => (p.id === id ? { ...p, itc_eligibility: status } : p)),
          auditLogs: [
            makeAudit('purchase', id, 'itc_reviewed', `Set ITC status to ${status}`, state.settings.active_role),
            ...state.auditLogs,
          ].slice(0, 500),
        }));
      },

      returnPurchase: (purchaseId, reason) => {
        const state = get();
        const purchase = state.purchases.find((p) => p.id === purchaseId);
        if (!purchase) return { ok: false, error: 'Purchase not found.' };
        if (purchase.status === 'returned' || purchase.status === 'cancelled') {
          return { ok: false, error: 'Purchase already returned or cancelled.' };
        }

        const nextMeta = { ...state.productMeta };
        const movements: ErpInventoryMovement[] = [];
        for (const item of purchase.items) {
          if (!item.product_id || !nextMeta[item.product_id]) continue;
          const cur = nextMeta[item.product_id].stock_override ?? 0;
          const after = round2(cur - item.quantity);
          if (after < 0 && !state.settings.allow_negative_stock) {
            return { ok: false, error: `Cannot return "${item.name}" — insufficient stock (${cur}).` };
          }
          nextMeta[item.product_id] = { ...nextMeta[item.product_id], stock_override: after };
          movements.push({
            id: makeId('mov'),
            product_id: item.product_id,
            product_name: item.name,
            movement_type: 'purchase_return',
            quantity_delta: -item.quantity,
            balance_after: after,
            unit_cost: item.unit_cost,
            location: nextMeta[item.product_id].location,
            source_type: 'purchase_return',
            source_ref: purchase.purchase_number,
            reason: reason || `Returned to ${purchase.supplier_name}`,
            created_at: new Date().toISOString(),
          });
        }

        const origJournal = state.journalEntries.find(
          (j) => j.source_id === purchase.id && j.source_type === 'purchase' && !j.is_reversal
        );
        const nextJournals = [...state.journalEntries];
        if (origJournal) {
          nextJournals.unshift(
            makeJournalEntry(
              nextJournals,
              toIsoDate(new Date()),
              `Purchase return reversal for ${purchase.purchase_number}`,
              'purchase_return',
              purchase.id,
              buildReversalLines(origJournal),
              origJournal.id
            )
          );
        }

        set((prev) => ({
          purchases: prev.purchases.map((p) =>
            p.id === purchaseId ? { ...p, status: 'returned', balance_due: 0 } : p
          ),
          productMeta: nextMeta,
          inventoryMovements: [...movements, ...prev.inventoryMovements],
          journalEntries: nextJournals,
          auditLogs: [
            makeAudit('purchase', purchase.purchase_number, 'returned', `Returned purchase ${purchase.purchase_number}: ${reason}`, prev.settings.active_role),
            ...prev.auditLogs,
          ].slice(0, 500),
        }));

        return { ok: true };
      },

      adjustStock: (params) => {
        const state = get();
        const existing = state.productMeta[params.product_id];
        const current =
          existing?.stock_override !== undefined ? existing.stock_override : params.current_stock;
        const after = round2(current + params.quantity_delta);

        if (after < 0 && !state.settings.allow_negative_stock) {
          return {
            ok: false,
            error: `Adjustment would result in negative stock (${after}). Enable negative stock in Business Settings if required.`,
          };
        }

        const meta: ErpProductMeta = existing
          ? { ...existing, stock_override: after, location: params.location || existing.location }
          : {
              product_id: params.product_id,
              barcode: '',
              hsn_code: '',
              purchase_price: params.unit_cost || 0,
              mrp: 0,
              gst_rate: state.settings.default_gst_rate,
              tax_supply_type: 'taxable',
              unit: 'PCS',
              opening_stock: current,
              min_stock: state.settings.low_stock_threshold,
              max_stock: 500,
              default_supplier_id: '',
              location: params.location || 'Main Warehouse',
              stock_override: after,
            };

        const mov: ErpInventoryMovement = {
          id: makeId('mov'),
          product_id: params.product_id,
          product_name: params.product_name,
          movement_type: params.movement_type,
          quantity_delta: params.quantity_delta,
          balance_after: after,
          unit_cost: params.unit_cost ?? meta.purchase_price,
          location: meta.location,
          source_type: 'manual_adjustment',
          source_ref: params.movement_type.toUpperCase(),
          reason: params.reason.trim() || 'Manual stock adjustment',
          created_at: new Date().toISOString(),
        };

        set((prev) => ({
          productMeta: { ...prev.productMeta, [params.product_id]: meta },
          inventoryMovements: [mov, ...prev.inventoryMovements],
          auditLogs: [
            makeAudit('inventory', params.product_id, params.movement_type, `${params.product_name}: ${params.quantity_delta > 0 ? '+' : ''}${params.quantity_delta} (balance ${after})`, prev.settings.active_role),
            ...prev.auditLogs,
          ].slice(0, 500),
        }));

        return { ok: true, balance_after: after };
      },

      transferStock: ({ product_id, product_name, current_stock, quantity, from_location, to_location, reason }) => {
        if (quantity <= 0) return { ok: false, error: 'Transfer quantity must be greater than zero.' };
        const state = get();
        const now = new Date().toISOString();
        const meta = state.productMeta[product_id];
        const balance = meta?.stock_override !== undefined ? meta.stock_override : current_stock;
        if (quantity > balance && !state.settings.allow_negative_stock) {
          return { ok: false, error: `Insufficient stock to transfer (${balance} available).` };
        }
        const outMov: ErpInventoryMovement = {
          id: makeId('mov'),
          product_id,
          product_name,
          movement_type: 'transfer_out',
          quantity_delta: -quantity,
          balance_after: round2(balance - quantity),
          unit_cost: meta?.purchase_price || 0,
          location: from_location,
          source_type: 'transfer',
          source_ref: `${from_location} -> ${to_location}`,
          reason: reason || `Transferred to ${to_location}`,
          created_at: now,
        };
        const inMov: ErpInventoryMovement = {
          id: makeId('mov'),
          product_id,
          product_name,
          movement_type: 'transfer_in',
          quantity_delta: quantity,
          balance_after: balance,
          unit_cost: meta?.purchase_price || 0,
          location: to_location,
          source_type: 'transfer',
          source_ref: `${from_location} -> ${to_location}`,
          reason: reason || `Transferred from ${from_location}`,
          created_at: now,
        };
        set((prev) => ({
          productMeta: meta
            ? { ...prev.productMeta, [product_id]: { ...meta, location: to_location } }
            : prev.productMeta,
          inventoryMovements: [inMov, outMov, ...prev.inventoryMovements],
          auditLogs: [
            makeAudit('inventory', product_id, 'transfer', `Transferred ${quantity} of ${product_name}: ${from_location} -> ${to_location}`, prev.settings.active_role),
            ...prev.auditLogs,
          ].slice(0, 500),
        }));
        return { ok: true };
      },

      recordCustomerPayment: (params) => {
        const state = get();
        const customer = state.customers.find((c) => c.id === params.customer_id);
        if (!customer) return { ok: false, error: 'Select a valid customer.' };
        const amount = round2(Number(params.amount) || 0);
        if (amount <= 0) return { ok: false, error: 'Payment amount must be greater than zero.' };

        if (params.idempotency_key) {
          const dup = state.payments.find((p) => p.idempotency_key === params.idempotency_key);
          if (dup) return { ok: true, payment: dup };
        }

        const pDate = params.payment_date || toIsoDate(new Date());
        const outstandingDocs = state.documents
          .filter(
            (d) =>
              d.customer_id === customer.id &&
              (d.doc_type === 'tax_invoice' || d.doc_type === 'bill_of_supply') &&
              d.status !== 'cancelled' &&
              d.balance_due > 0.001
          )
          .map((d) => ({ id: d.id, number: d.doc_number, date: d.issue_date, balance_due: d.balance_due }));

        const paymentId = makeId('pay');
        let allocations: ErpPayment['allocations'] = [];
        let unallocated = amount;

        if ((params.allocation_mode || 'fifo') === 'fifo') {
          const fifo = allocatePaymentFIFO(amount, outstandingDocs);
          allocations = fifo.allocations.map((a) => ({
            id: makeId('alloc'),
            payment_id: paymentId,
            target_type: 'sales_document',
            target_id: a.target_id,
            target_number: a.target_number,
            allocated_amount: a.allocated_amount,
            created_at: new Date().toISOString(),
          }));
          unallocated = fifo.unallocated_advance;
        } else if (params.manual_allocations && params.manual_allocations.length > 0) {
          let sum = 0;
          for (const ma of params.manual_allocations) {
            const doc = state.documents.find((d) => d.id === ma.document_id);
            const take = round2(Math.min(Math.max(0, ma.amount), doc?.balance_due ?? 0));
            if (doc && take > 0) {
              sum = round2(sum + take);
              allocations.push({
                id: makeId('alloc'),
                payment_id: paymentId,
                target_type: 'sales_document',
                target_id: doc.id,
                target_number: doc.doc_number,
                allocated_amount: take,
                created_at: new Date().toISOString(),
              });
            }
          }
          if (sum > amount) {
            return { ok: false, error: 'Manual allocations exceed payment amount.' };
          }
          unallocated = round2(amount - sum);
        }

        const { docNumber: recNumber } = getNextUniqueNumber({
          prefix: state.settings.prefixes.payment_receipt || 'RN-REC',
          date: pDate,
          existingNumbers: state.payments.map((p) => p.receipt_number),
          startSequence: state.payments.length + 1,
        });

        const payment: ErpPayment = {
          id: paymentId,
          receipt_number: recNumber,
          direction: 'incoming',
          party_type: 'customer',
          party_id: customer.id,
          party_name: customer.business_name || customer.name,
          payment_date: pDate,
          amount,
          unallocated_advance: unallocated,
          payment_method: params.payment_method,
          payment_kind: allocations.length === 0 ? 'advance' : 'invoice_payment',
          allocation_mode: params.allocation_mode || 'fifo',
          reference_number: params.reference_number || '',
          idempotency_key: params.idempotency_key,
          allocations,
          notes: params.notes || '',
          created_at: new Date().toISOString(),
        };

        const allocMap = new Map(allocations.map((a) => [a.target_id, a.allocated_amount]));
        const nextDocs = state.documents.map((d) => {
          const add = allocMap.get(d.id);
          if (!add) return d;
          const paid = round2(d.amount_paid + add);
          const due = round2(Math.max(0, d.grand_total - paid));
          return {
            ...d,
            amount_paid: paid,
            balance_due: due,
            status: due <= 0.01 ? ('paid' as const) : ('partially_paid' as const),
          };
        });

        const nextJournals = [...state.journalEntries];
        nextJournals.unshift(
          makeJournalEntry(
            nextJournals,
            pDate,
            `Customer receipt ${recNumber} from ${payment.party_name} (${payment.allocation_mode.toUpperCase()})`,
            'payment',
            payment.id,
            buildCustomerPaymentJournal(payment)
          )
        );

        set((prev) => ({
          payments: [payment, ...prev.payments],
          documents: nextDocs,
          customers: prev.customers.map((c) =>
            c.id === customer.id
              ? { ...c, advance_balance: round2(c.advance_balance + unallocated) }
              : c
          ),
          journalEntries: nextJournals,
          auditLogs: [
            makeAudit('payment', recNumber, 'received', `Received ₹${amount.toLocaleString('en-IN')} from ${customer.name} (${allocations.length} invoice(s) allocated, ₹${unallocated} advance)`, prev.settings.active_role),
            ...prev.auditLogs,
          ].slice(0, 500),
        }));

        return { ok: true, payment };
      },

      recordSupplierPayment: (params) => {
        const state = get();
        const supplier = state.suppliers.find((s) => s.id === params.supplier_id);
        if (!supplier) return { ok: false, error: 'Select a valid supplier.' };
        const amount = round2(Number(params.amount) || 0);
        if (amount <= 0) return { ok: false, error: 'Payment amount must be greater than zero.' };

        const pDate = params.payment_date || toIsoDate(new Date());
        const outstanding = state.purchases
          .filter((p) => p.supplier_id === supplier.id && p.status !== 'cancelled' && p.status !== 'returned' && p.balance_due > 0.001)
          .map((p) => ({ id: p.id, number: p.purchase_number, date: p.purchase_date, balance_due: p.balance_due }));

        const paymentId = makeId('pay');
        const fifo = allocatePaymentFIFO(amount, outstanding);
        const allocations: ErpPayment['allocations'] = fifo.allocations.map((a) => ({
          id: makeId('alloc'),
          payment_id: paymentId,
          target_type: 'purchase',
          target_id: a.target_id,
          target_number: a.target_number,
          allocated_amount: a.allocated_amount,
          created_at: new Date().toISOString(),
        }));

        const { docNumber: recNumber } = getNextUniqueNumber({
          prefix: 'RN-PAY',
          date: pDate,
          existingNumbers: state.payments.map((p) => p.receipt_number),
          startSequence: state.payments.length + 1,
        });

        const payment: ErpPayment = {
          id: paymentId,
          receipt_number: recNumber,
          direction: 'outgoing',
          party_type: 'supplier',
          party_id: supplier.id,
          party_name: supplier.business_name || supplier.name,
          payment_date: pDate,
          amount,
          unallocated_advance: fifo.unallocated_advance,
          payment_method: params.payment_method,
          payment_kind: allocations.length === 0 ? 'advance' : 'invoice_payment',
          allocation_mode: 'fifo',
          reference_number: params.reference_number || '',
          idempotency_key: params.idempotency_key,
          allocations,
          notes: params.notes || '',
          created_at: new Date().toISOString(),
        };

        const allocMap = new Map(allocations.map((a) => [a.target_id, a.allocated_amount]));
        const nextPurchases = state.purchases.map((p) => {
          const add = allocMap.get(p.id);
          if (!add) return p;
          const paid = round2(p.amount_paid + add);
          const due = round2(Math.max(0, p.grand_total - paid));
          return {
            ...p,
            amount_paid: paid,
            balance_due: due,
            status: due <= 0.01 ? ('paid' as const) : ('partially_paid' as const),
          };
        });

        const nextJournals = [...state.journalEntries];
        nextJournals.unshift(
          makeJournalEntry(
            nextJournals,
            pDate,
            `Supplier payout ${recNumber} to ${payment.party_name} (FIFO)`,
            'payment',
            payment.id,
            buildSupplierPaymentJournal(payment)
          )
        );

        set((prev) => ({
          payments: [payment, ...prev.payments],
          purchases: nextPurchases,
          suppliers: prev.suppliers.map((s) =>
            s.id === supplier.id
              ? { ...s, advance_balance: round2(s.advance_balance + fifo.unallocated_advance) }
              : s
          ),
          journalEntries: nextJournals,
          auditLogs: [
            makeAudit('payment', recNumber, 'paid', `Paid ₹${amount.toLocaleString('en-IN')} to ${supplier.name}`, prev.settings.active_role),
            ...prev.auditLogs,
          ].slice(0, 500),
        }));

        return { ok: true, payment };
      },

      addExpense: (data) => {
        const state = get();
        const base = round2(Math.max(0, Number(data.amount) || 0));
        const gstRate = Math.max(0, Number(data.gst_rate) || 0);
        const gstAmount = round2((base * gstRate) / 100);
        const totalAmount = round2(base + gstAmount);
        const supplier = data.supplier_id
          ? state.suppliers.find((s) => s.id === data.supplier_id)
          : undefined;

        const { docNumber } = getNextUniqueNumber({
          prefix: state.settings.prefixes.expense || 'RN-EXP',
          date: data.expense_date,
          existingNumbers: state.expenses.map((e) => e.expense_number),
          startSequence: state.expenses.length + 1,
        });

        const expense: ErpExpense = {
          id: makeId('exp'),
          expense_number: docNumber,
          expense_date: data.expense_date,
          category: data.category,
          description: data.description.trim(),
          supplier_id: supplier?.id,
          supplier_name: supplier?.business_name || supplier?.name,
          amount: base,
          gst_rate: gstRate,
          gst_amount: gstAmount,
          total_amount: totalAmount,
          payment_method: data.payment_method,
          receipt_name: data.receipt_name,
          notes: data.notes || '',
          created_at: new Date().toISOString(),
        };

        const nextJournals = [...state.journalEntries];
        nextJournals.unshift(
          makeJournalEntry(
            nextJournals,
            expense.expense_date,
            `Expense ${docNumber}: ${expense.description}`,
            'expense',
            expense.id,
            buildExpenseJournal(expense)
          )
        );

        set((prev) => ({
          expenses: [expense, ...prev.expenses],
          journalEntries: nextJournals,
          auditLogs: [
            makeAudit('expense', docNumber, 'created', `Recorded expense ${expense.description} (₹${totalAmount.toLocaleString('en-IN')})`, prev.settings.active_role),
            ...prev.auditLogs,
          ].slice(0, 500),
        }));

        return expense;
      },

      addIncomeEntry: (data) => {
        const entry: ErpIncomeEntry = {
          id: makeId('inc'),
          entry_date: data.entry_date,
          category: data.category,
          description: data.description.trim(),
          amount: round2(Math.max(0, data.amount)),
          payment_method: data.payment_method,
          created_at: new Date().toISOString(),
        };
        set((prev) => {
          const nextJournals = [...prev.journalEntries];
          nextJournals.unshift(
            makeJournalEntry(
              nextJournals,
              entry.entry_date,
              `Other income: ${entry.description}`,
              'income',
              entry.id,
              buildOtherIncomeJournal(entry)
            )
          );
          return {
            incomeEntries: [entry, ...prev.incomeEntries],
            journalEntries: nextJournals,
            auditLogs: [
              makeAudit('income', entry.id, 'created', `Recorded ${entry.category}: ₹${entry.amount.toLocaleString('en-IN')}`, prev.settings.active_role),
              ...prev.auditLogs,
            ].slice(0, 500),
          };
        });
        return entry;
      },

      saveReconciliationBatch: (batch) => {
        const saved: ErpReconciliationBatch = {
          ...batch,
          id: makeId('recb'),
          created_at: new Date().toISOString(),
        };
        set((prev) => ({
          reconciliationBatches: [saved, ...prev.reconciliationBatches],
          auditLogs: [
            makeAudit('reconciliation', saved.id, 'created', `GST reconciliation "${saved.batch_name}" (${saved.matched_count} matched, ${saved.mismatched_count} mismatched)`, prev.settings.active_role),
            ...prev.auditLogs,
          ].slice(0, 500),
        }));
        return saved;
      },

      addDocumentFile: (file) => {
        const saved: ErpDocumentFile = {
          ...file,
          id: makeId('file'),
          created_at: new Date().toISOString(),
        };
        set((prev) => ({
          documentFiles: [saved, ...prev.documentFiles],
          auditLogs: [
            makeAudit('document_file', saved.id, 'uploaded', `Added document "${saved.title}"`, prev.settings.active_role),
            ...prev.auditLogs,
          ].slice(0, 500),
        }));
        return saved;
      },

      removeDocumentFile: (id) => {
        set((prev) => ({
          documentFiles: prev.documentFiles.filter((f) => f.id !== id),
        }));
      },

      syncEcommerceOrder: (order, catalogProducts) => {
        const state = get();
        const existing = state.documents.find(
          (d) =>
            d.ecommerce_order_id === order.id &&
            (d.doc_type === 'tax_invoice' || d.doc_type === 'bill_of_supply') &&
            d.status !== 'cancelled'
        );
        if (existing) {
          return { ok: true, doc: existing, alreadySynced: true };
        }

        const matchedState = order.customer_state
          ? findStateByName(order.customer_state)
          : undefined;
        const resolvedStateName = matchedState?.name || order.customer_state || state.settings.state;
        const resolvedStateCode = matchedState?.code || state.settings.state_code;

        // Find or create customer record linked by email or phone
        let customer = state.customers.find(
          (c) =>
            (c.email &&
              order.customer_email &&
              c.email.toLowerCase() === order.customer_email.toLowerCase()) ||
            (c.phone && order.customer_phone && c.phone.trim() === order.customer_phone.trim())
        );
        if (!customer) {
          customer = get().addCustomer({
            name: order.customer_name || 'Online Customer',
            business_name: '',
            gstin: '',
            customer_type: 'b2c',
            phone: order.customer_phone || '',
            email: order.customer_email || '',
            billing_address: order.shipping_address || '',
            shipping_address: order.shipping_address || '',
            state: resolvedStateName,
            state_code: resolvedStateCode,
            pin_code: order.customer_pin_code || '',
            opening_balance: 0,
          });
        }

        const lineItems: ErpLineItemInput[] = order.items.map((item) => {
          const catMatch =
            (item.product_id
              ? catalogProducts.find((p) => p.id === item.product_id)
              : undefined) ||
            catalogProducts.find((p) => p.name.toLowerCase() === item.name.toLowerCase());
          const meta = catMatch ? state.productMeta[catMatch.id] : undefined;
          return {
            id: makeId('ln'),
            product_id: catMatch?.id || item.product_id,
            name: item.name,
            hsn_sac: meta?.hsn_code || '8306',
            quantity: item.quantity,
            unit: meta?.unit || 'PCS',
            unit_price: item.price,
            unit_cost: meta?.purchase_price || 0,
            discount_percent: 0,
            gst_rate: meta?.gst_rate ?? state.settings.default_gst_rate,
            supply_tax_category: meta?.tax_supply_type || 'taxable',
          };
        });

        const isPaid = order.payment_status === 'paid';
        const pm: ErpPaymentMethod = mapPaymentOptionToErpMethod(
          order.payment_option_label || '',
          order.payment_method
        );
        const paymentDisplay = order.payment_option_label || order.payment_method.toUpperCase();
        const noteParts = [`Synced from website order ${order.order_number} (${paymentDisplay})`];
        if (order.payment_reference) {
          noteParts.push(`Ref/UTR: ${order.payment_reference}`);
        }

        return get().createDocument({
          doc_type: 'tax_invoice',
          issue_date: order.created_at.slice(0, 10),
          source_channel: 'ecommerce',
          ecommerce_order_id: order.id,
          ecommerce_order_number: order.order_number,
          customer_id: customer.id,
          party_name: customer.name,
          party_business_name: customer.business_name || '',
          party_gstin: customer.gstin || '',
          party_phone: order.customer_phone || customer.phone || '',
          party_billing_address: order.shipping_address || '',
          party_shipping_address: order.shipping_address || '',
          party_email: order.customer_email || '',
          place_of_supply_code: matchedState?.code || customer.state_code || state.settings.state_code,
          is_tax_inclusive: true,
          items: lineItems,
          shipping_charge: order.shipping || 0,
          payment_method: pm,
          mark_paid: isPaid,
          notes: noteParts.join(' · '),
          catalogProducts,
          skip_stock_guard: Boolean(order.skip_stock_guard),
        });
      },

      resetErpTransactions: () => {
        set((prev) => ({
          documents: [],
          purchases: [],
          inventoryMovements: [],
          payments: [],
          expenses: [],
          incomeEntries: [],
          journalEntries: [],
          reconciliationBatches: [],
          documentFiles: [],
          auditLogs: [
            makeAudit('system', 'erp', 'reset', 'Cleared local ERP transaction records', prev.settings.active_role),
          ],
        }));
      },
    }),
    {
      name: 'rn-erp-store-v1',
    }
  )
);
