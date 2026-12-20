BEGIN;

ALTER TABLE public.orders
  ADD COLUMN checkout_request_id uuid,
  ADD COLUMN guest_confirmation_token_hash text,
  ADD COLUMN customer_email text,
  ADD COLUMN customer_phone text,
  ADD COLUMN cod_fee numeric(10, 2) NOT NULL DEFAULT 0 CHECK (cod_fee >= 0),
  ADD COLUMN razorpay_order_id text,
  ADD COLUMN razorpay_payment_id text;

CREATE UNIQUE INDEX orders_checkout_request_id_key
  ON public.orders (checkout_request_id)
  WHERE checkout_request_id IS NOT NULL;

CREATE UNIQUE INDEX orders_razorpay_order_id_key
  ON public.orders (razorpay_order_id)
  WHERE razorpay_order_id IS NOT NULL;

ALTER TABLE public.orders
  DROP CONSTRAINT orders_payment_method_check,
  ADD CONSTRAINT orders_payment_method_check
    CHECK (payment_method IN ('stripe', 'paypal', 'cod', 'razorpay'));

ALTER TABLE public.payment_webhook_event_receipts
  DROP CONSTRAINT payment_webhook_event_receipts_provider_check,
  ADD CONSTRAINT payment_webhook_event_receipts_provider_check
    CHECK (provider IN ('stripe', 'paypal', 'razorpay'));

CREATE OR REPLACE FUNCTION public.create_storefront_order(
  p_customer jsonb,
  p_items jsonb,
  p_payment_method text,
  p_checkout_request_id uuid,
  p_confirmation_token_hash text,
  p_user_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_existing public.orders%ROWTYPE;
  v_address_id uuid;
  v_order_id uuid;
  v_order_number text;
  v_subtotal numeric(12,2) := 0;
  v_shipping numeric(12,2);
  v_cod_fee numeric(12,2) := 0;
  v_total numeric(12,2);
  v_item jsonb;
  v_product public.products%ROWTYPE;
  v_variant public.product_variants%ROWTYPE;
  v_variant_id uuid;
  v_qty integer;
  v_price numeric(12,2);
  v_lines jsonb := '[]'::jsonb;
  v_line jsonb;
  v_group record;
  v_email text;
  v_name text;
  v_address text;
  v_city text;
  v_state text;
  v_zip text;
  v_phone text;
  v_notes text;
BEGIN
  IF jsonb_typeof(p_customer) IS DISTINCT FROM 'object'
     OR p_payment_method IS NULL
     OR p_payment_method NOT IN ('cod', 'razorpay')
     OR p_checkout_request_id IS NULL
     OR p_confirmation_token_hash IS NULL
     OR p_confirmation_token_hash !~ '^[a-f0-9]{64}$'
  THEN
    RAISE EXCEPTION 'Invalid checkout request';
  END IF;
  IF p_customer ? 'notes'
     AND jsonb_typeof(p_customer->'notes') IS DISTINCT FROM 'string'
     AND jsonb_typeof(p_customer->'notes') IS DISTINCT FROM 'null'
  THEN
    RAISE EXCEPTION 'Invalid checkout notes';
  END IF;
  IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Invalid checkout items';
  END IF;
  IF jsonb_array_length(p_items) NOT BETWEEN 1 AND 30 THEN
    RAISE EXCEPTION 'Invalid checkout items';
  END IF;

  v_email := lower(trim(coalesce(p_customer->>'email', '')));
  v_name := trim(coalesce(p_customer->>'name', ''));
  v_address := trim(coalesce(p_customer->>'address', ''));
  v_city := trim(coalesce(p_customer->>'city', ''));
  v_state := trim(coalesce(p_customer->>'state', ''));
  v_zip := trim(coalesce(p_customer->>'zip', ''));
  v_phone := trim(coalesce(p_customer->>'phone', ''));
  v_notes := nullif(trim(coalesce(p_customer->>'notes', '')), '');

  IF length(v_email) NOT BETWEEN 3 AND 254
     OR v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
     OR length(v_name) NOT BETWEEN 1 AND 120
     OR length(v_address) NOT BETWEEN 1 AND 250
     OR length(v_city) NOT BETWEEN 1 AND 100
     OR length(v_state) NOT BETWEEN 1 AND 100
     OR v_zip !~ '^[1-9][0-9]{5}$'
     OR v_phone !~ '^[6-9][0-9]{9}$'
     OR length(coalesce(v_notes, '')) > 1000
  THEN
    RAISE EXCEPTION 'Invalid checkout details';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_checkout_request_id::text, 0)
  );
  SELECT * INTO v_existing
  FROM public.orders
  WHERE checkout_request_id = p_checkout_request_id
  FOR UPDATE;

  IF FOUND THEN
    IF v_existing.payment_method IS DISTINCT FROM p_payment_method
       OR v_existing.user_id IS DISTINCT FROM p_user_id
       OR v_existing.customer_email IS DISTINCT FROM v_email
       OR v_existing.guest_confirmation_token_hash IS DISTINCT FROM p_confirmation_token_hash
       OR v_existing.status IN ('cancelled', 'refunded')
       OR v_existing.payment_status = 'refunded'
    THEN
      RAISE EXCEPTION 'Checkout request was already used';
    END IF;
    RETURN jsonb_build_object(
      'order_id', v_existing.id,
      'order_number', v_existing.order_number,
      'subtotal', v_existing.subtotal,
      'shipping', v_existing.shipping_cost,
      'cod_fee', v_existing.cod_fee,
      'total', v_existing.total,
      'payment_status', v_existing.payment_status,
      'razorpay_order_id', v_existing.razorpay_order_id
    );
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    IF jsonb_typeof(v_item) IS DISTINCT FROM 'object'
       OR jsonb_typeof(v_item->'product_id') IS DISTINCT FROM 'string'
       OR (v_item->>'product_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       OR (
         jsonb_typeof(v_item->'variant_id') IS DISTINCT FROM 'string'
         AND jsonb_typeof(v_item->'variant_id') IS DISTINCT FROM 'null'
       )
       OR (jsonb_typeof(v_item->'variant_id') = 'string'
         AND (v_item->>'variant_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
       OR jsonb_typeof(v_item->'quantity') IS DISTINCT FROM 'number'
       OR (v_item->>'quantity') !~ '^[0-9]+$'
       OR (v_item->>'quantity')::integer NOT BETWEEN 1 AND 20
    THEN
      RAISE EXCEPTION 'Invalid cart item';
    END IF;
  END LOOP;

  FOR v_group IN
    SELECT
      value->>'product_id' AS product_id,
      CASE WHEN value->'variant_id' = 'null'::jsonb THEN NULL ELSE value->>'variant_id' END AS variant_id,
      sum((value->>'quantity')::integer)::integer AS quantity
    FROM jsonb_array_elements(p_items) AS entries(value)
    GROUP BY value->>'product_id',
      CASE WHEN value->'variant_id' = 'null'::jsonb THEN NULL ELSE value->>'variant_id' END
    ORDER BY value->>'product_id',
      CASE WHEN value->'variant_id' = 'null'::jsonb THEN '' ELSE value->>'variant_id' END
  LOOP
    v_qty := v_group.quantity;
    IF v_qty NOT BETWEEN 1 AND 600 THEN
      RAISE EXCEPTION 'Invalid cart quantity';
    END IF;

    SELECT * INTO v_product
    FROM public.products
    WHERE id = v_group.product_id::uuid AND is_active = true
    FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product unavailable';
    END IF;

    v_variant_id := null;
    IF v_group.variant_id IS NOT NULL THEN
      v_variant_id := v_group.variant_id::uuid;
      SELECT * INTO v_variant
      FROM public.product_variants
      WHERE id = v_variant_id AND product_id = v_product.id AND is_active = true
      FOR UPDATE;
      IF NOT FOUND OR v_variant.stock_quantity < v_qty THEN
        RAISE EXCEPTION 'Variant unavailable or out of stock';
      END IF;
      v_price := coalesce(v_variant.price, v_product.price);
    ELSE
      IF EXISTS (
        SELECT 1
        FROM public.product_variants AS active_variants
        WHERE active_variants.product_id = v_product.id
          AND active_variants.is_active = true
      ) THEN
        RAISE EXCEPTION 'A product variant must be selected';
      END IF;
      IF v_product.stock_quantity < v_qty THEN
        RAISE EXCEPTION 'Product is out of stock';
      END IF;
      v_price := v_product.price;
    END IF;

    IF p_payment_method = 'cod' THEN
      IF v_variant_id IS NOT NULL THEN
        UPDATE public.product_variants
        SET stock_quantity = stock_quantity - v_qty
        WHERE id = v_variant_id AND stock_quantity >= v_qty;
      ELSE
        UPDATE public.products
        SET stock_quantity = stock_quantity - v_qty
        WHERE id = v_product.id AND stock_quantity >= v_qty;
      END IF;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Insufficient inventory';
      END IF;
    END IF;

    v_subtotal := v_subtotal + v_price * v_qty;
    v_lines := v_lines || jsonb_build_array(jsonb_build_object(
      'product_id', v_product.id,
      'variant_id', v_variant_id,
      'quantity', v_qty,
      'unit_price', v_price,
      'total_price', v_price * v_qty,
      'product_name', v_product.name,
      'variant_name', CASE WHEN v_variant_id IS NULL THEN NULL ELSE v_variant.name END
    ));
  END LOOP;

  v_shipping := CASE WHEN v_subtotal >= 50 THEN 0 ELSE 5.99 END;
  IF p_payment_method = 'cod' THEN
    v_cod_fee := 50;
  END IF;
  v_total := v_subtotal + v_shipping + v_cod_fee;

  INSERT INTO public.addresses (
    user_id, full_name, address_line1, city, state, postal_code, country, phone
  )
  VALUES (
    p_user_id, v_name, v_address, v_city, v_state, v_zip, 'IN', '+91' || v_phone
  )
  RETURNING id INTO v_address_id;

  v_order_number := 'RN-' || upper(substr(replace(pg_catalog.gen_random_uuid()::text, '-', ''), 1, 14));
  INSERT INTO public.orders (
    user_id, order_number, status, payment_status, payment_method,
    subtotal, shipping_cost, cod_fee, tax, total, shipping_address_id,
    billing_address_id, notes, checkout_request_id,
    guest_confirmation_token_hash, customer_email, customer_phone
  )
  VALUES (
    p_user_id, v_order_number, 'pending', 'pending', p_payment_method,
    v_subtotal, v_shipping, v_cod_fee, 0, v_total, v_address_id,
    v_address_id, v_notes, p_checkout_request_id,
    p_confirmation_token_hash, v_email, '+91' || v_phone
  )
  RETURNING id INTO v_order_id;

  FOR v_line IN SELECT value FROM jsonb_array_elements(v_lines)
  LOOP
    INSERT INTO public.order_items (
      order_id, product_id, variant_id, quantity, unit_price,
      total_price, product_name, variant_name
    )
    VALUES (
      v_order_id, (v_line->>'product_id')::uuid,
      nullif(v_line->>'variant_id', 'null')::uuid,
      (v_line->>'quantity')::integer,
      (v_line->>'unit_price')::numeric,
      (v_line->>'total_price')::numeric,
      v_line->>'product_name', v_line->>'variant_name'
    );
  END LOOP;

  RETURN jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'subtotal', v_subtotal,
    'shipping', v_shipping,
    'cod_fee', v_cod_fee,
    'total', v_total,
    'payment_status', 'pending',
    'razorpay_order_id', NULL
  );
END;
$function$;

ALTER FUNCTION public.create_storefront_order(jsonb, jsonb, text, uuid, text, uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.create_storefront_order(jsonb, jsonb, text, uuid, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_storefront_order(jsonb, jsonb, text, uuid, text, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.bind_razorpay_payment_order(
  p_order_id uuid,
  p_razorpay_order_id text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_payment_method text;
  v_payment_status text;
  v_existing_order_id text;
BEGIN
  IF p_order_id IS NULL OR p_razorpay_order_id IS NULL
     OR length(p_razorpay_order_id) NOT BETWEEN 1 AND 255
  THEN
    RAISE EXCEPTION 'Invalid Razorpay order binding';
  END IF;

  SELECT payment_method, payment_status, razorpay_order_id
  INTO v_payment_method, v_payment_status, v_existing_order_id
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND OR v_payment_method IS DISTINCT FROM 'razorpay'
     OR v_payment_status NOT IN ('pending', 'failed')
  THEN
    RAISE EXCEPTION 'Order is not available for Razorpay payment';
  END IF;
  IF v_existing_order_id IS NOT NULL
     AND v_existing_order_id IS DISTINCT FROM p_razorpay_order_id
  THEN
    RAISE EXCEPTION 'Order is already bound to another Razorpay order';
  END IF;

  UPDATE public.orders
  SET razorpay_order_id = p_razorpay_order_id
  WHERE id = p_order_id;
END;
$function$;

ALTER FUNCTION public.bind_razorpay_payment_order(uuid, text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.bind_razorpay_payment_order(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bind_razorpay_payment_order(uuid, text) TO service_role;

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
  v_expected_currency text;
BEGIN
  v_expected_currency := CASE WHEN p_provider = 'razorpay' THEN 'INR' ELSE 'EUR' END;
  IF p_provider IS NULL
     OR p_provider NOT IN ('stripe', 'paypal', 'razorpay')
     OR p_event_id IS NULL
     OR length(p_event_id) NOT BETWEEN 1 AND 255
     OR p_event_type IS NULL
     OR length(p_event_type) NOT BETWEEN 1 AND 255
     OR p_order_id IS NULL
     OR p_provider_order_id IS NULL
     OR length(p_provider_order_id) NOT BETWEEN 1 AND 255
     OR p_amount IS NULL
     OR p_amount < 0
     OR upper(coalesce(p_currency, '')) <> v_expected_currency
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
      WHEN 'paypal' THEN orders.paypal_order_id
      ELSE orders.razorpay_order_id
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
