export const FREE_SHIPPING_THRESHOLD = 50;
export const STANDARD_SHIPPING_COST = 5.99;
export const COD_FEE = 50;
export const MAX_CART_QUANTITY = 20;
export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type CheckoutPaymentMethod = 'cod' | 'razorpay';

export interface CheckoutCustomer {
  email: string;
  name: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  phone: string;
  notes: string;
}

export interface CheckoutItemInput {
  product_id: string;
  variant_id: string | null;
  quantity: number;
}

export function calculateShipping(subtotal: number): number {
  return subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING_COST;
}

export function calculateCheckoutTotals(
  subtotal: number,
  paymentMethod: CheckoutPaymentMethod
) {
  const shipping = calculateShipping(subtotal);
  const codFee = paymentMethod === 'cod' ? COD_FEE : 0;
  const total = Math.round((subtotal + shipping + codFee) * 100) / 100;
  return { shipping, codFee, total };
}

export function toRazorpaySubunits(amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Payment amount must be a positive number');
  }
  return Math.round(amount * 100);
}

export function validateCheckoutCustomer(value: unknown): {
  customer: CheckoutCustomer | null;
  error: string | null;
} {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return { customer: null, error: 'Please enter valid delivery details.' };
  }

  const input = value as Record<string, unknown>;
  const fields = ['email', 'name', 'address', 'city', 'state', 'zip', 'phone'] as const;
  if (fields.some((field) => typeof input[field] !== 'string') ||
      (input.notes !== undefined && input.notes !== null && typeof input.notes !== 'string')) {
    return { customer: null, error: 'Please complete all required checkout fields.' };
  }

  const email = (input.email as string).trim().toLowerCase();
  const name = (input.name as string).trim();
  const address = (input.address as string).trim();
  const city = (input.city as string).trim();
  const state = (input.state as string).trim();
  const zip = (input.zip as string).trim();
  const rawPhone = (input.phone as string).trim();
  if (!/^\+?[0-9()\-\s]+$/.test(rawPhone)) {
    return { customer: null, error: 'Enter a valid 10-digit Indian mobile number.' };
  }
  const phoneDigits = rawPhone.replace(/\D/g, '');
  const phone = phoneDigits.startsWith('91') && phoneDigits.length === 12
    ? phoneDigits.slice(2)
    : phoneDigits;
  const notes = typeof input.notes === 'string' ? input.notes.trim() : '';

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return { customer: null, error: 'Enter a valid email address.' };
  }
  if (!name || name.length > 120 || !address || address.length > 250 ||
      !city || city.length > 100 || !state || state.length > 100) {
    return { customer: null, error: 'Check the name and delivery address fields.' };
  }
  if (!/^[1-9]\d{5}$/.test(zip)) {
    return { customer: null, error: 'Enter a valid 6-digit Indian PIN code.' };
  }
  if (!/^[6-9]\d{9}$/.test(phone)) {
    return { customer: null, error: 'Enter a valid 10-digit Indian mobile number.' };
  }
  if (notes.length > 1000) {
    return { customer: null, error: 'Order notes must be 1,000 characters or fewer.' };
  }

  return {
    customer: { email, name, address, city, state, zip, phone, notes },
    error: null,
  };
}

export function validateCheckoutItems(value: unknown): {
  items: CheckoutItemInput[] | null;
  error: string | null;
} {
  if (!Array.isArray(value) || value.length < 1 || value.length > 30) {
    return { items: null, error: 'Your cart must contain between 1 and 30 items.' };
  }

  const items: CheckoutItemInput[] = [];
  for (const candidate of value) {
    if (typeof candidate !== 'object' || candidate === null || Array.isArray(candidate)) {
      return { items: null, error: 'Your cart contains an invalid item.' };
    }

    const item = candidate as Record<string, unknown>;
    if (typeof item.product_id !== 'string' || !UUID_PATTERN.test(item.product_id) ||
        (item.variant_id !== null && item.variant_id !== undefined &&
          (typeof item.variant_id !== 'string' || !UUID_PATTERN.test(item.variant_id))) ||
        !Number.isInteger(item.quantity) || Number(item.quantity) < 1 ||
        Number(item.quantity) > MAX_CART_QUANTITY) {
      return { items: null, error: 'Your cart contains an invalid product or quantity.' };
    }

    items.push({
      product_id: item.product_id,
      variant_id: typeof item.variant_id === 'string' ? item.variant_id : null,
      quantity: Number(item.quantity),
    });
  }
  return { items, error: null };
}

export function canAccessOrder(
  order: { user_id: string | null },
  authenticatedUserId: string | null,
  validGuestToken: boolean
): boolean {
  if (order.user_id) return authenticatedUserId === order.user_id;
  return validGuestToken;
}
