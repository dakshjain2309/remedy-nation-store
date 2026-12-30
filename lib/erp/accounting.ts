import { round2 } from './gst.ts';
import type {
  ErpAccount,
  ErpDocument,
  ErpExpense,
  ErpIncomeEntry,
  ErpJournalEntry,
  ErpJournalLine,
  ErpPayment,
  ErpPaymentMethod,
  ErpPurchase,
} from './types.ts';

export const CHART_OF_ACCOUNTS: ErpAccount[] = [
  { code: '1000', name: 'Cash in Hand', account_type: 'asset' },
  { code: '1010', name: 'Bank Account', account_type: 'asset' },
  { code: '1100', name: 'Accounts Receivable', account_type: 'asset' },
  { code: '1200', name: 'Inventory Asset', account_type: 'asset' },
  { code: '1300', name: 'Input CGST', account_type: 'asset' },
  { code: '1310', name: 'Input SGST', account_type: 'asset' },
  { code: '1320', name: 'Input IGST', account_type: 'asset' },
  { code: '2000', name: 'Accounts Payable', account_type: 'liability' },
  { code: '2100', name: 'Output CGST', account_type: 'liability' },
  { code: '2110', name: 'Output SGST', account_type: 'liability' },
  { code: '2120', name: 'Output IGST', account_type: 'liability' },
  { code: '2200', name: 'Customer Advances', account_type: 'liability' },
  { code: '3000', name: 'Owner Equity', account_type: 'equity' },
  { code: '4000', name: 'Sales Revenue', account_type: 'income' },
  { code: '4100', name: 'Other Business Income', account_type: 'income' },
  { code: '4200', name: 'Sales Returns & Allowances', account_type: 'income' },
  { code: '5000', name: 'Cost of Goods Sold', account_type: 'expense' },
  { code: '5100', name: 'Purchase Returns', account_type: 'expense' },
  { code: '6000', name: 'Operating Expenses', account_type: 'expense' },
  { code: '6100', name: 'Rent & Utilities', account_type: 'expense' },
  { code: '6200', name: 'Salaries & Wages', account_type: 'expense' },
  { code: '6300', name: 'Shipping & Packaging', account_type: 'expense' },
  { code: '6400', name: 'Marketing & Software', account_type: 'expense' },
];

function accountName(code: string): string {
  return CHART_OF_ACCOUNTS.find((a) => a.code === code)?.name || `Account ${code}`;
}

export function cashOrBankAccount(method?: ErpPaymentMethod): string {
  return method === 'cash' || method === 'cod' ? '1000' : '1010';
}

export function expenseAccountForCategory(category: ErpExpense['category']): string {
  switch (category) {
    case 'rent':
    case 'electricity':
    case 'internet':
      return '6100';
    case 'salary':
      return '6200';
    case 'transport':
    case 'packaging':
      return '6300';
    case 'marketing':
    case 'software':
      return '6400';
    default:
      return '6000';
  }
}

export function isJournalBalanced(lines: ErpJournalLine[]): {
  balanced: boolean;
  totalDebit: number;
  totalCredit: number;
  difference: number;
} {
  const totalDebit = round2(lines.reduce((s, l) => s + (Number(l.debit) || 0), 0));
  const totalCredit = round2(lines.reduce((s, l) => s + (Number(l.credit) || 0), 0));
  const difference = round2(totalDebit - totalCredit);
  return {
    balanced: Math.abs(difference) < 0.02,
    totalDebit,
    totalCredit,
    difference,
  };
}

function makeLine(
  account_code: string,
  debit: number,
  credit: number,
  memo?: string
): ErpJournalLine {
  return {
    account_code,
    account_name: accountName(account_code),
    debit: round2(Math.max(0, debit)),
    credit: round2(Math.max(0, credit)),
    memo,
  };
}

function cleanAndBalance(lines: ErpJournalLine[]): ErpJournalLine[] {
  const filtered = lines.filter((l) => l.debit > 0 || l.credit > 0);
  const check = isJournalBalanced(filtered);
  // Adjust tiny paise round-off (<= 1.00) strictly to Operating Expenses / Other Income
  if (!check.balanced && Math.abs(check.difference) <= 1) {
    if (check.difference > 0) {
      filtered.push(makeLine('4100', 0, check.difference, 'Invoice round-off'));
    } else {
      filtered.push(makeLine('6000', Math.abs(check.difference), 0, 'Invoice round-off'));
    }
  }
  return filtered;
}

export function buildSalesInvoiceJournal(doc: ErpDocument): ErpJournalLine[] {
  const revenueBase = round2(doc.taxable_value + doc.shipping_charge + doc.additional_charges);
  const lines: ErpJournalLine[] = [
    makeLine('1100', doc.grand_total, 0, `${doc.doc_number} receivable`),
    makeLine('4000', 0, revenueBase, `${doc.doc_number} sales revenue`),
    makeLine('2100', 0, doc.cgst_total, 'Output CGST'),
    makeLine('2110', 0, doc.sgst_total, 'Output SGST'),
    makeLine('2120', 0, doc.igst_total, 'Output IGST'),
  ];

  // Recognize Cost of Goods Sold when unit_cost is known
  const cogs = round2(
    doc.items.reduce((sum, item) => sum + (Number(item.unit_cost) || 0) * item.quantity, 0)
  );
  if (cogs > 0) {
    lines.push(makeLine('5000', cogs, 0, `${doc.doc_number} COGS`));
    lines.push(makeLine('1200', 0, cogs, `${doc.doc_number} inventory reduction`));
  }

  return cleanAndBalance(lines);
}

export function buildCreditNoteJournal(doc: ErpDocument): ErpJournalLine[] {
  const revenueBase = round2(doc.taxable_value + doc.shipping_charge + doc.additional_charges);
  const lines: ErpJournalLine[] = [
    makeLine('4200', revenueBase, 0, `${doc.doc_number} sales return`),
    makeLine('2100', doc.cgst_total, 0, 'Output CGST reversal'),
    makeLine('2110', doc.sgst_total, 0, 'Output SGST reversal'),
    makeLine('2120', doc.igst_total, 0, 'Output IGST reversal'),
    makeLine('1100', 0, doc.grand_total, `${doc.doc_number} AR credit`),
  ];

  const cogs = round2(
    doc.items.reduce((sum, item) => sum + (Number(item.unit_cost) || 0) * item.quantity, 0)
  );
  if (cogs > 0) {
    lines.push(makeLine('1200', cogs, 0, `${doc.doc_number} restock`));
    lines.push(makeLine('5000', 0, cogs, `${doc.doc_number} COGS reversal`));
  }

  return cleanAndBalance(lines);
}

export function buildPurchaseJournal(purchase: ErpPurchase): ErpJournalLine[] {
  const lines: ErpJournalLine[] = [
    makeLine('1200', purchase.taxable_value, 0, `${purchase.purchase_number} stock received`),
    makeLine('1300', purchase.cgst_total, 0, 'Input CGST'),
    makeLine('1310', purchase.sgst_total, 0, 'Input SGST'),
    makeLine('1320', purchase.igst_total, 0, 'Input IGST'),
    makeLine('2000', 0, purchase.grand_total, `${purchase.supplier_name} payable`),
  ];
  return cleanAndBalance(lines);
}

export function buildCustomerPaymentJournal(payment: ErpPayment): ErpJournalLine[] {
  const cashAcc = cashOrBankAccount(payment.payment_method);
  const allocated = round2(payment.amount - payment.unallocated_advance);
  const lines: ErpJournalLine[] = [
    makeLine(cashAcc, payment.amount, 0, `${payment.receipt_number} received`),
    makeLine('1100', 0, allocated, 'Applied to customer invoices'),
    makeLine('2200', 0, payment.unallocated_advance, 'Customer advance credit'),
  ];
  return cleanAndBalance(lines);
}

export function buildSupplierPaymentJournal(payment: ErpPayment): ErpJournalLine[] {
  const cashAcc = cashOrBankAccount(payment.payment_method);
  return cleanAndBalance([
    makeLine('2000', payment.amount, 0, `${payment.receipt_number} supplier settlement`),
    makeLine(cashAcc, 0, payment.amount, `${payment.party_name} payout`),
  ]);
}

export function buildExpenseJournal(expense: ErpExpense): ErpJournalLine[] {
  const cashAcc = cashOrBankAccount(expense.payment_method);
  const expAcc = expenseAccountForCategory(expense.category);
  const halfGst = round2(expense.gst_amount / 2);
  return cleanAndBalance([
    makeLine(expAcc, expense.amount, 0, expense.description),
    makeLine('1300', halfGst, 0, 'Input CGST on expense'),
    makeLine('1310', round2(expense.gst_amount - halfGst), 0, 'Input SGST on expense'),
    makeLine(cashAcc, 0, expense.total_amount, `${expense.expense_number} paid`),
  ]);
}

export function buildOtherIncomeJournal(income: ErpIncomeEntry): ErpJournalLine[] {
  const cashAcc = cashOrBankAccount(income.payment_method);
  return cleanAndBalance([
    makeLine(cashAcc, income.amount, 0, income.description),
    makeLine('4100', 0, income.amount, income.category),
  ]);
}

export function buildReversalLines(original: ErpJournalEntry): ErpJournalLine[] {
  return original.lines.map((line) => ({
    account_code: line.account_code,
    account_name: line.account_name,
    debit: line.credit,
    credit: line.debit,
    memo: `Reversal of ${original.entry_number}`,
  }));
}

export interface OutstandingItem {
  id: string;
  number: string;
  date: string;
  balance_due: number;
}

export interface FifoAllocationResult {
  allocations: Array<{
    target_id: string;
    target_number: string;
    allocated_amount: number;
    remaining_due: number;
  }>;
  total_allocated: number;
  unallocated_advance: number;
}

/**
 * Allocates a lump-sum payment across outstanding invoices strictly using FIFO:
 * oldest date first, then lexicographical document number. Any surplus becomes advance credit.
 */
export function allocatePaymentFIFO(
  paymentAmount: number,
  outstanding: OutstandingItem[]
): FifoAllocationResult {
  let remaining = round2(Math.max(0, paymentAmount));
  const sorted = [...outstanding]
    .filter((o) => o.balance_due > 0.001)
    .sort((a, b) => {
      const cmp = a.date.localeCompare(b.date);
      return cmp !== 0 ? cmp : a.number.localeCompare(b.number);
    });

  const allocations: FifoAllocationResult['allocations'] = [];
  let totalAllocated = 0;

  for (const inv of sorted) {
    if (remaining <= 0.001) break;
    const due = round2(inv.balance_due);
    const take = round2(Math.min(remaining, due));
    if (take > 0) {
      allocations.push({
        target_id: inv.id,
        target_number: inv.number,
        allocated_amount: take,
        remaining_due: round2(due - take),
      });
      remaining = round2(remaining - take);
      totalAllocated = round2(totalAllocated + take);
    }
  }

  return {
    allocations,
    total_allocated: totalAllocated,
    unallocated_advance: remaining,
  };
}

export interface TrialBalanceRow {
  code: string;
  name: string;
  account_type: ErpAccount['account_type'];
  debit_total: number;
  credit_total: number;
  net_debit: number;
  net_credit: number;
}

export function computeTrialBalance(entries: ErpJournalEntry[]): {
  rows: TrialBalanceRow[];
  totalDebit: number;
  totalCredit: number;
  balanced: boolean;
} {
  const totals = new Map<string, { dr: number; cr: number }>();
  for (const entry of entries) {
    for (const line of entry.lines) {
      const cur = totals.get(line.account_code) || { dr: 0, cr: 0 };
      cur.dr = round2(cur.dr + line.debit);
      cur.cr = round2(cur.cr + line.credit);
      totals.set(line.account_code, cur);
    }
  }

  const rows: TrialBalanceRow[] = [];
  let totalDebit = 0;
  let totalCredit = 0;

  for (const acc of CHART_OF_ACCOUNTS) {
    const t = totals.get(acc.code);
    if (!t || (t.dr === 0 && t.cr === 0)) continue;
    const net = round2(t.dr - t.cr);
    const net_debit = net > 0 ? net : 0;
    const net_credit = net < 0 ? Math.abs(net) : 0;
    totalDebit = round2(totalDebit + net_debit);
    totalCredit = round2(totalCredit + net_credit);
    rows.push({
      code: acc.code,
      name: acc.name,
      account_type: acc.account_type,
      debit_total: t.dr,
      credit_total: t.cr,
      net_debit,
      net_credit,
    });
  }

  return {
    rows,
    totalDebit,
    totalCredit,
    balanced: Math.abs(totalDebit - totalCredit) < 0.05,
  };
}

export function computeFinancialStatements(entries: ErpJournalEntry[]) {
  const tb = computeTrialBalance(entries);
  const byCode = new Map(tb.rows.map((r) => [r.code, r]));
  const bal = (code: string) => {
    const row = byCode.get(code);
    if (!row) return 0;
    return row.account_type === 'asset' || row.account_type === 'expense'
      ? round2(row.debit_total - row.credit_total)
      : round2(row.credit_total - row.debit_total);
  };

  const salesRevenue = bal('4000');
  const salesReturns = round2(-bal('4200')); // contra-income debit
  const netSales = round2(salesRevenue - salesReturns);
  const otherIncome = bal('4100');
  const cogs = bal('5000');
  const purchaseReturns = round2(-bal('5100'));
  const netCogs = round2(cogs - purchaseReturns);
  const grossProfit = round2(netSales - netCogs);

  const operatingExpenses = round2(
    bal('6000') + bal('6100') + bal('6200') + bal('6300') + bal('6400')
  );
  const netProfit = round2(grossProfit + otherIncome - operatingExpenses);

  // Balance Sheet snapshots
  const cash = bal('1000');
  const bank = bal('1010');
  const ar = bal('1100');
  const inventory = bal('1200');
  const inputGst = round2(bal('1300') + bal('1310') + bal('1320'));
  const totalAssets = round2(cash + bank + ar + inventory + inputGst);

  const ap = bal('2000');
  const outputGst = round2(bal('2100') + bal('2110') + bal('2120'));
  const customerAdvances = bal('2200');
  const totalLiabilities = round2(ap + outputGst + customerAdvances);
  const equityBase = bal('3000');
  const totalEquity = round2(equityBase + netProfit);

  return {
    trialBalance: tb,
    pnl: {
      salesRevenue,
      salesReturns,
      netSales,
      otherIncome,
      netCogs,
      grossProfit,
      operatingExpenses,
      netProfit,
      expenseBreakdown: [
        { label: 'Rent & Utilities', amount: bal('6100') },
        { label: 'Salaries & Wages', amount: bal('6200') },
        { label: 'Shipping & Packaging', amount: bal('6300') },
        { label: 'Marketing & Software', amount: bal('6400') },
        { label: 'General Operating', amount: bal('6000') },
      ],
    },
    balanceSheet: {
      assets: { cash, bank, ar, inventory, inputGst, totalAssets },
      liabilities: { ap, outputGst, customerAdvances, totalLiabilities },
      equity: { ownerEquity: equityBase, currentEarnings: netProfit, totalEquity },
    },
  };
}
