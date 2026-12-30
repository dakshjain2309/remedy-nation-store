import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getPhoneLookupCandidates,
  isEmailIdentifier,
  normalizePhoneToE164,
  sanitizeRedirectPath,
} from '../lib/auth/phone.ts';
import { MAX_PRODUCT_IMPORT_ROWS, PRODUCT_IMPORT_BATCH_SIZE } from '../lib/admin/bulk-products.ts';

test('normalizePhoneToE164 handles Indian and international phone formats', () => {
  assert.equal(normalizePhoneToE164('9876543210'), '+919876543210');
  assert.equal(normalizePhoneToE164('09876543210'), '+919876543210');
  assert.equal(normalizePhoneToE164('+91 98765-43210'), '+919876543210');
  assert.equal(normalizePhoneToE164('919876543210'), '+919876543210');
  assert.equal(normalizePhoneToE164('12345'), null);
  assert.equal(normalizePhoneToE164('not-a-phone'), null);
});

test('getPhoneLookupCandidates includes E.164, digits, and 10-digit Indian forms', () => {
  const candidates = getPhoneLookupCandidates('+919876543210');
  assert.ok(candidates.includes('+919876543210'));
  assert.ok(candidates.includes('919876543210'));
  assert.ok(candidates.includes('9876543210'));
});

test('isEmailIdentifier distinguishes emails from phone numbers', () => {
  assert.equal(isEmailIdentifier('buyer@remedynation.in'), true);
  assert.equal(isEmailIdentifier('9876543210'), false);
  assert.equal(isEmailIdentifier('+919876543210'), false);
});

test('sanitizeRedirectPath blocks open redirects and admin paths for customers', () => {
  assert.equal(sanitizeRedirectPath('/checkout'), '/checkout');
  assert.equal(sanitizeRedirectPath('/admin', { allowAdmin: false }), '/account');
  assert.equal(sanitizeRedirectPath('/dashboard/sales', { allowAdmin: false }), '/account');
  assert.equal(sanitizeRedirectPath('/admin', { allowAdmin: true }), '/admin');
  assert.equal(sanitizeRedirectPath('//evil.example/steal'), '/account');
});

test('bulk product import supports more than 500 rows with 500-row RPC batching', () => {
  assert.ok(MAX_PRODUCT_IMPORT_ROWS >= 5000);
  assert.equal(PRODUCT_IMPORT_BATCH_SIZE, 500);
});
