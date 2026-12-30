export type ErpRole = 'admin' | 'accountant' | 'sales_staff' | 'inventory_manager' | 'readonly';

export type GstRegistrationType = 'regular' | 'composition' | 'unregistered' | 'overseas';

export type SupplyType = 'intra_state' | 'inter_state' | 'export';

export type TaxSupplyCategory = 'taxable' | 'nil_rated' | 'exempt' | 'non_gst';

export type ErpDocumentType =
  | 'tax_invoice'
  | 'bill_of_supply'
  | 'proforma'
  | 'quotation'
  | 'estimate'
  | 'delivery_challan'
  | 'payment_receipt'
  | 'credit_note'
  | 'debit_note'
  | 'purchase_order';

export type ErpDocumentStatus =
  | 'draft'
  | 'issued'
  | 'partially_paid'
  | 'paid'
  | 'converted'
  | 'cancelled'
  | 'void';

export type ErpPaymentMethod = 'cash' | 'upi' | 'bank_transfer' | 'card' | 'cod' | 'other';

export type InventoryMovementType =
  | 'opening'
  | 'purchase'
  | 'sale'
  | 'sales_return'
  | 'purchase_return'
  | 'adjustment_in'
  | 'adjustment_out'
  | 'damaged'
  | 'missing'
  | 'transfer_in'
  | 'transfer_out';

export type ExpenseCategory =
  | 'rent'
  | 'electricity'
  | 'internet'
  | 'salary'
  | 'transport'
  | 'packaging'
  | 'marketing'
  | 'software'
  | 'office'
  | 'other';

export type IncomeCategory = 'service_income' | 'other_income' | 'interest' | 'commission';

export type AccountType = 'asset' | 'liability' | 'equity' | 'income' | 'expense';

export type ReconciliationStatus =
  | 'matched'
  | 'partially_matched'
  | 'mismatched'
  | 'missing'
  | 'duplicate';

export type DocumentVaultCategory =
  | 'sales_invoice'
  | 'purchase_invoice'
  | 'quotation'
  | 'receipt'
  | 'credit_note'
  | 'debit_note'
  | 'expense_receipt'
  | 'supplier_doc'
  | 'customer_doc'
  | 'gst_report'
  | 'other';

export interface ErpBusinessSettings {
  business_name: string;
  legal_name: string;
  logo_url: string;
  gstin: string;
  gst_registration_type: GstRegistrationType;
  address_line1: string;
  address_line2: string;
  city: string;
  state: string;
  state_code: string;
  pin_code: string;
  phone: string;
  email: string;
  website: string;
  bank_name: string;
  bank_account_number: string;
  bank_ifsc: string;
  bank_branch: string;
  upi_id: string;
  authorized_signatory_name: string;
  signature_url: string;
  currency: 'INR';
  decimal_precision: number;
  round_off_enabled: boolean;
  financial_year_start_month: number;
  default_payment_terms_days: number;
  default_gst_rate: number;
  default_tax_inclusive: boolean;
  invoice_terms: string;
  invoice_footer: string;
  low_stock_threshold: number;
  allow_negative_stock: boolean;
  inventory_valuation_method: 'weighted_average' | 'fifo' | 'last_purchase';
  number_format: string;
  prefixes: Record<ErpDocumentType | 'purchase_invoice' | 'expense', string>;
  active_role: ErpRole;
}

export interface ErpHsnCode {
  id: string;
  code: string;
  type: 'HSN' | 'SAC';
  description: string;
  gst_rate: number;
  is_exempt: boolean;
  is_nil_rated: boolean;
  notes: string;
}

export interface ErpProductMeta {
  product_id: string;
  barcode: string;
  hsn_code: string;
  purchase_price: number;
  mrp: number;
  gst_rate: number;
  tax_supply_type: TaxSupplyCategory;
  unit: string;
  opening_stock: number;
  min_stock: number;
  max_stock: number;
  default_supplier_id: string;
  location: string;
  stock_override?: number;
}

export interface ErpCustomer {
  id: string;
  name: string;
  business_name: string;
  gstin: string;
  customer_type: 'b2c' | 'b2b' | 'export' | 'government';
  phone: string;
  email: string;
  billing_address: string;
  shipping_address: string;
  state: string;
  state_code: string;
  pin_code: string;
  opening_balance: number;
  advance_balance: number;
  created_at: string;
}

export interface ErpSupplier {
  id: string;
  name: string;
  business_name: string;
  gstin: string;
  phone: string;
  email: string;
  address: string;
  state: string;
  state_code: string;
  pin_code: string;
  opening_balance: number;
  advance_balance: number;
  bank_name: string;
  bank_account_number: string;
  bank_ifsc: string;
  created_at: string;
}

export interface ErpLineItemInput {
  id: string;
  product_id?: string;
  name: string;
  description?: string;
  hsn_sac: string;
  quantity: number;
  unit: string;
  unit_price: number;
  unit_cost?: number;
  discount_percent: number;
  gst_rate: number;
  supply_tax_category?: TaxSupplyCategory;
}

export interface ErpCalculatedLine extends ErpLineItemInput {
  gross_amount: number;
  discount_amount: number;
  invoice_discount_share: number;
  taxable_value: number;
  cgst: number;
  sgst: number;
  igst: number;
  tax_amount: number;
  line_total: number;
}

export interface ErpDocument {
  id: string;
  doc_type: ErpDocumentType;
  doc_number: string;
  financial_year: string;
  issue_date: string;
  due_date: string;
  status: ErpDocumentStatus;
  source_channel: 'ecommerce' | 'offline' | 'cash' | 'credit' | 'converted';
  ecommerce_order_id?: string;
  ecommerce_order_number?: string;
  customer_id?: string;
  supplier_id?: string;
  source_document_id?: string;
  converted_to_id?: string;
  party_name: string;
  party_business_name: string;
  party_gstin: string;
  party_billing_address: string;
  party_shipping_address: string;
  party_phone: string;
  party_email: string;
  place_of_supply_state: string;
  place_of_supply_code: string;
  supply_type: SupplyType;
  is_tax_inclusive: boolean;
  items: ErpCalculatedLine[];
  subtotal: number;
  item_discount_total: number;
  invoice_discount_percent: number;
  invoice_discount_amount: number;
  taxable_value: number;
  cgst_total: number;
  sgst_total: number;
  igst_total: number;
  shipping_charge: number;
  shipping_gst: number;
  additional_charges: number;
  round_off: number;
  grand_total: number;
  amount_paid: number;
  balance_due: number;
  payment_method?: ErpPaymentMethod;
  notes: string;
  terms: string;
  cancellation_reason?: string;
  cancelled_at?: string;
  created_at: string;
}

export interface ErpPurchase {
  id: string;
  purchase_number: string;
  supplier_id: string;
  supplier_name: string;
  supplier_gstin: string;
  supplier_invoice_number: string;
  purchase_date: string;
  due_date: string;
  source_po_id?: string;
  place_of_supply_code: string;
  supply_type: 'intra_state' | 'inter_state';
  status: 'draft' | 'confirmed' | 'partially_paid' | 'paid' | 'returned' | 'cancelled';
  items: Array<{
    id: string;
    product_id?: string;
    name: string;
    hsn_sac: string;
    quantity: number;
    unit: string;
    unit_cost: number;
    discount_amount: number;
    taxable_value: number;
    gst_rate: number;
    cgst: number;
    sgst: number;
    igst: number;
    line_total: number;
  }>;
  taxable_value: number;
  cgst_total: number;
  sgst_total: number;
  igst_total: number;
  grand_total: number;
  amount_paid: number;
  balance_due: number;
  itc_eligibility: 'review_required' | 'eligible' | 'ineligible' | 'blocked';
  notes: string;
  created_at: string;
}

export interface ErpInventoryMovement {
  id: string;
  product_id: string;
  product_name: string;
  movement_type: InventoryMovementType;
  quantity_delta: number;
  balance_after: number;
  unit_cost: number;
  location: string;
  source_type: string;
  source_ref: string;
  reason: string;
  created_at: string;
}

export interface ErpPaymentAllocation {
  id: string;
  payment_id: string;
  target_type: 'sales_document' | 'purchase';
  target_id: string;
  target_number: string;
  allocated_amount: number;
  created_at: string;
}

export interface ErpPayment {
  id: string;
  receipt_number: string;
  direction: 'incoming' | 'outgoing';
  party_type: 'customer' | 'supplier' | 'expense' | 'other';
  party_id?: string;
  party_name: string;
  payment_date: string;
  amount: number;
  unallocated_advance: number;
  payment_method: ErpPaymentMethod;
  payment_kind: 'invoice_payment' | 'advance' | 'refund' | 'expense' | 'income';
  allocation_mode: 'fifo' | 'manual' | 'none';
  reference_number: string;
  idempotency_key?: string;
  allocations: ErpPaymentAllocation[];
  notes: string;
  created_at: string;
}

export interface ErpExpense {
  id: string;
  expense_number: string;
  expense_date: string;
  category: ExpenseCategory;
  description: string;
  supplier_id?: string;
  supplier_name?: string;
  amount: number;
  gst_rate: number;
  gst_amount: number;
  total_amount: number;
  payment_method: Exclude<ErpPaymentMethod, 'cod'>;
  receipt_name?: string;
  notes: string;
  created_at: string;
}

export interface ErpIncomeEntry {
  id: string;
  entry_date: string;
  category: IncomeCategory;
  description: string;
  amount: number;
  payment_method: Exclude<ErpPaymentMethod, 'cod'>;
  created_at: string;
}

export interface ErpAccount {
  code: string;
  name: string;
  account_type: AccountType;
}

export interface ErpJournalLine {
  account_code: string;
  account_name: string;
  debit: number;
  credit: number;
  memo?: string;
}

export interface ErpJournalEntry {
  id: string;
  entry_number: string;
  entry_date: string;
  narration: string;
  source_type: string;
  source_id: string;
  is_reversal: boolean;
  reverses_entry_id?: string;
  lines: ErpJournalLine[];
  created_at: string;
}

export interface ErpReconciliationItem {
  id: string;
  gstin: string;
  invoice_number: string;
  invoice_date: string;
  internal_taxable: number | null;
  external_taxable: number | null;
  internal_gst: number | null;
  external_gst: number | null;
  status: ReconciliationStatus;
  notes: string;
}

export interface ErpReconciliationBatch {
  id: string;
  batch_name: string;
  period_label: string;
  source_type: 'gstr2b' | 'supplier_register' | 'sales_register';
  matched_count: number;
  partial_count: number;
  mismatched_count: number;
  missing_count: number;
  duplicate_count: number;
  items: ErpReconciliationItem[];
  created_at: string;
}

export interface ErpDocumentFile {
  id: string;
  title: string;
  category: DocumentVaultCategory;
  file_name: string;
  mime_type: string;
  file_size_bytes: number;
  data_url?: string;
  linked_entity_type?: string;
  linked_entity_ref?: string;
  created_at: string;
}

export interface ErpAuditLog {
  id: string;
  entity_type: string;
  entity_id: string;
  action: string;
  summary: string;
  actor: string;
  created_at: string;
}

export const DOCUMENT_TYPE_LABELS: Record<ErpDocumentType, string> = {
  tax_invoice: 'GST Tax Invoice',
  bill_of_supply: 'Bill of Supply',
  proforma: 'Proforma Invoice',
  quotation: 'Quotation',
  estimate: 'Estimate',
  delivery_challan: 'Delivery Challan',
  payment_receipt: 'Payment Receipt',
  credit_note: 'Credit Note',
  debit_note: 'Debit Note',
  purchase_order: 'Purchase Order',
};

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  rent: 'Rent',
  electricity: 'Electricity',
  internet: 'Internet',
  salary: 'Salary',
  transport: 'Transport',
  packaging: 'Packaging',
  marketing: 'Marketing',
  software: 'Software',
  office: 'Office Expenses',
  other: 'Other',
};

export const PAYMENT_METHOD_LABELS: Record<ErpPaymentMethod, string> = {
  cash: 'Cash',
  upi: 'UPI',
  bank_transfer: 'Bank Transfer',
  card: 'Debit / Credit Card',
  cod: 'Cash on Delivery (COD)',
  other: 'Other',
};
