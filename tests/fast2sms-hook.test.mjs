import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  buildFast2SmsPayload,
  extractIndian10DigitPhone,
  resolveFast2SmsConfigFromEnv,
  sendOtpViaFast2Sms,
  verifyStandardWebhookSignature,
} from '../lib/auth/fast2sms.ts';

function signWebhook({ secretBase64, id, timestamp, body }) {
  const key = Buffer.from(secretBase64, 'base64');
  const sig = crypto
    .createHmac('sha256', key)
    .update(`${id}.${timestamp}.${body}`, 'utf8')
    .digest('base64');
  return `v1,${sig}`;
}

test('extractIndian10DigitPhone normalizes valid Indian numbers and rejects invalid ones', () => {
  assert.equal(extractIndian10DigitPhone('+919876543210'), '9876543210');
  assert.equal(extractIndian10DigitPhone('91 98765-43210'), '9876543210');
  assert.equal(extractIndian10DigitPhone('09876543210'), '9876543210');
  assert.equal(extractIndian10DigitPhone('9876543210'), '9876543210');
  assert.equal(extractIndian10DigitPhone('+14155551234'), null);
  assert.equal(extractIndian10DigitPhone('1234567890'), null);
  assert.equal(extractIndian10DigitPhone('98765'), null);
});

test('verifyStandardWebhookSignature validates Supabase v1,whsec_ secret and rejects tampering/replay', () => {
  const secretBytes = crypto.randomBytes(24).toString('base64');
  const fullSecret = `v1,whsec_${secretBytes}`;
  const nowSec = 1_700_000_000;
  const body = JSON.stringify({ user: { phone: '+919876543210' }, sms: { otp: '482931' } });
  const id = 'msg_test_123';
  const timestamp = String(nowSec);
  const sig = signWebhook({ secretBase64: secretBytes, id, timestamp, body });

  assert.deepEqual(
    verifyStandardWebhookSignature(body, { id, timestamp, signature: sig }, fullSecret, nowSec * 1000),
    { valid: true }
  );

  // Supports secret rotation (multiple space-separated signatures)
  assert.deepEqual(
    verifyStandardWebhookSignature(
      body,
      { id, timestamp, signature: `v1,invalidSig== ${sig}` },
      `whsec_${secretBytes}`,
      nowSec * 1000
    ),
    { valid: true }
  );

  // Tampered body fails
  assert.equal(
    verifyStandardWebhookSignature(`${body} `, { id, timestamp, signature: sig }, fullSecret, nowSec * 1000).valid,
    false
  );

  // Expired timestamp fails
  assert.equal(
    verifyStandardWebhookSignature(body, { id, timestamp, signature: sig }, fullSecret, (nowSec + 600) * 1000).valid,
    false
  );
});

test('resolveFast2SmsConfigFromEnv enforces DLT template fields when route is dlt', () => {
  assert.match(
    resolveFast2SmsConfigFromEnv({}).error ?? '',
    /FAST2SMS_API_KEY/
  );
  assert.match(
    resolveFast2SmsConfigFromEnv({ FAST2SMS_API_KEY: 'key123', FAST2SMS_ROUTE: 'dlt' }).error ?? '',
    /FAST2SMS_SENDER_ID/
  );
  const qConfig = resolveFast2SmsConfigFromEnv({ FAST2SMS_API_KEY: 'key123', FAST2SMS_ROUTE: 'q' });
  assert.equal(qConfig.config?.route, 'q');
});

test('buildFast2SmsPayload and sendOtpViaFast2Sms use raw Authorization header and exact Fast2SMS payloads', async () => {
  const dltPayload = buildFast2SmsPayload({
    config: {
      apiKey: 'raw-key',
      route: 'dlt',
      senderId: 'REMNAT',
      dltMessageId: '175432',
      templateExtraVars: '10',
    },
    phone10: '9876543210',
    otp: '482931',
  });
  assert.deepEqual(dltPayload, {
    route: 'dlt',
    sender_id: 'REMNAT',
    message: '175432',
    variables_values: '482931|10',
    numbers: '9876543210',
  });

  let capturedUrl = '';
  let capturedInit = null;
  const result = await sendOtpViaFast2Sms({
    phone: '+919876543210',
    otp: '482931',
    config: { apiKey: 'test-fast2sms-key', route: 'q', brandName: 'Remedy Nation' },
    fetchImpl: async (url, init) => {
      capturedUrl = String(url);
      capturedInit = init;
      return new Response(JSON.stringify({ return: true, request_id: 'req_1' }), { status: 200 });
    },
  });

  assert.deepEqual(result, { ok: true, requestId: 'req_1' });
  assert.equal(capturedUrl, 'https://www.fast2sms.com/dev/bulkV2');
  assert.equal(capturedInit.headers.Authorization, 'test-fast2sms-key');
  assert.ok(!capturedInit.headers.Authorization.startsWith('Bearer '));
  const sentBody = JSON.parse(capturedInit.body);
  assert.equal(sentBody.route, 'q');
  assert.equal(sentBody.numbers, '9876543210');
  assert.match(sentBody.message, /Remedy Nation OTP is 482931/);

  const failure = await sendOtpViaFast2Sms({
    phone: '+919876543210',
    otp: '482931',
    config: { apiKey: 'test-fast2sms-key', route: 'q' },
    fetchImpl: async () =>
      new Response(JSON.stringify({ return: false, message: 'Invalid Authorization Key' }), {
        status: 401,
      }),
  });
  assert.equal(failure.ok, false);
  assert.match(failure.error, /Invalid Authorization Key/);
});
