import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  PHONEPE_MERCHANT_ORDER_PATTERN,
  extractPhonePeMerchantOrderId,
  generateMerchantOrderId,
  isAllowedPhonePeRedirectUrl,
  mergeOrderPaymentNote,
  verifyPhonePeWebhookAuth,
} from '../lib/phonepe.ts';

test('generateMerchantOrderId produces unique, wildcard-free PhonePe IDs', () => {
  const a = generateMerchantOrderId();
  const b = generateMerchantOrderId();
  assert.notEqual(a, b);
  assert.match(a, PHONEPE_MERCHANT_ORDER_PATTERN);
  assert.match(b, PHONEPE_MERCHANT_ORDER_PATTERN);
  assert.equal(a.includes('%'), false);
  assert.equal(a.includes('_'), false);
});

test('extractPhonePeMerchantOrderId extracts only the dedicated line', () => {
  const id = generateMerchantOrderId();
  const notes = [
    'Guest order; customer email: buyer@example.com',
    'Payment Option: PhonePe Online (pending payment)',
    `PhonePe Merchant Order ID: ${id}`,
  ].join('\n');

  assert.equal(extractPhonePeMerchantOrderId(notes), id);
  assert.equal(extractPhonePeMerchantOrderId('No PhonePe reference here'), '');
});

test('isAllowedPhonePeRedirectUrl strictly allowlists PhonePe HTTPS hosts', () => {
  assert.equal(
    isAllowedPhonePeRedirectUrl('https://mercury-uat.phonepe.com/transact/pg?token=abc'),
    true
  );
  assert.equal(isAllowedPhonePeRedirectUrl('https://phonepe.com/pay'), true);
  assert.equal(isAllowedPhonePeRedirectUrl('http://mercury-uat.phonepe.com/pay'), false);
  assert.equal(isAllowedPhonePeRedirectUrl('https://phonepe.com.evil.example/pay'), false);
  assert.equal(isAllowedPhonePeRedirectUrl('https://evil.example/?next=phonepe.com'), false);
  assert.equal(isAllowedPhonePeRedirectUrl('javascript:alert(1)'), false);
  assert.equal(isAllowedPhonePeRedirectUrl(''), false);
});

test('verifyPhonePeWebhookAuth validates SHA-256 username:password hash', () => {
  const user = 'remedynation_hook';
  const pass = 's3cr3t-pass';
  const validHash = crypto.createHash('sha256').update(`${user}:${pass}`, 'utf8').digest('hex');

  assert.equal(verifyPhonePeWebhookAuth(validHash, user, pass), true);
  assert.equal(verifyPhonePeWebhookAuth(validHash.toUpperCase(), user, pass), true);
  assert.equal(verifyPhonePeWebhookAuth(validHash.slice(0, -1) + '0', user, pass), false);
  assert.equal(verifyPhonePeWebhookAuth(null, user, pass), false);
  assert.equal(verifyPhonePeWebhookAuth(validHash, '', pass), false);
});

test('mergeOrderPaymentNote preserves guest email and updates payment lines in place', () => {
  const initial = [
    'Guest order; customer email: buyer@example.com',
    'Payment Option: PhonePe Online (pending payment)',
    'PhonePe Merchant Order ID: RNPP-ABC123-112233445566',
  ].join('\n');

  const updated = mergeOrderPaymentNote(initial, {
    optionLabel: 'PhonePe Online (UPI_QR) (paid)',
    phonePeOrderId: 'OMO2403282020198641071317',
    paymentReference: 'TXN998877',
  });

  assert.match(updated, /Guest order; customer email: buyer@example\.com/);
  assert.equal((updated.match(/^Payment Option:/gm) || []).length, 1);
  assert.match(updated, /Payment Option: PhonePe Online \(UPI_QR\) \(paid\)/);
  assert.match(updated, /PhonePe Order ID: OMO2403282020198641071317/);
  assert.match(updated, /Payment Ref \/ UTR: TXN998877/);
});
