BEGIN;

DO $is_store_admin_preflight$
DECLARE
  matching_function_count integer;
  function_oid oid;
  function_owner name;
  function_is_security_definer boolean;
  function_return_type oid;
  function_kind "char";
  function_language name;
  function_volatility "char";
  function_source text;
  function_config text[];
  function_search_path text;
  canonical_function_source constant text :=
    'SELECT EXISTS ( SELECT 1 FROM public.profiles WHERE id = (SELECT auth.uid()) AND role = ''admin'' );';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'postgres') THEN
    RAISE EXCEPTION 'Required postgres function owner role was not found';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'anon')
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'authenticated')
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'service_role') THEN
    RAISE EXCEPTION 'Expected Supabase application roles were not found';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_namespace AS namespace
    CROSS JOIN LATERAL pg_catalog.aclexplode(
      coalesce(
        namespace.nspacl,
        pg_catalog.acldefault('n', namespace.nspowner)
      )
    ) AS privilege
    WHERE namespace.nspname IN ('public', 'pg_catalog')
      AND privilege.grantee = 0
      AND privilege.privilege_type = 'CREATE'
  ) OR EXISTS (
    SELECT 1
    FROM pg_catalog.pg_roles AS application_role
    WHERE application_role.rolname IN ('anon', 'authenticated', 'service_role')
      AND (
        has_schema_privilege(application_role.rolname, 'public', 'CREATE')
        OR has_schema_privilege(application_role.rolname, 'pg_catalog', 'CREATE')
      )
  ) THEN
    RAISE EXCEPTION
      'An untrusted role can CREATE in public or pg_catalog, which is used by the approved function search_path';
  END IF;

  SELECT count(*)
  INTO matching_function_count
  FROM pg_catalog.pg_proc AS p
  JOIN pg_catalog.pg_namespace AS namespace
    ON namespace.oid = p.pronamespace
  WHERE namespace.nspname = 'public'
    AND p.proname = 'is_store_admin';

  IF matching_function_count > 1 THEN
    RAISE EXCEPTION
      'Multiple public.is_store_admin overloads exist; review them before applying this migration';
  END IF;

  IF matching_function_count = 0 THEN
    EXECUTE $create_function$
      CREATE FUNCTION public.is_store_admin()
      RETURNS boolean
      LANGUAGE sql
      STABLE
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
        SELECT EXISTS (
          SELECT 1
          FROM public.profiles
          WHERE id = (SELECT auth.uid())
            AND role = 'admin'
        );
      $function$
    $create_function$;

    ALTER FUNCTION public.is_store_admin() OWNER TO postgres;
    REVOKE ALL ON FUNCTION public.is_store_admin() FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.is_store_admin() TO authenticated;
  ELSE
    SELECT
      p.oid,
      owner_role.rolname,
      p.prosecdef,
      p.prorettype,
      p.prokind,
      lang.lanname,
      p.provolatile,
      p.prosrc,
      p.proconfig
    INTO
      function_oid,
      function_owner,
      function_is_security_definer,
      function_return_type,
      function_kind,
      function_language,
      function_volatility,
      function_source,
      function_config
    FROM pg_catalog.pg_proc AS p
    JOIN pg_catalog.pg_namespace AS namespace
      ON namespace.oid = p.pronamespace
    JOIN pg_catalog.pg_roles AS owner_role
      ON owner_role.oid = p.proowner
    JOIN pg_catalog.pg_language AS lang
      ON lang.oid = p.prolang
    WHERE namespace.nspname = 'public'
      AND p.proname = 'is_store_admin';

    IF pg_catalog.pg_get_function_identity_arguments(function_oid) <> ''
       OR function_return_type <> 'boolean'::regtype
       OR function_kind <> 'f'
       OR function_language <> 'sql'
       OR function_volatility <> 's' THEN
      RAISE EXCEPTION
        'Existing public.is_store_admin has an incompatible signature, return type, language, or volatility';
    END IF;

    IF NOT function_is_security_definer OR function_owner <> 'postgres' THEN
      RAISE EXCEPTION
        'Existing public.is_store_admin must be SECURITY DEFINER and owned by postgres';
    END IF;

    IF NOT has_function_privilege(
      'authenticated', function_oid, 'EXECUTE'
    ) THEN
      RAISE EXCEPTION
        'authenticated must retain EXECUTE on existing public.is_store_admin()';
    END IF;

    SELECT regexp_replace(
      lower(regexp_replace(split_part(setting, '=', 2), '[''"]', '', 'g')),
      '[[:space:]]+',
      '',
      'g'
    )
    INTO function_search_path
    FROM unnest(coalesce(function_config, ARRAY[]::text[])) AS setting
    WHERE setting LIKE 'search_path=%';

    IF function_search_path IS NULL
       OR function_search_path NOT IN ('public,pg_temp', 'pg_catalog,pg_temp') THEN
      RAISE EXCEPTION
        'Existing public.is_store_admin has an unapproved search_path';
    END IF;

    IF function_search_path = 'public,pg_temp'
       AND (
         EXISTS (
           SELECT 1
           FROM pg_catalog.pg_namespace AS namespace
           CROSS JOIN LATERAL pg_catalog.aclexplode(
             coalesce(
               namespace.nspacl,
               pg_catalog.acldefault('n', namespace.nspowner)
             )
           ) AS privilege
           WHERE namespace.nspname = 'public'
             AND privilege.grantee = 0
             AND privilege.privilege_type = 'CREATE'
         )
         OR has_schema_privilege('anon', 'public', 'CREATE')
         OR has_schema_privilege('authenticated', 'public', 'CREATE')
         OR has_schema_privilege('service_role', 'public', 'CREATE')
       ) THEN
      RAISE EXCEPTION
        'Existing public.is_store_admin uses public, pg_temp while an untrusted role can CREATE in public';
    END IF;

    IF regexp_replace(
        btrim(function_source),
        '[[:space:]]+',
        '',
        'g'
      ) <> regexp_replace(
        canonical_function_source,
        '[[:space:]]+',
        '',
        'g'
      ) THEN
      RAISE EXCEPTION
        'Existing public.is_store_admin definition is not the approved known implementation; manual review is required';
    END IF;
  END IF;
END;
$is_store_admin_preflight$;

COMMIT;
