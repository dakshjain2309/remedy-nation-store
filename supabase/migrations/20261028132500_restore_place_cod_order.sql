BEGIN;

CREATE OR REPLACE FUNCTION public.place_cod_order(p_customer jsonb, p_items jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_address_id uuid;
  v_order_id uuid;
  v_order_number text;
  v_subtotal numeric(12,2) := 0;
  v_total numeric(12,2);
  v_item jsonb;
  v_product public.products%ROWTYPE;
  v_variant public.product_variants%ROWTYPE;
  v_variant_id uuid;
  v_qty integer;
  v_price numeric(12,2);
  v_count integer := 0;
  v_lines jsonb := '[]'::jsonb;
  v_line jsonb;
BEGIN
  IF jsonb_typeof(p_items) IS DISTINCT FROM 'array'
     OR jsonb_array_length(p_items) NOT BETWEEN 1 AND 30
     OR p_customer->>'payment' IS DISTINCT FROM 'cod'
     OR length(trim(coalesce(p_customer->>'name', ''))) NOT BETWEEN 1 AND 250
     OR length(trim(coalesce(p_customer->>'email', ''))) NOT BETWEEN 3 AND 250
     OR length(trim(coalesce(p_customer->>'address', ''))) NOT BETWEEN 1 AND 250
     OR length(trim(coalesce(p_customer->>'city', ''))) NOT BETWEEN 1 AND 250
     OR length(trim(coalesce(p_customer->>'state', ''))) NOT BETWEEN 1 AND 250
     OR length(trim(coalesce(p_customer->>'zip', ''))) NOT BETWEEN 1 AND 250
     OR length(trim(coalesce(p_customer->>'phone', ''))) NOT BETWEEN 1 AND 250
  THEN
    RAISE EXCEPTION 'Invalid order';
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    v_count := v_count + 1;
    v_qty := (v_item->>'quantity')::integer;
    IF v_qty NOT BETWEEN 1 AND 20 THEN
      RAISE EXCEPTION 'Invalid quantity';
    END IF;
    SELECT * INTO v_product FROM public.products
      WHERE id = (v_item->>'product_id')::uuid AND is_active = true FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product unavailable';
    END IF;
    v_variant_id := nullif(v_item->>'variant_id', '')::uuid;
    IF v_variant_id IS NOT NULL THEN
      SELECT * INTO v_variant FROM public.product_variants
        WHERE id = v_variant_id AND product_id = v_product.id AND is_active = true FOR UPDATE;
      IF NOT FOUND OR v_variant.stock_quantity < v_qty THEN
        RAISE EXCEPTION 'Variant unavailable';
      END IF;
      v_price := coalesce(v_variant.price, v_product.price);
      UPDATE public.product_variants SET stock_quantity = stock_quantity - v_qty WHERE id = v_variant_id;
    ELSE
      IF v_product.stock_quantity < v_qty THEN
        RAISE EXCEPTION 'Out of stock';
      END IF;
      v_price := v_product.price;
      UPDATE public.products SET stock_quantity = stock_quantity - v_qty WHERE id = v_product.id;
    END IF;
    v_subtotal := v_subtotal + v_price * v_qty;
    v_lines := v_lines || jsonb_build_array(jsonb_build_object(
      'product_id', v_product.id, 'variant_id', v_variant_id,
      'quantity', v_qty, 'unit_price', v_price,
      'total_price', v_price * v_qty, 'product_name', v_product.name,
      'variant_name', CASE WHEN v_variant_id IS NULL THEN NULL ELSE v_variant.name END
    ));
  END LOOP;

  -- Current testing policy: free shipping + ₹50 COD fee, included in shipping_cost.
  v_total := v_subtotal + 50;
  INSERT INTO public.addresses (user_id, full_name, address_line1, city, state, postal_code, country, phone)
  VALUES (NULL, trim(p_customer->>'name'), trim(p_customer->>'address'),
    trim(p_customer->>'city'), trim(p_customer->>'state'), trim(p_customer->>'zip'),
    'IN', trim(p_customer->>'phone')) RETURNING id INTO v_address_id;
  v_order_number := 'RN-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 14));
  INSERT INTO public.orders (user_id, order_number, status, payment_status, payment_method,
    subtotal, shipping_cost, tax, total, shipping_address_id, billing_address_id, notes)
  VALUES (NULL, v_order_number, 'pending', 'pending', 'cod',
    v_subtotal, 50, 0, v_total, v_address_id, v_address_id,
    'Guest COD order; customer email: ' || trim(p_customer->>'email'))
  RETURNING id INTO v_order_id;
  FOR v_line IN SELECT value FROM jsonb_array_elements(v_lines)
  LOOP
    INSERT INTO public.order_items (order_id, product_id, variant_id, quantity,
      unit_price, total_price, product_name, variant_name)
    VALUES (v_order_id, (v_line->>'product_id')::uuid,
      nullif(v_line->>'variant_id','')::uuid, (v_line->>'quantity')::integer,
      (v_line->>'unit_price')::numeric, (v_line->>'total_price')::numeric,
      v_line->>'product_name', v_line->>'variant_name');
  END LOOP;
  RETURN jsonb_build_object('order_number', v_order_number, 'total', v_total);
END;
$function$;

ALTER FUNCTION public.place_cod_order(jsonb, jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.place_cod_order(jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.place_cod_order(jsonb, jsonb) TO service_role;

COMMIT;
