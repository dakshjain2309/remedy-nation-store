import type { DemoOrder } from '@/lib/store/demo-orders';

export interface LiveOrderItem {
  product_id?: string | null;
  product_name: string;
  variant_name?: string | null;
  quantity: number;
  unit_price: number;
  total_price: number;
}

export interface LiveOrderForErp {
  id: string;
  order_number: string;
  status: 'pending' | 'processing' | 'shipped' | 'delivered' | 'cancelled' | 'refunded';
  payment_status: 'pending' | 'paid' | 'failed' | 'refunded';
  payment_method: string;
  payment_option_label: string;
  payment_reference: string;
  subtotal: number;
  shipping_cost: number;
  tax: number;
  total: number;
  notes: string;
  created_at: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  shipping_address: string;
  city: string;
  state: string;
  postal_code: string;
  items: LiveOrderItem[];
}

export function extractGuestEmail(notes: string | null | undefined): string {
  if (!notes) return '';
  const match = notes.match(/^Guest (?:COD )?order;\s*customer email:\s*([^\r\n]+)/i);
  return match?.[1]?.trim() || '';
}

export function extractPaymentOptionLabel(
  notes: string | null | undefined,
  fallbackMethod: string
): string {
  if (notes) {
    const match = notes.match(/^Payment Option:\s*([^\r\n(]+)/im);
    if (match?.[1]) return match[1].trim();
  }
  const normalized = fallbackMethod.trim().toLowerCase();
  if (normalized === 'cod') return 'Cash on Delivery';
  if (normalized === 'upi' || normalized === 'upi_qr') return 'UPI / QR Code';
  if (normalized === 'bank_transfer') return 'Bank Transfer';
  if (normalized === 'phonepe') return 'PhonePe Online';
  if (normalized === 'stripe' || normalized === 'paypal' || normalized === 'card') {
    return fallbackMethod.toUpperCase();
  }
  return fallbackMethod ? fallbackMethod.toUpperCase() : 'Online';
}

export function extractPaymentReference(notes: string | null | undefined): string {
  if (!notes) return '';
  const match = notes.match(/^Payment Ref\s*\/\s*UTR:\s*([^\r\n]+)/im);
  return match?.[1]?.trim() || '';
}

export function mapPaymentOptionToErpMethod(
  paymentOptionLabel: string,
  fallbackMethod: string
): 'cod' | 'upi' | 'bank_transfer' | 'card' | 'other' {
  const combined = `${paymentOptionLabel} ${fallbackMethod}`.toLowerCase();
  if (combined.includes('upi') || combined.includes('qr')) return 'upi';
  if (combined.includes('phonepe')) {
    return combined.includes('card') ? 'card' : 'upi';
  }
  if (
    combined.includes('bank') ||
    combined.includes('neft') ||
    combined.includes('imps') ||
    combined.includes('rtgs')
  ) {
    return 'bank_transfer';
  }
  if (combined.includes('stripe') || combined.includes('paypal') || combined.includes('card')) {
    return 'card';
  }
  if (combined.includes('cod') || combined.includes('cash on delivery')) return 'cod';
  return 'other';
}

export function toSyncableEcommerceOrder(order: LiveOrderForErp): DemoOrder & {
  customer_phone?: string;
  customer_state?: string;
  customer_city?: string;
  customer_pin_code?: string;
  payment_option_label?: string;
  payment_reference?: string;
  skip_stock_guard?: boolean;
  items: Array<{
    product_id?: string;
    name: string;
    quantity: number;
    price: number;
  }>;
} {
  return {
    id: order.id,
    order_number: order.order_number,
    status: order.status,
    payment_status: order.payment_status,
    payment_method: order.payment_method,
    payment_option_label: order.payment_option_label,
    payment_reference: order.payment_reference,
    customer_email: order.customer_email,
    customer_name: order.customer_name,
    customer_phone: order.customer_phone,
    customer_state: order.state,
    customer_city: order.city,
    customer_pin_code: order.postal_code,
    shipping_address: order.shipping_address,
    subtotal: Number(order.subtotal || 0),
    shipping: Number(order.shipping_cost || 0),
    total: Number(order.total || 0),
    created_at: order.created_at,
    skip_stock_guard: true,
    items: order.items.map((item) => ({
      product_id: item.product_id || undefined,
      name: item.variant_name ? `${item.product_name} (${item.variant_name})` : item.product_name,
      quantity: Number(item.quantity),
      price: Number(item.unit_price),
    })),
  };
}
