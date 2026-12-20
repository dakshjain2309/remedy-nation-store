BEGIN;

CREATE TABLE public.payment_webhook_event_receipts (
  provider text NOT NULL CHECK (provider IN ('stripe', 'paypal')),
  event_id text NOT NULL CHECK (length(event_id) BETWEEN 1 AND 255),
  event_type text NOT NULL CHECK (length(event_type) BETWEEN 1 AND 255),
  order_id uuid,
  received_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  PRIMARY KEY (provider, event_id)
);

ALTER TABLE public.payment_webhook_event_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.payment_webhook_event_receipts FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.bind_online_payment_order(
  p_order_id uuid,
  p_user_id uuid,
  p_provider text,
  p_provider_order_id text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_payment_method text;
  v_payment_status text;
  v_existing_provider_order_id text;
BEGIN
  IF p_provider NOT IN ('stripe', 'paypal')
     OR p_provider_order_id IS NULL
     OR length(p_provider_order_id) NOT BETWEEN 1 AND 255
     OR p_user_id IS NULL
  THEN
    RAISE EXCEPTION 'Invalid online payment binding';
  END IF;

  SELECT orders.payment_method, orders.payment_status,
    CASE p_provider
      WHEN 'stripe' THEN orders.stripe_payment_intent_id
      ELSE orders.paypal_order_id
    END
  INTO v_payment_method, v_payment_status, v_existing_provider_order_id
  FROM public.orders AS orders
  WHERE orders.id = p_order_id
    AND orders.user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND
     OR v_payment_method IS DISTINCT FROM p_provider
     OR v_payment_status IS DISTINCT FROM 'pending'
  THEN
    RAISE EXCEPTION 'Order is not available for this payment';
  END IF;

  IF v_existing_provider_order_id IS NOT NULL
     AND v_existing_provider_order_id IS DISTINCT FROM p_provider_order_id
  THEN
    RAISE EXCEPTION 'Order is already bound to another provider order';
  END IF;

  IF p_provider = 'stripe' THEN
    UPDATE public.orders
    SET stripe_payment_intent_id = p_provider_order_id
    WHERE id = p_order_id;
  ELSE
    UPDATE public.orders
    SET paypal_order_id = p_provider_order_id
    WHERE id = p_order_id;
  END IF;
END;
$function$;

ALTER FUNCTION public.bind_online_payment_order(uuid, uuid, text, text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.bind_online_payment_order(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bind_online_payment_order(uuid, uuid, text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.finalize_online_payment(
  p_provider text,
  p_event_id text,
  p_event_type text,
  p_order_id uuid,
  p_provider_order_id text,
  p_amount numeric,
  p_currency text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_payment_method text;
  v_payment_status text;
  v_order_total numeric;
  v_existing_provider_order_id text;
  v_item record;
  v_stock_id uuid;
BEGIN
  IF p_provider NOT IN ('stripe', 'paypal')
     OR p_event_id IS NULL
     OR length(p_event_id) NOT BETWEEN 1 AND 255
     OR p_event_type IS NULL
     OR length(p_event_type) NOT BETWEEN 1 AND 255
     OR p_order_id IS NULL
     OR p_provider_order_id IS NULL
     OR length(p_provider_order_id) NOT BETWEEN 1 AND 255
     OR p_amount IS NULL
     OR p_amount < 0
     OR upper(coalesce(p_currency, '')) <> 'EUR'
  THEN
    RAISE EXCEPTION 'Invalid online payment evidence';
  END IF;

  INSERT INTO public.payment_webhook_event_receipts (
    provider, event_id, event_type, order_id
  )
  VALUES (p_provider, p_event_id, p_event_type, p_order_id)
  ON CONFLICT (provider, event_id) DO NOTHING;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  SELECT orders.payment_method, orders.payment_status, orders.total,
    CASE p_provider
      WHEN 'stripe' THEN orders.stripe_payment_intent_id
      ELSE orders.paypal_order_id
    END
  INTO v_payment_method, v_payment_status, v_order_total, v_existing_provider_order_id
  FROM public.orders AS orders
  WHERE orders.id = p_order_id
  FOR UPDATE;

  IF NOT FOUND
     OR v_payment_method IS DISTINCT FROM p_provider
     OR v_existing_provider_order_id IS DISTINCT FROM p_provider_order_id
     OR round(v_order_total, 2) IS DISTINCT FROM round(p_amount, 2)
  THEN
    RAISE EXCEPTION 'Payment does not match the stored order';
  END IF;

  IF v_payment_status = 'paid' THEN
    RETURN false;
  END IF;

  IF v_payment_status NOT IN ('pending', 'failed') THEN
    RAISE EXCEPTION 'Order cannot transition to paid';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.order_items AS items WHERE items.order_id = p_order_id
  ) THEN
    RAISE EXCEPTION 'Order has no items';
  END IF;

  FOR v_item IN
    SELECT items.product_id, items.variant_id, items.quantity
    FROM public.order_items AS items
    WHERE items.order_id = p_order_id
    ORDER BY coalesce(items.variant_id, items.product_id), items.id
  LOOP
    IF v_item.variant_id IS NOT NULL THEN
      UPDATE public.product_variants AS variants
      SET stock_quantity = variants.stock_quantity - v_item.quantity
      WHERE variants.id = v_item.variant_id
        AND variants.product_id = v_item.product_id
        AND variants.stock_quantity >= v_item.quantity
      RETURNING variants.id INTO v_stock_id;
    ELSE
      UPDATE public.products AS products
      SET stock_quantity = products.stock_quantity - v_item.quantity
      WHERE products.id = v_item.product_id
        AND products.stock_quantity >= v_item.quantity
      RETURNING products.id INTO v_stock_id;
    END IF;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Insufficient or unavailable inventory for paid order';
    END IF;
  END LOOP;

  INSERT INTO public.digital_downloads (
    order_item_id, download_token, max_downloads, expires_at
  )
  SELECT items.id, pg_catalog.gen_random_uuid()::text, 5,
    pg_catalog.now() + interval '7 days'
  FROM public.order_items AS items
  JOIN public.products AS products ON products.id = items.product_id
  WHERE items.order_id = p_order_id
    AND products.type = 'digital'
    AND NOT EXISTS (
      SELECT 1 FROM public.digital_downloads AS downloads
      WHERE downloads.order_item_id = items.id
    );

  UPDATE public.orders
  SET payment_status = 'paid',
      status = 'processing'
  WHERE id = p_order_id;

  RETURN true;
END;
$function$;

ALTER FUNCTION public.finalize_online_payment(text, text, text, uuid, text, numeric, text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.finalize_online_payment(text, text, text, uuid, text, numeric, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_online_payment(text, text, text, uuid, text, numeric, text) TO service_role;

COMMIT;
