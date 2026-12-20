const PAYPAL_API_URL = process.env.NODE_ENV === 'production'
  ? 'https://api-m.paypal.com'
  : 'https://api-m.sandbox.paypal.com';

type PayPalApiObject = Record<string, unknown>;

export type PayPalOrderResponse = {
  id: string;
  status: string;
  purchase_units?: Array<{
    reference_id?: string;
    amount?: { currency_code?: string; value?: string };
    payments?: {
      captures?: Array<{
        id: string;
        status: string;
        amount: { currency_code: string; value: string };
      }>;
    };
  }>;
};

function isRecord(value: unknown): value is PayPalApiObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPayPalOrderResponse(value: unknown): value is PayPalOrderResponse {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.status !== 'string') {
    return false;
  }
  if (value.purchase_units === undefined) return true;
  if (!Array.isArray(value.purchase_units)) return false;
  return value.purchase_units.every((unit) => {
    if (!isRecord(unit)) return false;
    if (unit.reference_id !== undefined && typeof unit.reference_id !== 'string') {
      return false;
    }
    if (unit.payments === undefined) return true;
    if (!isRecord(unit.payments)) return false;
    if (unit.payments.captures === undefined) return true;
    if (!Array.isArray(unit.payments.captures)) return false;
    return unit.payments.captures.every((capture) =>
      isRecord(capture) &&
      typeof capture.id === 'string' &&
      typeof capture.status === 'string' &&
      isRecord(capture.amount) &&
      typeof capture.amount.currency_code === 'string' &&
      typeof capture.amount.value === 'string'
    );
  });
}

async function readPayPalResponse(response: Response): Promise<PayPalApiObject> {
  const body: unknown = await response.json();
  if (!isRecord(body)) {
    throw new Error('PayPal returned an invalid response.');
  }
  return body;
}

async function getAccessToken(): Promise<string> {
  const clientId = process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID?.trim();
  const clientSecret = process.env.PAYPAL_CLIENT_SECRET?.trim();
  if (
    !clientId ||
    !clientSecret ||
    clientId.includes('placeholder') ||
    clientSecret.includes('placeholder')
  ) {
    throw new Error('PayPal is not configured.');
  }

  const auth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const response = await fetch(`${PAYPAL_API_URL}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${auth}`,
    },
    body: 'grant_type=client_credentials',
  });
  if (!response.ok) {
    throw new Error('Unable to authenticate with PayPal.');
  }

  const data = await readPayPalResponse(response);
  if (typeof data.access_token !== 'string' || !data.access_token) {
    throw new Error('PayPal returned an invalid access token response.');
  }
  return data.access_token;
}

export async function createOrder(
  amount: number,
  currency: string = 'EUR',
  orderId: string
): Promise<{ id: string }> {
  if (!Number.isFinite(amount) || amount <= 0 || currency !== 'EUR') {
    throw new Error('Invalid PayPal order amount or currency.');
  }
  const accessToken = await getAccessToken();
  const response = await fetch(`${PAYPAL_API_URL}/v2/checkout/orders`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
      'PayPal-Request-Id': orderId,
    },
    body: JSON.stringify({
      intent: 'CAPTURE',
      purchase_units: [
        {
          reference_id: orderId,
          amount: {
            currency_code: currency,
            value: amount.toFixed(2),
          },
        },
      ],
    }),
  });
  if (!response.ok) {
    throw new Error('PayPal could not create the payment order.');
  }
  const data = await readPayPalResponse(response);
  if (typeof data.id !== 'string' || !data.id) {
    throw new Error('PayPal returned an invalid order response.');
  }
  return { id: data.id };
}

async function requestPayPalOrder(
  paypalOrderId: string,
  accessToken: string,
  capture: boolean
): Promise<PayPalOrderResponse> {
  if (!/^[A-Za-z0-9-]{1,36}$/.test(paypalOrderId)) {
    throw new Error('Invalid PayPal order ID.');
  }
  const response = await fetch(
    `${PAYPAL_API_URL}/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}${capture ? '/capture' : ''}`,
    {
      method: capture ? 'POST' : 'GET',
      headers: {
        ...(capture ? { 'Content-Type': 'application/json' } : {}),
        Authorization: `Bearer ${accessToken}`,
        ...(capture ? { 'PayPal-Request-Id': `c-${paypalOrderId}` } : {}),
      },
    }
  );
  if (!response.ok) {
    throw new Error(capture
      ? 'PayPal could not capture the payment.'
      : 'Unable to verify the PayPal order.');
  }
  const data = await readPayPalResponse(response);
  if (
    !isPayPalOrderResponse(data)
  ) {
    throw new Error('PayPal returned an invalid order response.');
  }
  return data;
}

export async function captureOrder(paypalOrderId: string): Promise<PayPalOrderResponse> {
  return requestPayPalOrder(paypalOrderId, await getAccessToken(), true);
}

export async function getOrder(paypalOrderId: string): Promise<PayPalOrderResponse> {
  return requestPayPalOrder(paypalOrderId, await getAccessToken(), false);
}

export async function verifyWebhookSignature(
  body: string,
  headers: {
    'paypal-auth-algo': string;
    'paypal-cert-url': string;
    'paypal-transmission-id': string;
    'paypal-transmission-sig': string;
    'paypal-transmission-time': string;
  },
  webhookId: string
): Promise<boolean> {
  if (
    !webhookId ||
    Object.values(headers).some((value) => !value || value.length > 2048)
  ) {
    return false;
  }

  const accessToken = await getAccessToken();
  const response = await fetch(
    `${PAYPAL_API_URL}/v1/notifications/verify-webhook-signature`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        auth_algo: headers['paypal-auth-algo'],
        cert_url: headers['paypal-cert-url'],
        transmission_id: headers['paypal-transmission-id'],
        transmission_sig: headers['paypal-transmission-sig'],
        transmission_time: headers['paypal-transmission-time'],
        webhook_id: webhookId,
        webhook_event: JSON.parse(body) as unknown,
      }),
    }
  );
  if (!response.ok) return false;
  const data = await readPayPalResponse(response);
  return data.verification_status === 'SUCCESS';
}
