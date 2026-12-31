-- Remedy Nation Complete Business ERP, GST & Accounting Migration
-- Preserves all existing ecommerce tables (products, orders, order_items, profiles, addresses, categories)
-- Adds normalized tables, foreign keys, uniqueness guards, RLS policies, immutability triggers, and audit logging.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. ERP Role-Based Access Control (extends existing profiles)
CREATE TABLE IF NOT EXISTS public.erp_user_roles (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  erp_role TEXT NOT NULL DEFAULT 'readonly' CHECK (
    erp_role IN ('admin', 'accountant', 'sales_staff', 'inventory_manager', 'readonly')
  ),
  assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION public.has_erp_role(allowed_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT
    public.is_store_admin()
    OR EXISTS (
      SELECT 1
      FROM public.erp_user_roles r
      WHERE r.user_id = auth.uid()
        AND r.erp_role = ANY(allowed_roles)
    );
$$;

REVOKE ALL ON FUNCTION public.has_erp_role(TEXT[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_erp_role(TEXT[]) TO authenticated;

-- 2. Business & GST Settings
CREATE TABLE IF NOT EXISTS public.erp_business_settings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  singleton_key TEXT NOT NULL UNIQUE DEFAULT 'default',
  business_name TEXT NOT NULL DEFAULT 'Remedy Nation',
  legal_name TEXT DEFAULT 'Rishabh Trading Company',
  logo_url TEXT,
  gstin TEXT,
  gst_registration_type TEXT NOT NULL DEFAULT 'regular' CHECK (
    gst_registration_type IN ('regular', 'composition', 'unregistered', 'overseas')
  ),
  address_line1 TEXT,
  address_line2 TEXT,
  city TEXT,
  state TEXT NOT NULL DEFAULT 'Delhi',
  state_code TEXT NOT NULL DEFAULT '07',
  pin_code TEXT,
  phone TEXT,
  email TEXT,
  website TEXT,
  bank_name TEXT,
  bank_account_number TEXT,
  bank_ifsc TEXT,
  bank_branch TEXT,
  upi_id TEXT,
  authorized_signatory_name TEXT,
  signature_url TEXT,
  currency TEXT NOT NULL DEFAULT 'INR',
  decimal_precision INTEGER NOT NULL DEFAULT 2 CHECK (decimal_precision BETWEEN 0 AND 4),
  round_off_enabled BOOLEAN NOT NULL DEFAULT true,
  financial_year_start_month INTEGER NOT NULL DEFAULT 4 CHECK (financial_year_start_month BETWEEN 1 AND 12),
  default_payment_terms_days INTEGER NOT NULL DEFAULT 15,
  default_gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 18,
  default_tax_inclusive BOOLEAN NOT NULL DEFAULT false,
  invoice_terms TEXT,
  invoice_footer TEXT,
  low_stock_threshold INTEGER NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
  allow_negative_stock BOOLEAN NOT NULL DEFAULT false,
  inventory_valuation_method TEXT NOT NULL DEFAULT 'weighted_average' CHECK (
    inventory_valuation_method IN ('weighted_average', 'fifo', 'last_purchase')
  ),
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Financial-Year Document Numbering Sequences
CREATE TABLE IF NOT EXISTS public.erp_document_sequences (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  doc_type TEXT NOT NULL CHECK (
    doc_type IN (
      'tax_invoice', 'bill_of_supply', 'proforma', 'quotation', 'estimate',
      'delivery_challan', 'payment_receipt', 'credit_note', 'debit_note',
      'purchase_order', 'purchase_invoice', 'expense'
    )
  ),
  financial_year TEXT NOT NULL,
  prefix TEXT NOT NULL,
  format_template TEXT NOT NULL DEFAULT '{PREFIX}/{FY}/{SEQ}',
  next_sequence INTEGER NOT NULL DEFAULT 1 CHECK (next_sequence >= 1),
  pad_length INTEGER NOT NULL DEFAULT 4 CHECK (pad_length BETWEEN 2 AND 8),
  UNIQUE (doc_type, financial_year)
);

-- 4. HSN / SAC Reference Master
CREATE TABLE IF NOT EXISTS public.erp_hsn_codes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL DEFAULT 'HSN' CHECK (type IN ('HSN', 'SAC')),
  description TEXT NOT NULL,
  gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 18 CHECK (gst_rate >= 0 AND gst_rate <= 100),
  is_exempt BOOLEAN NOT NULL DEFAULT false,
  is_nil_rated BOOLEAN NOT NULL DEFAULT false,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. ERP Product Extensions (links 1:1 with existing public.products without duplicating catalog)
CREATE TABLE IF NOT EXISTS public.erp_product_inventory (
  product_id UUID PRIMARY KEY REFERENCES public.products(id) ON DELETE CASCADE,
  barcode TEXT,
  hsn_code TEXT,
  purchase_price NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (purchase_price >= 0),
  mrp NUMERIC(12, 2) CHECK (mrp IS NULL OR mrp >= 0),
  gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 18 CHECK (gst_rate >= 0 AND gst_rate <= 100),
  tax_supply_type TEXT NOT NULL DEFAULT 'taxable' CHECK (
    tax_supply_type IN ('taxable', 'nil_rated', 'exempt', 'non_gst')
  ),
  unit TEXT NOT NULL DEFAULT 'PCS',
  opening_stock NUMERIC(12, 3) NOT NULL DEFAULT 0,
  min_stock NUMERIC(12, 3) NOT NULL DEFAULT 5,
  max_stock NUMERIC(12, 3) NOT NULL DEFAULT 500,
  default_supplier_id UUID,
  location TEXT NOT NULL DEFAULT 'Main Warehouse',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Customers (optionally linked to auth profiles)
CREATE TABLE IF NOT EXISTS public.erp_customers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  business_name TEXT,
  gstin TEXT,
  customer_type TEXT NOT NULL DEFAULT 'b2c' CHECK (customer_type IN ('b2c', 'b2b', 'export', 'government')),
  phone TEXT,
  email TEXT,
  billing_address TEXT,
  shipping_address TEXT,
  state TEXT NOT NULL DEFAULT 'Delhi',
  state_code TEXT NOT NULL DEFAULT '07',
  pin_code TEXT,
  opening_balance NUMERIC(14, 2) NOT NULL DEFAULT 0,
  advance_balance NUMERIC(14, 2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_erp_customers_gstin ON public.erp_customers(gstin);
CREATE INDEX IF NOT EXISTS idx_erp_customers_email ON public.erp_customers(email);

-- 7. Suppliers
CREATE TABLE IF NOT EXISTS public.erp_suppliers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  business_name TEXT,
  gstin TEXT,
  phone TEXT,
  email TEXT,
  address TEXT,
  state TEXT NOT NULL DEFAULT 'Delhi',
  state_code TEXT NOT NULL DEFAULT '07',
  pin_code TEXT,
  opening_balance NUMERIC(14, 2) NOT NULL DEFAULT 0,
  advance_balance NUMERIC(14, 2) NOT NULL DEFAULT 0,
  bank_name TEXT,
  bank_account_number TEXT,
  bank_ifsc TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.erp_product_inventory
  DROP CONSTRAINT IF EXISTS fk_erp_product_supplier;
ALTER TABLE public.erp_product_inventory
  ADD CONSTRAINT fk_erp_product_supplier
  FOREIGN KEY (default_supplier_id) REFERENCES public.erp_suppliers(id) ON DELETE SET NULL;

-- 8. Unified Sales & Business Documents (Tax Invoice, Quotation, Proforma, CN/DN, Challan, PO, Receipt)
CREATE TABLE IF NOT EXISTS public.erp_documents (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  doc_type TEXT NOT NULL CHECK (
    doc_type IN (
      'tax_invoice', 'bill_of_supply', 'proforma', 'quotation', 'estimate',
      'delivery_challan', 'payment_receipt', 'credit_note', 'debit_note', 'purchase_order'
    )
  ),
  doc_number TEXT NOT NULL,
  financial_year TEXT NOT NULL,
  issue_date DATE NOT NULL,
  due_date DATE,
  status TEXT NOT NULL DEFAULT 'issued' CHECK (
    status IN ('draft', 'issued', 'partially_paid', 'paid', 'converted', 'cancelled', 'void')
  ),
  source_channel TEXT NOT NULL DEFAULT 'offline' CHECK (
    source_channel IN ('ecommerce', 'offline', 'cash', 'credit', 'converted')
  ),
  ecommerce_order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  customer_id UUID REFERENCES public.erp_customers(id) ON DELETE SET NULL,
  supplier_id UUID REFERENCES public.erp_suppliers(id) ON DELETE SET NULL,
  source_document_id UUID REFERENCES public.erp_documents(id) ON DELETE SET NULL,
  converted_to_id UUID REFERENCES public.erp_documents(id) ON DELETE SET NULL,
  buyer_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  seller_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  place_of_supply_state TEXT NOT NULL,
  place_of_supply_code TEXT NOT NULL,
  supply_type TEXT NOT NULL CHECK (supply_type IN ('intra_state', 'inter_state', 'export')),
  is_tax_inclusive BOOLEAN NOT NULL DEFAULT false,
  subtotal NUMERIC(14, 2) NOT NULL DEFAULT 0,
  item_discount_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
  invoice_discount_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
  invoice_discount_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  taxable_value NUMERIC(14, 2) NOT NULL DEFAULT 0,
  cgst_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
  sgst_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
  igst_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
  shipping_charge NUMERIC(14, 2) NOT NULL DEFAULT 0,
  shipping_gst NUMERIC(14, 2) NOT NULL DEFAULT 0,
  additional_charges NUMERIC(14, 2) NOT NULL DEFAULT 0,
  round_off NUMERIC(10, 2) NOT NULL DEFAULT 0,
  grand_total NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (grand_total >= 0),
  amount_paid NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  balance_due NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (balance_due >= 0),
  notes TEXT,
  terms TEXT,
  cancellation_reason TEXT,
  cancelled_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (doc_type, doc_number)
);

-- Prevent duplicate tax invoices for the same ecommerce order
CREATE UNIQUE INDEX IF NOT EXISTS uq_erp_invoice_ecommerce_order
  ON public.erp_documents(ecommerce_order_id)
  WHERE ecommerce_order_id IS NOT NULL AND doc_type IN ('tax_invoice', 'bill_of_supply') AND status <> 'cancelled';

CREATE INDEX IF NOT EXISTS idx_erp_documents_type_date ON public.erp_documents(doc_type, issue_date DESC);
CREATE INDEX IF NOT EXISTS idx_erp_documents_customer ON public.erp_documents(customer_id);

-- 9. Document Line Items
CREATE TABLE IF NOT EXISTS public.erp_document_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  document_id UUID NOT NULL REFERENCES public.erp_documents(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  description TEXT,
  hsn_sac TEXT,
  quantity NUMERIC(12, 3) NOT NULL CHECK (quantity > 0),
  unit TEXT NOT NULL DEFAULT 'PCS',
  unit_price NUMERIC(14, 2) NOT NULL CHECK (unit_price >= 0),
  discount_percent NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (discount_percent >= 0 AND discount_percent <= 100),
  discount_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  taxable_value NUMERIC(14, 2) NOT NULL DEFAULT 0,
  gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 0,
  supply_tax_category TEXT NOT NULL DEFAULT 'taxable' CHECK (
    supply_tax_category IN ('taxable', 'nil_rated', 'exempt', 'non_gst')
  ),
  cgst NUMERIC(14, 2) NOT NULL DEFAULT 0,
  sgst NUMERIC(14, 2) NOT NULL DEFAULT 0,
  igst NUMERIC(14, 2) NOT NULL DEFAULT 0,
  line_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
  unit_cost NUMERIC(14, 2) NOT NULL DEFAULT 0
);

-- 10. Purchases & Purchase Items
CREATE TABLE IF NOT EXISTS public.erp_purchases (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  purchase_number TEXT NOT NULL UNIQUE,
  supplier_id UUID NOT NULL REFERENCES public.erp_suppliers(id) ON DELETE RESTRICT,
  supplier_gstin TEXT,
  supplier_invoice_number TEXT NOT NULL,
  purchase_date DATE NOT NULL,
  due_date DATE,
  source_po_id UUID REFERENCES public.erp_documents(id) ON DELETE SET NULL,
  place_of_supply_code TEXT NOT NULL,
  supply_type TEXT NOT NULL CHECK (supply_type IN ('intra_state', 'inter_state')),
  status TEXT NOT NULL DEFAULT 'confirmed' CHECK (
    status IN ('draft', 'confirmed', 'partially_paid', 'paid', 'returned', 'cancelled')
  ),
  taxable_value NUMERIC(14, 2) NOT NULL DEFAULT 0,
  cgst_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
  sgst_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
  igst_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
  grand_total NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (grand_total >= 0),
  amount_paid NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  balance_due NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (balance_due >= 0),
  itc_eligibility TEXT NOT NULL DEFAULT 'review_required' CHECK (
    itc_eligibility IN ('review_required', 'eligible', 'ineligible', 'blocked')
  ),
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (supplier_id, supplier_invoice_number)
);

CREATE TABLE IF NOT EXISTS public.erp_purchase_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  purchase_id UUID NOT NULL REFERENCES public.erp_purchases(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  hsn_sac TEXT,
  quantity NUMERIC(12, 3) NOT NULL CHECK (quantity > 0),
  unit TEXT NOT NULL DEFAULT 'PCS',
  unit_cost NUMERIC(14, 2) NOT NULL CHECK (unit_cost >= 0),
  discount_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  taxable_value NUMERIC(14, 2) NOT NULL DEFAULT 0,
  gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 0,
  cgst NUMERIC(14, 2) NOT NULL DEFAULT 0,
  sgst NUMERIC(14, 2) NOT NULL DEFAULT 0,
  igst NUMERIC(14, 2) NOT NULL DEFAULT 0,
  line_total NUMERIC(14, 2) NOT NULL DEFAULT 0
);

-- 11. Inventory Movements (append-only audit of every stock change)
CREATE TABLE IF NOT EXISTS public.erp_inventory_movements (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  movement_type TEXT NOT NULL CHECK (
    movement_type IN (
      'opening', 'purchase', 'sale', 'sales_return', 'purchase_return',
      'adjustment_in', 'adjustment_out', 'damaged', 'missing', 'transfer_in', 'transfer_out'
    )
  ),
  quantity_delta NUMERIC(12, 3) NOT NULL,
  balance_after NUMERIC(12, 3) NOT NULL,
  unit_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
  location TEXT NOT NULL DEFAULT 'Main Warehouse',
  source_type TEXT,
  source_id UUID,
  reason TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_erp_inv_movements_product_created
  ON public.erp_inventory_movements(product_id, created_at DESC);

-- 12. Payments & FIFO Payment Allocations
CREATE TABLE IF NOT EXISTS public.erp_payments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  receipt_number TEXT NOT NULL UNIQUE,
  direction TEXT NOT NULL CHECK (direction IN ('incoming', 'outgoing')),
  party_type TEXT NOT NULL CHECK (party_type IN ('customer', 'supplier', 'expense', 'other')),
  customer_id UUID REFERENCES public.erp_customers(id) ON DELETE SET NULL,
  supplier_id UUID REFERENCES public.erp_suppliers(id) ON DELETE SET NULL,
  payment_date DATE NOT NULL,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  unallocated_advance NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (unallocated_advance >= 0),
  payment_method TEXT NOT NULL CHECK (
    payment_method IN ('cash', 'upi', 'bank_transfer', 'card', 'cod', 'other')
  ),
  payment_kind TEXT NOT NULL DEFAULT 'invoice_payment' CHECK (
    payment_kind IN ('invoice_payment', 'advance', 'refund', 'expense', 'income')
  ),
  allocation_mode TEXT NOT NULL DEFAULT 'fifo' CHECK (allocation_mode IN ('fifo', 'manual', 'none')),
  reference_number TEXT,
  idempotency_key TEXT UNIQUE,
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.erp_payment_allocations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  payment_id UUID NOT NULL REFERENCES public.erp_payments(id) ON DELETE RESTRICT,
  target_type TEXT NOT NULL CHECK (target_type IN ('sales_document', 'purchase')),
  document_id UUID REFERENCES public.erp_documents(id) ON DELETE RESTRICT,
  purchase_id UUID REFERENCES public.erp_purchases(id) ON DELETE RESTRICT,
  allocated_amount NUMERIC(14, 2) NOT NULL CHECK (allocated_amount > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Expenses & Other Income
CREATE TABLE IF NOT EXISTS public.erp_expenses (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  expense_number TEXT NOT NULL UNIQUE,
  expense_date DATE NOT NULL,
  category TEXT NOT NULL CHECK (
    category IN ('rent', 'electricity', 'internet', 'salary', 'transport', 'packaging', 'marketing', 'software', 'office', 'other')
  ),
  description TEXT NOT NULL,
  supplier_id UUID REFERENCES public.erp_suppliers(id) ON DELETE SET NULL,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount >= 0),
  gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 0,
  gst_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(14, 2) NOT NULL CHECK (total_amount >= 0),
  payment_method TEXT NOT NULL CHECK (
    payment_method IN ('cash', 'upi', 'bank_transfer', 'card', 'other')
  ),
  receipt_file_id UUID,
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.erp_income_entries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  entry_date DATE NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('service_income', 'other_income', 'interest', 'commission')),
  description TEXT NOT NULL,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'upi', 'bank_transfer', 'card', 'other')),
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. Double-Entry Accounting (Balanced Debits = Credits)
CREATE TABLE IF NOT EXISTS public.erp_accounts (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  account_type TEXT NOT NULL CHECK (account_type IN ('asset', 'liability', 'equity', 'income', 'expense')),
  is_system BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS public.erp_journal_entries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  entry_number TEXT NOT NULL UNIQUE,
  entry_date DATE NOT NULL,
  narration TEXT NOT NULL,
  source_type TEXT NOT NULL,
  source_id UUID,
  is_reversal BOOLEAN NOT NULL DEFAULT false,
  reverses_entry_id UUID REFERENCES public.erp_journal_entries(id) ON DELETE RESTRICT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.erp_journal_lines (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  journal_entry_id UUID NOT NULL REFERENCES public.erp_journal_entries(id) ON DELETE CASCADE,
  account_code TEXT NOT NULL REFERENCES public.erp_accounts(code) ON DELETE RESTRICT,
  debit NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (debit >= 0),
  credit NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (credit >= 0),
  memo TEXT,
  CHECK ((debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0))
);

-- 15. GST Reconciliation Batches
CREATE TABLE IF NOT EXISTS public.erp_gst_reconciliation_batches (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  batch_name TEXT NOT NULL,
  period_label TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('gstr2b', 'supplier_register', 'sales_register')),
  matched_count INTEGER NOT NULL DEFAULT 0,
  partial_count INTEGER NOT NULL DEFAULT 0,
  mismatched_count INTEGER NOT NULL DEFAULT 0,
  missing_count INTEGER NOT NULL DEFAULT 0,
  duplicate_count INTEGER NOT NULL DEFAULT 0,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.erp_gst_reconciliation_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  batch_id UUID NOT NULL REFERENCES public.erp_gst_reconciliation_batches(id) ON DELETE CASCADE,
  gstin TEXT,
  invoice_number TEXT NOT NULL,
  invoice_date DATE,
  internal_taxable NUMERIC(14, 2),
  external_taxable NUMERIC(14, 2),
  internal_gst NUMERIC(14, 2),
  external_gst NUMERIC(14, 2),
  status TEXT NOT NULL CHECK (
    status IN ('matched', 'partially_matched', 'mismatched', 'missing', 'duplicate')
  ),
  notes TEXT
);

-- 16. Document Centre Metadata
CREATE TABLE IF NOT EXISTS public.erp_document_files (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (
    category IN (
      'sales_invoice', 'purchase_invoice', 'quotation', 'receipt', 'credit_note',
      'debit_note', 'expense_receipt', 'supplier_doc', 'customer_doc', 'gst_report', 'other'
    )
  ),
  storage_path TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size_bytes BIGINT NOT NULL DEFAULT 0,
  linked_entity_type TEXT,
  linked_entity_id UUID,
  uploaded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. Immutable ERP Audit Log
CREATE TABLE IF NOT EXISTS public.erp_audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  summary TEXT NOT NULL,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Protect issued invoices & audit logs from silent hard deletion
CREATE OR REPLACE FUNCTION public.prevent_erp_hard_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_TABLE_NAME = 'erp_audit_logs' THEN
    RAISE EXCEPTION 'Audit logs are immutable and cannot be modified or deleted.';
  END IF;
  IF TG_TABLE_NAME = 'erp_documents' AND OLD.status IN ('issued', 'partially_paid', 'paid', 'converted') THEN
    RAISE EXCEPTION 'Issued financial documents cannot be deleted. Cancel or issue a credit note instead.';
  END IF;
  IF TG_TABLE_NAME = 'erp_journal_entries' THEN
    RAISE EXCEPTION 'Posted journal entries cannot be deleted. Create a reversing entry instead.';
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_audit_delete ON public.erp_audit_logs;
CREATE TRIGGER trg_prevent_audit_delete
  BEFORE UPDATE OR DELETE ON public.erp_audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_erp_hard_delete();

DROP TRIGGER IF EXISTS trg_prevent_doc_delete ON public.erp_documents;
CREATE TRIGGER trg_prevent_doc_delete
  BEFORE DELETE ON public.erp_documents
  FOR EACH ROW EXECUTE FUNCTION public.prevent_erp_hard_delete();

DROP TRIGGER IF EXISTS trg_prevent_journal_delete ON public.erp_journal_entries;
CREATE TRIGGER trg_prevent_journal_delete
  BEFORE DELETE ON public.erp_journal_entries
  FOR EACH ROW EXECUTE FUNCTION public.prevent_erp_hard_delete();

-- Seed initial Chart of Accounts (idempotent)
INSERT INTO public.erp_accounts (code, name, account_type) VALUES
  ('1000', 'Cash in Hand', 'asset'),
  ('1010', 'Bank Account', 'asset'),
  ('1100', 'Accounts Receivable', 'asset'),
  ('1200', 'Inventory Asset', 'asset'),
  ('1300', 'Input CGST', 'asset'),
  ('1310', 'Input SGST', 'asset'),
  ('1320', 'Input IGST', 'asset'),
  ('2000', 'Accounts Payable', 'liability'),
  ('2100', 'Output CGST', 'liability'),
  ('2110', 'Output SGST', 'liability'),
  ('2120', 'Output IGST', 'liability'),
  ('2200', 'Customer Advances', 'liability'),
  ('3000', 'Owner Equity', 'equity'),
  ('4000', 'Sales Revenue', 'income'),
  ('4100', 'Other Business Income', 'income'),
  ('4200', 'Sales Returns & Allowances', 'income'),
  ('5000', 'Cost of Goods Sold', 'expense'),
  ('5100', 'Purchase Returns', 'expense'),
  ('6000', 'Operating Expenses', 'expense'),
  ('6100', 'Rent & Utilities', 'expense'),
  ('6200', 'Salaries & Wages', 'expense'),
  ('6300', 'Shipping & Packaging', 'expense'),
  ('6400', 'Marketing & Software', 'expense')
ON CONFLICT (code) DO NOTHING;

-- Seed default Remedy Nation business profile (idempotent)
INSERT INTO public.erp_business_settings (
  singleton_key, business_name, legal_name, city, state, state_code, pin_code, phone,
  invoice_terms, invoice_footer
) VALUES (
  'default',
  'Remedy Nation',
  'Rishabh Trading Company',
  'Delhi',
  'Delhi',
  '07',
  '110032',
  '9069315737',
  'Goods once sold are subject to our return policy. Interest @18% p.a. applies on overdue amounts. Subject to Delhi jurisdiction.',
  'Thank you for shopping with Remedy Nation.'
) ON CONFLICT (singleton_key) DO NOTHING;

-- Enable Row Level Security on all ERP tables
ALTER TABLE public.erp_user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.erp_business_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.erp_document_sequences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.erp_hsn_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.erp_product_inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.erp_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.erp_suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.erp_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.erp_document_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.erp_purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.erp_purchase_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.erp_inventory_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.erp_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.erp_payment_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.erp_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.erp_income_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.erp_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.erp_journal_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.erp_journal_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.erp_gst_reconciliation_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.erp_gst_reconciliation_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.erp_document_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.erp_audit_logs ENABLE ROW LEVEL SECURITY;

-- Strict role-based RLS policies
CREATE POLICY "ERP admins manage roles" ON public.erp_user_roles FOR ALL TO authenticated USING (public.is_store_admin()) WITH CHECK (public.is_store_admin());
CREATE POLICY "ERP staff view settings" ON public.erp_business_settings FOR SELECT TO authenticated USING (public.has_erp_role(ARRAY['admin','accountant','sales_staff','inventory_manager','readonly']));
CREATE POLICY "ERP admins write settings" ON public.erp_business_settings FOR ALL TO authenticated USING (public.has_erp_role(ARRAY['admin'])) WITH CHECK (public.has_erp_role(ARRAY['admin']));
CREATE POLICY "ERP finance manage sequences" ON public.erp_document_sequences FOR ALL TO authenticated USING (public.has_erp_role(ARRAY['admin','accountant'])) WITH CHECK (public.has_erp_role(ARRAY['admin','accountant']));
CREATE POLICY "ERP staff read HSN" ON public.erp_hsn_codes FOR SELECT TO authenticated USING (public.has_erp_role(ARRAY['admin','accountant','sales_staff','inventory_manager','readonly']));
CREATE POLICY "ERP finance write HSN" ON public.erp_hsn_codes FOR ALL TO authenticated USING (public.has_erp_role(ARRAY['admin','accountant'])) WITH CHECK (public.has_erp_role(ARRAY['admin','accountant']));
CREATE POLICY "ERP staff read inventory ext" ON public.erp_product_inventory FOR SELECT TO authenticated USING (public.has_erp_role(ARRAY['admin','accountant','sales_staff','inventory_manager','readonly']));
CREATE POLICY "ERP inventory write ext" ON public.erp_product_inventory FOR ALL TO authenticated USING (public.has_erp_role(ARRAY['admin','inventory_manager'])) WITH CHECK (public.has_erp_role(ARRAY['admin','inventory_manager']));
CREATE POLICY "ERP sales manage customers" ON public.erp_customers FOR ALL TO authenticated USING (public.has_erp_role(ARRAY['admin','accountant','sales_staff'])) WITH CHECK (public.has_erp_role(ARRAY['admin','accountant','sales_staff']));
CREATE POLICY "ERP staff read customers" ON public.erp_customers FOR SELECT TO authenticated USING (public.has_erp_role(ARRAY['readonly','inventory_manager']));
CREATE POLICY "ERP finance manage suppliers" ON public.erp_suppliers FOR ALL TO authenticated USING (public.has_erp_role(ARRAY['admin','accountant','inventory_manager'])) WITH CHECK (public.has_erp_role(ARRAY['admin','accountant','inventory_manager']));
CREATE POLICY "ERP sales manage documents" ON public.erp_documents FOR ALL TO authenticated USING (public.has_erp_role(ARRAY['admin','accountant','sales_staff'])) WITH CHECK (public.has_erp_role(ARRAY['admin','accountant','sales_staff']));
CREATE POLICY "ERP sales manage document items" ON public.erp_document_items FOR ALL TO authenticated USING (public.has_erp_role(ARRAY['admin','accountant','sales_staff'])) WITH CHECK (public.has_erp_role(ARRAY['admin','accountant','sales_staff']));
CREATE POLICY "ERP finance manage purchases" ON public.erp_purchases FOR ALL TO authenticated USING (public.has_erp_role(ARRAY['admin','accountant','inventory_manager'])) WITH CHECK (public.has_erp_role(ARRAY['admin','accountant','inventory_manager']));
CREATE POLICY "ERP finance manage purchase items" ON public.erp_purchase_items FOR ALL TO authenticated USING (public.has_erp_role(ARRAY['admin','accountant','inventory_manager'])) WITH CHECK (public.has_erp_role(ARRAY['admin','accountant','inventory_manager']));
CREATE POLICY "ERP inventory append movements" ON public.erp_inventory_movements FOR INSERT TO authenticated WITH CHECK (public.has_erp_role(ARRAY['admin','inventory_manager','sales_staff','accountant']));
CREATE POLICY "ERP staff read movements" ON public.erp_inventory_movements FOR SELECT TO authenticated USING (public.has_erp_role(ARRAY['admin','accountant','sales_staff','inventory_manager','readonly']));
CREATE POLICY "ERP finance manage payments" ON public.erp_payments FOR ALL TO authenticated USING (public.has_erp_role(ARRAY['admin','accountant','sales_staff'])) WITH CHECK (public.has_erp_role(ARRAY['admin','accountant','sales_staff']));
CREATE POLICY "ERP finance manage allocations" ON public.erp_payment_allocations FOR ALL TO authenticated USING (public.has_erp_role(ARRAY['admin','accountant','sales_staff'])) WITH CHECK (public.has_erp_role(ARRAY['admin','accountant','sales_staff']));
CREATE POLICY "ERP finance manage expenses" ON public.erp_expenses FOR ALL TO authenticated USING (public.has_erp_role(ARRAY['admin','accountant'])) WITH CHECK (public.has_erp_role(ARRAY['admin','accountant']));
CREATE POLICY "ERP finance manage income" ON public.erp_income_entries FOR ALL TO authenticated USING (public.has_erp_role(ARRAY['admin','accountant'])) WITH CHECK (public.has_erp_role(ARRAY['admin','accountant']));
CREATE POLICY "ERP staff read accounts" ON public.erp_accounts FOR SELECT TO authenticated USING (public.has_erp_role(ARRAY['admin','accountant','readonly']));
CREATE POLICY "ERP finance manage journals" ON public.erp_journal_entries FOR ALL TO authenticated USING (public.has_erp_role(ARRAY['admin','accountant'])) WITH CHECK (public.has_erp_role(ARRAY['admin','accountant']));
CREATE POLICY "ERP finance manage journal lines" ON public.erp_journal_lines FOR ALL TO authenticated USING (public.has_erp_role(ARRAY['admin','accountant'])) WITH CHECK (public.has_erp_role(ARRAY['admin','accountant']));
CREATE POLICY "ERP finance manage reconciliation" ON public.erp_gst_reconciliation_batches FOR ALL TO authenticated USING (public.has_erp_role(ARRAY['admin','accountant'])) WITH CHECK (public.has_erp_role(ARRAY['admin','accountant']));
CREATE POLICY "ERP finance manage reconciliation items" ON public.erp_gst_reconciliation_items FOR ALL TO authenticated USING (public.has_erp_role(ARRAY['admin','accountant'])) WITH CHECK (public.has_erp_role(ARRAY['admin','accountant']));
CREATE POLICY "ERP staff manage document files" ON public.erp_document_files FOR ALL TO authenticated USING (public.has_erp_role(ARRAY['admin','accountant','sales_staff','inventory_manager'])) WITH CHECK (public.has_erp_role(ARRAY['admin','accountant','sales_staff','inventory_manager']));
CREATE POLICY "ERP admins read audit logs" ON public.erp_audit_logs FOR SELECT TO authenticated USING (public.has_erp_role(ARRAY['admin','accountant']));
CREATE POLICY "ERP staff insert audit logs" ON public.erp_audit_logs FOR INSERT TO authenticated WITH CHECK (public.has_erp_role(ARRAY['admin','accountant','sales_staff','inventory_manager']));
