BEGIN;

REVOKE INSERT ON TABLE
  public.orders,
  public.order_items,
  public.digital_downloads
FROM PUBLIC, anon, authenticated;

DO $revoke_client_column_inserts$
DECLARE
  table_name text;
  column_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'orders',
    'order_items',
    'digital_downloads'
  ]
  LOOP
    FOR column_name IN
      SELECT attribute.attname::text
      FROM pg_catalog.pg_attribute AS attribute
      WHERE attribute.attrelid =
        pg_catalog.to_regclass(pg_catalog.format('public.%I', table_name))
        AND attribute.attnum > 0
        AND NOT attribute.attisdropped
    LOOP
      EXECUTE pg_catalog.format(
        'REVOKE INSERT (%I) ON TABLE public.%I FROM PUBLIC, anon, authenticated',
        column_name,
        table_name
      );
    END LOOP;
  END LOOP;
END;
$revoke_client_column_inserts$;

DROP POLICY IF EXISTS "Users can insert their own orders"
  ON public.orders;
DROP POLICY IF EXISTS "Order items can be inserted with orders"
  ON public.order_items;
DROP POLICY IF EXISTS "Downloads can be created with orders"
  ON public.digital_downloads;
DROP POLICY IF EXISTS "Admins can manage downloads"
  ON public.digital_downloads;

CREATE POLICY "Admins can view digital downloads"
  ON public.digital_downloads
  FOR SELECT
  TO authenticated
  USING (public.is_store_admin());

CREATE POLICY "Admins can update digital downloads"
  ON public.digital_downloads
  FOR UPDATE
  TO authenticated
  USING (public.is_store_admin())
  WITH CHECK (public.is_store_admin());

CREATE POLICY "Admins can delete digital downloads"
  ON public.digital_downloads
  FOR DELETE
  TO authenticated
  USING (public.is_store_admin());

DO $verify_client_insert_privileges$
DECLARE
  role_name text;
  table_name text;
  table_oid regclass;
  column_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated']
  LOOP
    FOREACH table_name IN ARRAY ARRAY[
      'orders',
      'order_items',
      'digital_downloads'
    ]
    LOOP
      table_oid := pg_catalog.to_regclass(
        pg_catalog.format('public.%I', table_name)
      );
      IF table_oid IS NULL THEN
        RAISE EXCEPTION 'Required table public.% is missing', table_name;
      END IF;

      IF pg_catalog.has_table_privilege(
        role_name::name,
        table_oid::oid,
        'INSERT'
      ) THEN
        RAISE EXCEPTION 'Role % retains INSERT on public.%', role_name, table_name;
      END IF;

      FOR column_name IN
        SELECT attribute.attname::text
        FROM pg_catalog.pg_attribute AS attribute
        WHERE attribute.attrelid = table_oid
          AND attribute.attnum > 0
          AND NOT attribute.attisdropped
      LOOP
        IF pg_catalog.has_column_privilege(
          role_name::name,
          table_oid::oid,
          column_name::name,
          'INSERT'
        ) THEN
          RAISE EXCEPTION 'Role % retains INSERT on public.%.%',
            role_name, table_name, column_name;
        END IF;
      END LOOP;
    END LOOP;
  END LOOP;
END;
$verify_client_insert_privileges$;

DO $verify_server_checkout_rpcs$
BEGIN
  IF NOT pg_catalog.has_function_privilege(
    'service_role'::name,
    'public.create_storefront_order(jsonb,jsonb,text,uuid,text,uuid)'::regprocedure,
    'EXECUTE'
  ) OR NOT pg_catalog.has_function_privilege(
    'service_role'::name,
    'public.bind_razorpay_payment_order(uuid,text)'::regprocedure,
    'EXECUTE'
  ) OR NOT pg_catalog.has_function_privilege(
    'service_role'::name,
    'public.bind_online_payment_order(uuid,uuid,text,text)'::regprocedure,
    'EXECUTE'
  ) OR NOT pg_catalog.has_function_privilege(
    'service_role'::name,
    'public.finalize_online_payment(text,text,text,uuid,text,numeric,text)'::regprocedure,
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'Required service-role checkout RPC permissions are missing';
  END IF;
END;
$verify_server_checkout_rpcs$;

COMMIT;
