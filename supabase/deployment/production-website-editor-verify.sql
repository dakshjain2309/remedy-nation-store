DO $post_deployment_assertions$
DECLARE
  expected_cms_tables text[] := ARRAY[
    'cms_pages',
    'cms_page_versions',
    'cms_media',
    'cms_page_version_media',
    'cms_publication_events'
  ];
  missing_tables text[];
  profiles_rls boolean;
BEGIN
  SELECT array_agg(expected.table_name ORDER BY expected.table_name)
  INTO missing_tables
  FROM unnest(expected_cms_tables) AS expected(table_name)
  WHERE to_regclass(format('public.%I', expected.table_name)) IS NULL;

  IF missing_tables IS NOT NULL THEN
    RAISE EXCEPTION 'Post-deployment check failed; CMS tables are missing: %', missing_tables;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM unnest(expected_cms_tables) AS expected(table_name)
    JOIN pg_catalog.pg_class AS relation
      ON relation.oid = to_regclass(format('public.%I', expected.table_name))
    WHERE NOT relation.relrowsecurity
  ) THEN
    RAISE EXCEPTION 'Post-deployment check failed; RLS is not enabled on every CMS table';
  END IF;

  IF has_table_privilege('anon', 'public.cms_pages', 'SELECT')
     OR has_table_privilege('anon', 'public.cms_page_versions', 'SELECT')
     OR has_table_privilege('anon', 'public.cms_media', 'SELECT')
     OR has_table_privilege('anon', 'public.cms_page_version_media', 'SELECT')
     OR has_table_privilege('anon', 'public.cms_publication_events', 'SELECT') THEN
    RAISE EXCEPTION 'Post-deployment check failed; anon has direct CMS table read privileges';
  END IF;

  SELECT relrowsecurity
  INTO profiles_rls
  FROM pg_catalog.pg_class
  WHERE oid = 'public.profiles'::regclass;

  IF profiles_rls IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Post-deployment check failed; profiles RLS is disabled';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_policies AS profile_policy
    WHERE profile_policy.schemaname = 'public'
      AND profile_policy.tablename = 'profiles'
      AND profile_policy.policyname = 'profiles_read'
      AND profile_policy.cmd = 'SELECT'
  ) THEN
    RAISE EXCEPTION 'Post-deployment check failed; the existing profiles_read policy is missing';
  END IF;

  IF to_regprocedure('public.guard_profile_role_assignment()') IS NULL
     OR NOT EXISTS (
       SELECT 1
       FROM pg_catalog.pg_trigger AS trigger
       WHERE trigger.tgrelid = 'public.profiles'::regclass
         AND trigger.tgname = 'guard_profile_role_assignment'
         AND NOT trigger.tgisinternal
         AND trigger.tgenabled IN ('O', 'A')
     ) THEN
    RAISE EXCEPTION 'Post-deployment check failed; profile role guard function or enabled trigger is missing';
  END IF;

  IF NOT has_column_privilege('authenticated', 'public.profiles', 'full_name', 'UPDATE')
     OR NOT has_column_privilege('authenticated', 'public.profiles', 'phone', 'UPDATE')
     OR has_column_privilege('authenticated', 'public.profiles', 'role', 'UPDATE')
     OR has_column_privilege('authenticated', 'public.profiles', 'id', 'UPDATE')
     OR has_column_privilege('authenticated', 'public.profiles', 'email', 'UPDATE')
     OR has_column_privilege('authenticated', 'public.profiles', 'created_at', 'UPDATE')
     OR has_column_privilege('authenticated', 'public.profiles', 'updated_at', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.profiles', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.profiles', 'INSERT')
     OR has_table_privilege('authenticated', 'public.profiles', 'DELETE')
     OR has_table_privilege('anon', 'public.profiles', 'INSERT')
     OR has_table_privilege('anon', 'public.profiles', 'UPDATE')
     OR has_table_privilege('anon', 'public.profiles', 'DELETE')
     OR has_column_privilege('anon', 'public.profiles', 'full_name', 'UPDATE')
     OR has_column_privilege('anon', 'public.profiles', 'phone', 'UPDATE') THEN
    RAISE EXCEPTION 'Post-deployment check failed; profile write privileges are not correctly restricted';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_class AS profile_table
    CROSS JOIN LATERAL pg_catalog.aclexplode(
      coalesce(
        profile_table.relacl,
        pg_catalog.acldefault('r', profile_table.relowner)
      )
    ) AS privilege
    WHERE profile_table.oid = 'public.profiles'::regclass
      AND privilege.grantee = 0
      AND privilege.privilege_type IN ('INSERT', 'UPDATE', 'DELETE')
  ) THEN
    RAISE EXCEPTION 'Post-deployment check failed; PUBLIC retains write privileges on profiles';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_policies AS profile_policy
    WHERE profile_policy.schemaname = 'public'
      AND profile_policy.tablename = 'profiles'
      AND profile_policy.policyname = 'profiles_update_own_contact'
      AND profile_policy.cmd = 'UPDATE'
      AND profile_policy.roles = ARRAY['authenticated']::name[]
  ) OR EXISTS (
    SELECT 1
    FROM pg_catalog.pg_policies AS profile_policy
    WHERE profile_policy.schemaname = 'public'
      AND profile_policy.tablename = 'profiles'
      AND profile_policy.cmd IN ('INSERT', 'UPDATE', 'DELETE', 'ALL')
      AND profile_policy.policyname <> 'profiles_update_own_contact'
  ) THEN
    RAISE EXCEPTION 'Post-deployment check failed; profile write policies are not restricted to the approved customer update policy';
  END IF;

  IF to_regprocedure('public.is_store_admin()') IS NULL
     OR NOT has_function_privilege(
       'authenticated', 'public.is_store_admin()', 'EXECUTE'
     ) THEN
    RAISE EXCEPTION 'Post-deployment check failed; authenticated cannot execute is_store_admin';
  END IF;

  IF to_regprocedure('public.cms_get_published_page(text)') IS NULL
     OR to_regprocedure('public.cms_register_media(text,text,bigint,text)') IS NULL
     OR to_regprocedure('public.cms_mark_media_published(uuid,text)') IS NULL
     OR to_regprocedure('public.cms_list_media_admin()') IS NULL
     OR to_regprocedure('public.cms_save_draft(uuid,jsonb)') IS NULL
     OR to_regprocedure('public.cms_publish_version(uuid,uuid,text)') IS NULL THEN
    RAISE EXCEPTION 'Post-deployment check failed; an expected CMS RPC is missing';
  END IF;

  IF NOT has_function_privilege(
       'anon', 'public.cms_get_published_page(text)', 'EXECUTE'
     )
     OR NOT has_function_privilege(
       'authenticated', 'public.cms_get_published_page(text)', 'EXECUTE'
     )
     OR NOT has_function_privilege(
       'authenticated', 'public.cms_register_media(text,text,bigint,text)', 'EXECUTE'
     )
     OR NOT has_function_privilege(
       'authenticated', 'public.cms_mark_media_published(uuid,text)', 'EXECUTE'
     )
     OR NOT has_function_privilege(
       'authenticated', 'public.cms_list_media_admin()', 'EXECUTE'
     )
     OR NOT has_function_privilege(
       'authenticated', 'public.cms_save_draft(uuid,jsonb)', 'EXECUTE'
     )
     OR NOT has_function_privilege(
       'authenticated', 'public.cms_publish_version(uuid,uuid,text)', 'EXECUTE'
     ) THEN
    RAISE EXCEPTION 'Post-deployment check failed; CMS function execute grants are incomplete';
  END IF;

  IF (
    SELECT count(*)
    FROM pg_catalog.pg_policies AS storage_policy
    WHERE storage_policy.schemaname = 'storage'
      AND storage_policy.tablename = 'objects'
      AND storage_policy.policyname IN (
        'cms_draft_media_admin_all',
        'cms_published_media_admin_select',
        'cms_published_media_admin_insert',
        'cms_published_media_admin_update',
        'cms_published_media_admin_delete',
        'cms_media_anon_write_guard',
        'cms_media_authenticated_guard'
      )
  ) <> 7 THEN
    RAISE EXCEPTION 'Post-deployment check failed; expected CMS Storage policies are missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM storage.buckets
    WHERE id = 'cms-draft-media'
      AND public = false
      AND file_size_limit = 10485760
      AND allowed_mime_types @> ARRAY[
        'image/jpeg', 'image/png', 'image/webp', 'image/avif'
      ]::text[]
      AND cardinality(allowed_mime_types) = 4
  ) OR NOT EXISTS (
    SELECT 1 FROM storage.buckets
    WHERE id = 'cms-published-media'
      AND public = false
      AND file_size_limit = 10485760
      AND allowed_mime_types @> ARRAY[
        'image/jpeg', 'image/png', 'image/webp', 'image/avif'
      ]::text[]
      AND cardinality(allowed_mime_types) = 4
  ) THEN
    RAISE EXCEPTION 'Post-deployment check failed; CMS Storage buckets are missing or unsafe';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.cms_pages WHERE slug = 'homepage'
  ) THEN
    RAISE EXCEPTION 'Post-deployment check failed; homepage CMS page row is missing';
  END IF;

  IF to_regclass('supabase_migrations.schema_migrations') IS NOT NULL THEN
    RAISE NOTICE 'A migration history table exists. This deployment script does not modify it; verify its entries independently.';
  ELSE
    RAISE NOTICE 'No application migration history table exists; no history records were created.';
  END IF;

  RAISE NOTICE 'Post-deployment assertions passed.';
END;
$post_deployment_assertions$;

SELECT
  n.nspname AS schema_name,
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS force_rls
FROM pg_catalog.pg_class AS c
JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN (
    'profiles', 'payments', 'payment_webhook_events',
    'cms_pages', 'cms_page_versions', 'cms_media',
    'cms_page_version_media', 'cms_publication_events'
  )
ORDER BY c.relname;

SELECT
  policy.schemaname,
  policy.tablename,
  policy.policyname,
  policy.permissive,
  policy.roles,
  policy.cmd,
  policy.qual,
  policy.with_check
FROM pg_catalog.pg_policies AS policy
WHERE (policy.schemaname = 'public' AND policy.tablename LIKE 'cms\_%' ESCAPE '\')
   OR (policy.schemaname = 'storage' AND policy.tablename = 'objects')
ORDER BY policy.schemaname, policy.tablename, policy.policyname;

SELECT
  bucket.id,
  bucket.name,
  bucket.public,
  bucket.file_size_limit,
  bucket.allowed_mime_types
FROM storage.buckets AS bucket
WHERE bucket.id IN ('product-images', 'cms-draft-media', 'cms-published-media')
ORDER BY bucket.id;
