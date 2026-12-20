export type CompletedPayPalCapture = {
  paypalOrderId: string;
  captureId: string;
  referenceId: string;
  amount: number;
  currency: string;
};

export function canAccessPaymentOrder(
  order: { user_id: string | null; payment_method: string },
  userId: string,
  provider: 'stripe' | 'paypal'
): boolean {
  return order.user_id === userId && order.payment_method === provider;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseAmount(value: unknown): number | null {
  if (typeof value !== 'string' || !/^\d+(?:\.\d{1,2})?$/.test(value)) {
    return null;
  }
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
}

export function extractCompletedPayPalCapture(
  payload: unknown
): CompletedPayPalCapture | null {
  if (!isRecord(payload) || payload.status !== 'COMPLETED' ||
      typeof payload.id !== 'string' || !Array.isArray(payload.purchase_units) ||
      payload.purchase_units.length !== 1) {
    return null;
  }

  const purchaseUnit = payload.purchase_units[0];
  if (!isRecord(purchaseUnit) || typeof purchaseUnit.reference_id !== 'string' ||
      !isRecord(purchaseUnit.payments) ||
      !Array.isArray(purchaseUnit.payments.captures) ||
      purchaseUnit.payments.captures.length !== 1) {
    return null;
  }

  const capture = purchaseUnit.payments.captures[0];
  if (!isRecord(capture) || capture.status !== 'COMPLETED' ||
      typeof capture.id !== 'string' || !isRecord(capture.amount) ||
      typeof capture.amount.currency_code !== 'string') {
    return null;
  }

  const amount = parseAmount(capture.amount.value);
  if (amount === null) return null;

  return {
    paypalOrderId: payload.id,
    captureId: capture.id,
    referenceId: purchaseUnit.reference_id,
    amount,
    currency: capture.amount.currency_code.toUpperCase(),
  };
}

export function isPaymentEvidenceForOrder(input: {
  orderId: string;
  expectedProviderOrderId: string | null;
  expectedAmount: number;
  expectedCurrency: string;
  providerOrderId: string;
  referenceId: string;
  amount: number;
  currency: string;
}): boolean {
  return input.referenceId === input.orderId &&
    input.expectedProviderOrderId === input.providerOrderId &&
    Number.isFinite(input.expectedAmount) &&
    Math.round(input.amount * 100) === Math.round(input.expectedAmount * 100) &&
    input.currency.toUpperCase() === input.expectedCurrency.toUpperCase();
}
