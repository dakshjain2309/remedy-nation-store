import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  calculateCheckoutTotals,
  toRazorpaySubunits,
  validateCheckoutCustomer,
  validateCheckoutItems,
  canAccessOrder,
} from '../lib/checkout/policy.ts';
import { canAddCartQuantity, clampCartQuantity } from '../lib/checkout/cart-policy.ts';
import {
  buildRazorpayOrderRequest,
  getRazorpayPaymentState,
  isCapturedRazorpayPayment,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from '../lib/payments/razorpay.ts';
import {
  matchesCatalogProduct,
  parseCatalogFilters,
} from '../lib/storefront/catalog-filters.ts';

const validCustomer = {
  email: 'shopper@example.com',
  name: 'Test Shopper',
  address: '12 Market Road',
  city: 'Delhi',
  state: 'Delhi',
  zip: '110001',
  phone: '+91 98765 43210',
  notes: '',
};

const product = {
  id: 'a57b9c84-972e-4e8d-a5a2-f96a839637f0',
  name: 'Remedy product',
  slug: 'remedy-product',
  description: null,
  price: 42,
  compare_at_price: null,
  type: 'physical',
  category_id: 'category-1',
  sku: null,
  stock_quantity: 3,
  is_active: true,
  is_featured: false,
  digital_file_url: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

test('checkout totals use INR shipping threshold and COD fee without browser-supplied amounts', () => {
  assert.deepEqual(calculateCheckoutTotals(40, 'cod'), {
    shipping: 5.99,
    codFee: 50,
    total: 95.99,
  });
  assert.deepEqual(calculateCheckoutTotals(50, 'razorpay'), {
    shipping: 0,
    codFee: 0,
    total: 50,
  });
  assert.equal(toRazorpaySubunits(50.07), 5007);
  assert.throws(() => toRazorpaySubunits(0));
  assert.deepEqual(buildRazorpayOrderRequest({
    id: 'a57b9c84-972e-4e8d-a5a2-f96a839637f0',
    orderNumber: 'RN-ORDER-001',
    amountSubunits: 5007,
  }), {
    amount: 5007,
    currency: 'INR',
    receipt: 'RN-ORDER-001',
    notes: { internal_order_id: 'a57b9c84-972e-4e8d-a5a2-f96a839637f0' },
  });
});

test('checkout validates Indian contact details and every cart line', () => {
  assert.deepEqual(validateCheckoutCustomer(validCustomer).error, null);
  assert.match(
    validateCheckoutCustomer({ ...validCustomer, phone: '12345' }).error,
    /mobile number/
  );
  assert.match(
    validateCheckoutCustomer({ ...validCustomer, zip: '011001' }).error,
    /PIN code/
  );
  assert.match(
    validateCheckoutCustomer({ ...validCustomer, email: 'not-an-email' }).error,
    /email/
  );

  const validItems = [{
    product_id: product.id,
    variant_id: null,
    quantity: 2,
  }];
  assert.equal(validateCheckoutItems(validItems).error, null);
  assert.match(validateCheckoutItems([{ ...validItems[0], quantity: 21 }]).error, /quantity/);
  assert.match(validateCheckoutItems([{ ...validItems[0], product_id: 'bad' }]).error, /invalid/);
});

test('cart quantity policy respects availability, stock, and the per-line limit', () => {
  assert.equal(canAddCartQuantity(0, 1, product.stock_quantity), true);
  assert.equal(canAddCartQuantity(2, 2, 3), false);
  assert.equal(canAddCartQuantity(0, 1, 0), false);
  assert.equal(canAddCartQuantity(0, 21, 100), false);
  assert.equal(clampCartQuantity(9, 3), 3);
  assert.equal(clampCartQuantity(4, 0), 0);
});

test('catalog filtering keeps active category, search, featured and offer rules', () => {
  const filters = parseCatalogFilters(new URLSearchParams(
    'page=3&pageSize=24&category=herbal-care&search=balm&featured=true&sort=price_asc'
  ));
  assert.equal(filters.page, 3);
  assert.equal(filters.categorySlug, 'herbal-care');
  assert.equal(filters.featuredOnly, true);

  const candidate = {
    is_active: true,
    is_featured: true,
    category_id: 'category-1',
    name: 'Herbal Balm',
    price: 8,
    compare_at_price: 10,
  };
  assert.equal(matchesCatalogProduct(candidate, filters, 'category-1'), true);
  assert.equal(matchesCatalogProduct({ ...candidate, is_active: false }, filters, 'category-1'), false);
  assert.equal(matchesCatalogProduct(candidate, filters, 'category-2'), false);
  assert.equal(
    matchesCatalogProduct(candidate, { ...filters, offersOnly: true }, 'category-1'),
    true
  );
  assert.equal(
    matchesCatalogProduct({ ...candidate, compare_at_price: 7 }, { ...filters, offersOnly: true }, 'category-1'),
    false
  );
});

test('Razorpay signature and payment evidence checks require exact provider values', () => {
  const secret = 'razorpay-test-secret';
  const orderId = 'order_123456789';
  const paymentId = 'pay_987654321';
  const signature = createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  assert.equal(verifyRazorpayPaymentSignature(orderId, paymentId, signature, secret), true);
  assert.equal(verifyRazorpayPaymentSignature(orderId, paymentId, 'bad', secret), false);

  const rawBody = '{"event":"payment.captured"}';
  const webhookSignature = createHmac('sha256', secret).update(rawBody).digest('hex');
  assert.equal(verifyRazorpayWebhookSignature(rawBody, webhookSignature, secret), true);
  assert.equal(verifyRazorpayWebhookSignature(`${rawBody} `, webhookSignature, secret), false);

  const captured = {
    order_id: orderId,
    status: 'captured',
    captured: true,
    currency: 'INR',
    amount: 5000,
  };
  assert.equal(isCapturedRazorpayPayment(captured, { orderId, amountSubunits: 5000 }), true);
  assert.equal(getRazorpayPaymentState(captured), 'paid');
  assert.equal(isCapturedRazorpayPayment({ ...captured, status: 'authorized' }, { orderId, amountSubunits: 5000 }), false);
  assert.equal(getRazorpayPaymentState({ ...captured, status: 'authorized', captured: false }), 'pending');
  assert.equal(getRazorpayPaymentState({ ...captured, status: 'failed', captured: false }), 'failed');
  assert.equal(isCapturedRazorpayPayment({ ...captured, amount: 4999 }, { orderId, amountSubunits: 5000 }), false);
});

test('order confirmation requires the correct account or an unguessable guest token', () => {
  assert.equal(canAccessOrder({ user_id: 'user-1' }, 'user-1', false), true);
  assert.equal(canAccessOrder({ user_id: 'user-1' }, 'user-2', true), false);
  assert.equal(canAccessOrder({ user_id: null }, null, true), true);
  assert.equal(canAccessOrder({ user_id: null }, null, false), false);
});

test('checkout migration keeps RPCs service-role-only and adds idempotent Razorpay finalization', async () => {
  const migration = await readFile(
    new URL('../supabase/migrations/20261220192000_add_storefront_razorpay_checkout.sql', import.meta.url),
    'utf8'
  );
  assert.match(migration, /CREATE UNIQUE INDEX orders_checkout_request_id_key/);
  assert.match(migration, /pg_advisory_xact_lock/);
  assert.match(migration, /payment_method IN \('stripe', 'paypal', 'cod', 'razorpay'\)/);
  assert.match(migration, /upper\(coalesce\(p_currency, ''\)\) <> v_expected_currency/);
  assert.match(migration, /ON CONFLICT \(provider, event_id\) DO NOTHING/);
  assert.match(migration, /REVOKE ALL ON FUNCTION public\.create_storefront_order[\s\S]*FROM PUBLIC, anon, authenticated/);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.create_storefront_order[\s\S]*TO service_role/);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.finalize_online_payment[\s\S]*TO service_role/);
  const previousPaymentMigration = await readFile(
    new URL('../supabase/migrations/20261110220000_harden_online_payment_finalization.sql', import.meta.url),
    'utf8'
  );
  assert.match(previousPaymentMigration, /PRIMARY KEY \(provider, event_id\)/);
});
