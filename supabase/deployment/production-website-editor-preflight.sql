DO $read_only_preflight$
DECLARE
  missing_tables text[];
  tables_without_rls text[];
  missing_columns text[];
BEGIN
  SELECT array_agg(expected.table_name ORDER BY expected.table_name)
  INTO missing_tables
  FROM unnest(ARRAY[
    'profiles', 'categories', 'products', 'product_images',
    'product_variants', 'addresses', 'shipping_methods', 'orders',
    'order_items', 'digital_downloads', 'store_settings',
    'payments', 'payment_webhook_events'
  ]) AS expected(table_name)
  WHERE to_regclass(format('public.%I', expected.table_name)) IS NULL;

  IF missing_tables IS NOT NULL THEN
    RAISE EXCEPTION 'Preflight mismatch; expected existing tables are missing: %', missing_tables;
  END IF;

  SELECT array_agg(relation.relname ORDER BY relation.relname)
  INTO tables_without_rls
  FROM pg_catalog.pg_class AS relation
  WHERE relation.oid = ANY (ARRAY[
    'public.profiles'::regclass,
    'public.categories'::regclass,
    'public.products'::regclass,
    'public.product_images'::regclass,
    'public.product_variants'::regclass,
    'public.addresses'::regclass,
    'public.shipping_methods'::regclass,
    'public.orders'::regclass,
    'public.order_items'::regclass,
    'public.digital_downloads'::regclass,
    'public.store_settings'::regclass,
    'public.payments'::regclass,
    'public.payment_webhook_events'::regclass
  ])
    AND NOT relation.relrowsecurity;

  IF tables_without_rls IS NOT NULL THEN
    RAISE EXCEPTION 'Preflight mismatch; RLS is disabled on: %', tables_without_rls;
  END IF;

  SELECT array_agg(expected.table_name || '.' || expected.column_name ORDER BY expected.table_name, expected.column_name)
  INTO missing_columns
  FROM (
    VALUES
      ('profiles', 'id'),
      ('profiles', 'email'),
      ('profiles', 'full_name'),
      ('profiles', 'phone'),
      ('profiles', 'role'),
      ('profiles', 'created_at'),
      ('profiles', 'updated_at'),
      ('products', 'id'),
      ('products', 'is_active'),
      ('product_images', 'product_id'),
      ('orders', 'id'),
      ('order_items', 'order_id')
  ) AS expected(table_name, column_name)
  WHERE NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_attribute AS attribute
    WHERE attribute.attrelid = to_regclass(format('public.%I', expected.table_name))
      AND attribute.attname = expected.column_name
      AND attribute.attnum > 0
      AND NOT attribute.attisdropped
  );

  IF missing_columns IS NOT NULL THEN
    RAISE EXCEPTION 'Preflight mismatch; expected columns are missing: %', missing_columns;
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_policy
    WHERE polrelid = 'public.profiles'::regclass
      AND polcmd IN ('a', 'w', 'd', '*')
  ) THEN
    RAISE EXCEPTION 'Preflight mismatch; profile write policies exist and require manual reconciliation';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'profiles'
      AND policyname = 'profiles_read'
      AND cmd = 'SELECT'
  ) THEN
    RAISE EXCEPTION 'Preflight mismatch; expected profiles_read policy is missing';
  END IF;

  IF to_regprocedure('public.handle_new_user()') IS NULL
     OR NOT EXISTS (
       SELECT 1 FROM pg_catalog.pg_trigger
       WHERE tgrelid = 'auth.users'::regclass
         AND tgname = 'on_auth_user_created'
         AND NOT tgisinternal
         AND tgenabled IN ('O', 'A')
     ) THEN
    RAISE EXCEPTION 'Preflight mismatch; the existing enabled signup trigger is missing';
  END IF;

  IF to_regprocedure('public.is_store_admin()') IS NULL
     OR NOT has_function_privilege('authenticated', 'public.is_store_admin()', 'EXECUTE') THEN
    RAISE EXCEPTION 'Preflight mismatch; the existing admin authorization function or grant is missing';
  END IF;

  IF to_regprocedure('public.guard_profile_role_assignment()') IS NOT NULL
     OR EXISTS (
       SELECT 1 FROM pg_catalog.pg_trigger
       WHERE tgrelid = 'public.profiles'::regclass
         AND tgname = 'guard_profile_role_assignment'
         AND NOT tgisinternal
     ) THEN
    RAISE EXCEPTION 'Preflight mismatch; role guard is already partly or fully installed; reconcile manually';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM unnest(ARRAY[
      'cms_pages', 'cms_page_versions', 'cms_media',
      'cms_page_version_media', 'cms_publication_events'
    ]) AS expected(table_name)
    WHERE to_regclass(format('public.%I', expected.table_name)) IS NOT NULL
  ) OR EXISTS (
    SELECT 1
    FROM pg_catalog.pg_proc AS procedure
    JOIN pg_catalog.pg_namespace AS namespace
      ON namespace.oid = procedure.pronamespace
    WHERE namespace.nspname = 'public'
      AND procedure.proname LIKE 'cms\_%' ESCAPE '\'
  ) THEN
    RAISE EXCEPTION 'Preflight mismatch; CMS objects already exist and must be reconciled manually';
  END IF;

  IF EXISTS (
    SELECT 1 FROM storage.buckets
    WHERE id IN ('cms-draft-media', 'cms-published-media')
  ) THEN
    RAISE EXCEPTION 'Preflight mismatch; a CMS bucket already exists and must be reconciled manually';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM storage.buckets WHERE id = 'product-images'
  ) THEN
    RAISE EXCEPTION 'Preflight mismatch; the existing product-images bucket is missing';
  END IF;

  RAISE NOTICE 'Read-only preflight assertions passed; no schema or data was modified.';
END;
$read_only_preflight$;

SELECT
  namespace.nspname AS schema_name,
  relation.relname AS table_name,
  relation.relrowsecurity AS rls_enabled,
  relation.relforcerowsecurity AS force_rls
FROM pg_catalog.pg_class AS relation
JOIN pg_catalog.pg_namespace AS namespace ON namespace.oid = relation.relnamespace
WHERE namespace.nspname = 'public'
  AND relation.relkind IN ('r', 'p')
  AND relation.relname IN (
    'profiles', 'categories', 'products', 'product_images',
    'product_variants', 'addresses', 'shipping_methods', 'orders',
    'order_items', 'digital_downloads', 'store_settings',
    'payments', 'payment_webhook_events'
  )
ORDER BY relation.relname;

SELECT
  table_name,
  column_name,
  data_type,
  is_nullable,
  column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN (
    'profiles', 'categories', 'products', 'product_images',
    'product_variants', 'addresses', 'shipping_methods', 'orders',
    'order_items', 'digital_downloads', 'store_settings',
    'payments', 'payment_webhook_events'
  )
ORDER BY table_name, ordinal_position;

SELECT
  namespace.nspname AS schema_name,
  relation.relname AS table_name,
  constraint_row.conname AS constraint_name,
  constraint_row.contype AS constraint_type,
  pg_catalog.pg_get_constraintdef(constraint_row.oid) AS definition
FROM pg_catalog.pg_constraint AS constraint_row
JOIN pg_catalog.pg_class AS relation ON relation.oid = constraint_row.conrelid
JOIN pg_catalog.pg_namespace AS namespace ON namespace.oid = relation.relnamespace
WHERE namespace.nspname = 'public'
  AND relation.relname IN (
    'profiles', 'categories', 'products', 'product_images',
    'product_variants', 'addresses', 'shipping_methods', 'orders',
    'order_items', 'digital_downloads', 'store_settings',
    'payments', 'payment_webhook_events'
  )
ORDER BY relation.relname, constraint_row.conname;

SELECT
  schemaname,
  tablename,
  indexname,
  indexdef
FROM pg_catalog.pg_indexes
WHERE schemaname = 'public'
  AND tablename IN (
    'profiles', 'categories', 'products', 'product_images',
    'product_variants', 'addresses', 'shipping_methods', 'orders',
    'order_items', 'digital_downloads', 'store_settings',
    'payments', 'payment_webhook_events'
  )
ORDER BY tablename, indexname;

SELECT
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
FROM pg_catalog.pg_policies
WHERE (schemaname = 'public' AND tablename IN (
    'profiles', 'categories', 'products', 'product_images',
    'product_variants', 'addresses', 'shipping_methods', 'orders',
    'order_items', 'digital_downloads', 'store_settings',
    'payments', 'payment_webhook_events'
  ))
   OR (schemaname = 'storage' AND tablename = 'objects')
ORDER BY schemaname, tablename, policyname;

SELECT
  table_schema,
  table_name,
  grantee,
  privilege_type
FROM information_schema.table_privileges
WHERE table_schema = 'public'
  AND table_name IN (
    'profiles', 'categories', 'products', 'product_images',
    'product_variants', 'addresses', 'shipping_methods', 'orders',
    'order_items', 'digital_downloads', 'store_settings',
    'payments', 'payment_webhook_events'
  )
ORDER BY table_name, grantee, privilege_type;

SELECT
  table_schema,
  table_name,
  column_name,
  grantee,
  privilege_type
FROM information_schema.column_privileges
WHERE table_schema = 'public'
  AND table_name IN (
    'profiles', 'categories', 'products', 'product_images',
    'product_variants', 'addresses', 'shipping_methods', 'orders',
    'order_items', 'digital_downloads', 'store_settings',
    'payments', 'payment_webhook_events'
  )
ORDER BY table_name, column_name, grantee, privilege_type;

SELECT
  namespace.nspname AS schema_name,
  procedure.proname AS function_name,
  pg_catalog.pg_get_function_identity_arguments(procedure.oid) AS arguments,
  pg_catalog.pg_get_function_result(procedure.oid) AS result_type,
  procedure.prosecdef AS security_definer,
  owner.rolname AS owner,
  procedure.proconfig AS settings,
  procedure.proacl AS privileges
FROM pg_catalog.pg_proc AS procedure
JOIN pg_catalog.pg_namespace AS namespace ON namespace.oid = procedure.pronamespace
JOIN pg_catalog.pg_roles AS owner ON owner.oid = procedure.proowner
WHERE namespace.nspname = 'public'
  AND procedure.proname IN (
    'handle_new_user', 'is_store_admin',
    'guard_profile_role_assignment'
  )
ORDER BY procedure.proname;

SELECT
  namespace.nspname AS schema_name,
  relation.relname AS table_name,
  trigger.tgname AS trigger_name,
  trigger.tgenabled AS enabled,
  pg_catalog.pg_get_triggerdef(trigger.oid) AS definition
FROM pg_catalog.pg_trigger AS trigger
JOIN pg_catalog.pg_class AS relation ON relation.oid = trigger.tgrelid
JOIN pg_catalog.pg_namespace AS namespace ON namespace.oid = relation.relnamespace
WHERE NOT trigger.tgisinternal
  AND (
    (namespace.nspname = 'public' AND relation.relname = 'profiles')
    OR (namespace.nspname = 'auth' AND relation.relname = 'users')
  )
ORDER BY namespace.nspname, relation.relname, trigger.tgname;

SELECT
  bucket.id,
  bucket.name,
  bucket.public,
  bucket.file_size_limit,
  bucket.allowed_mime_types
FROM storage.buckets AS bucket
WHERE bucket.id IN ('product-images', 'cms-draft-media', 'cms-published-media')
ORDER BY bucket.id;

SELECT
  to_regclass('supabase_migrations.schema_migrations') AS migration_history_table;
