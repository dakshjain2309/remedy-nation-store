import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  canAccessPaymentOrder,
  extractCompletedPayPalCapture,
  isPaymentEvidenceForOrder,
} from '../lib/payments/verification.ts';

const captureResponse = {
  id: 'PAYPAL-ORDER-001',
  status: 'COMPLETED',
  purchase_units: [{
    reference_id: 'a57b9c84-972e-4e8d-a5a2-f96a839637f0',
    payments: {
      captures: [{
        id: 'PAYPAL-CAPTURE-001',
        status: 'COMPLETED',
        amount: { currency_code: 'EUR', value: '12.50' },
      }],
    },
  }],
};

test('PayPal capture evidence requires a completed order and completed capture', () => {
  assert.deepEqual(extractCompletedPayPalCapture(captureResponse), {
    paypalOrderId: 'PAYPAL-ORDER-001',
    captureId: 'PAYPAL-CAPTURE-001',
    referenceId: 'a57b9c84-972e-4e8d-a5a2-f96a839637f0',
    amount: 12.5,
    currency: 'EUR',
  });
  assert.equal(
    extractCompletedPayPalCapture({ ...captureResponse, status: 'APPROVED' }),
    null
  );
  assert.equal(
    extractCompletedPayPalCapture({
      ...captureResponse,
      purchase_units: [{
        ...captureResponse.purchase_units[0],
        payments: {
          captures: [{
            ...captureResponse.purchase_units[0].payments.captures[0],
            status: 'PENDING',
          }],
        },
      }],
    }),
    null
  );
});

test('provider evidence must match the order, stored provider ID, amount, and currency', () => {
  const expected = {
    orderId: 'a57b9c84-972e-4e8d-a5a2-f96a839637f0',
    expectedProviderOrderId: 'PAYPAL-ORDER-001',
    expectedAmount: 12.5,
    expectedCurrency: 'EUR',
    providerOrderId: 'PAYPAL-ORDER-001',
    referenceId: 'a57b9c84-972e-4e8d-a5a2-f96a839637f0',
    amount: 12.5,
    currency: 'EUR',
  };

  assert.equal(isPaymentEvidenceForOrder(expected), true);
  assert.equal(isPaymentEvidenceForOrder({ ...expected, referenceId: 'other-order' }), false);
  assert.equal(isPaymentEvidenceForOrder({ ...expected, providerOrderId: 'other-provider-order' }), false);
  assert.equal(isPaymentEvidenceForOrder({ ...expected, amount: 12.49 }), false);
  assert.equal(isPaymentEvidenceForOrder({ ...expected, currency: 'USD' }), false);
});

test('payment order access rejects another customer and a different payment method', () => {
  const order = { user_id: 'customer-1', payment_method: 'paypal' };
  assert.equal(canAccessPaymentOrder(order, 'customer-1', 'paypal'), true);
  assert.equal(canAccessPaymentOrder(order, 'customer-2', 'paypal'), false);
  assert.equal(canAccessPaymentOrder(order, 'customer-1', 'stripe'), false);
});

test('payment migration serializes finalization and deduplicates provider events', async () => {
  const migration = await readFile(
    new URL('../supabase/migrations/20261110220000_harden_online_payment_finalization.sql', import.meta.url),
    'utf8'
  );
  assert.match(migration, /PRIMARY KEY \(provider, event_id\)/);
  assert.match(migration, /WHERE orders\.id = p_order_id\s+FOR UPDATE/);
  assert.match(migration, /v_payment_status NOT IN \('pending', 'failed'\)/);
  assert.match(migration, /orders\.user_id = p_user_id/);
  assert.match(migration, /v_payment_status = 'paid'/);
  assert.match(migration, /stock_quantity >= v_item\.quantity/);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.finalize_online_payment[\s\S]*TO service_role/);
  assert.match(migration, /REVOKE ALL ON FUNCTION public\.finalize_online_payment[\s\S]*FROM PUBLIC, anon, authenticated/);
});
