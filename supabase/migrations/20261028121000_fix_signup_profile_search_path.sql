BEGIN;

DO $signup_function_preflight$
DECLARE
  function_oid oid;
  function_owner name;
  function_returns_trigger boolean;
  function_security_definer boolean;
  function_language name;
  function_source text;
  function_config text[];
  normalized_source text;
  legacy_source constant text :=
    'begininsertintoprofiles(id,email,full_name)values(new.id,new.email,new.raw_user_meta_data->>''full_name'');returnnew;end;';
  coalesced_legacy_source constant text :=
    'begininsertintoprofiles(id,email,full_name)values(new.id,coalesce(new.email,''''),new.raw_user_meta_data->>''full_name'');returnnew;end;';
  safe_source constant text :=
    'begininsertintopublic.profiles(id,email,full_name)values(new.id,new.email,new.raw_user_meta_data->>''full_name'');returnnew;end;';
  coalesced_safe_source constant text :=
    'begininsertintopublic.profiles(id,email,full_name)values(new.id,coalesce(new.email,''''),new.raw_user_meta_data->>''full_name'');returnnew;end;';
BEGIN
  SELECT
    procedure.oid,
    owner.rolname,
    procedure.prorettype = 'trigger'::regtype,
    procedure.prosecdef,
    language.lanname,
    procedure.prosrc,
    procedure.proconfig
  INTO
    function_oid,
    function_owner,
    function_returns_trigger,
    function_security_definer,
    function_language,
    function_source,
    function_config
  FROM pg_catalog.pg_proc AS procedure
  JOIN pg_catalog.pg_namespace AS namespace
    ON namespace.oid = procedure.pronamespace
  JOIN pg_catalog.pg_roles AS owner
    ON owner.oid = procedure.proowner
  JOIN pg_catalog.pg_language AS language
    ON language.oid = procedure.prolang
  WHERE namespace.nspname = 'public'
    AND procedure.proname = 'handle_new_user'
    AND procedure.pronargs = 0;

  IF function_oid IS NULL
     OR function_owner <> 'postgres'
     OR NOT function_returns_trigger
     OR NOT function_security_definer
     OR function_language <> 'plpgsql' THEN
    RAISE EXCEPTION
      'Expected postgres-owned SECURITY DEFINER public.handle_new_user() trigger function is missing or incompatible';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_trigger AS trigger
    WHERE trigger.tgrelid = 'auth.users'::regclass
      AND trigger.tgname = 'on_auth_user_created'
      AND trigger.tgfoid = function_oid
      AND NOT trigger.tgisinternal
      AND trigger.tgenabled IN ('O', 'A')
  ) THEN
    RAISE EXCEPTION
      'Expected enabled auth.users on_auth_user_created trigger is missing or points to a different function';
  END IF;

  normalized_source := regexp_replace(
    lower(function_source),
    '[[:space:]]+',
    '',
    'g'
  );

  IF (normalized_source = safe_source
      OR normalized_source = coalesced_safe_source)
     AND function_config @> ARRAY['search_path=pg_catalog, pg_temp']::text[] THEN
    RETURN;
  END IF;

  IF normalized_source = coalesced_legacy_source THEN
    EXECUTE $create_function$
      CREATE OR REPLACE FUNCTION public.handle_new_user()
      RETURNS trigger
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      BEGIN
        INSERT INTO public.profiles (id, email, full_name)
        VALUES (NEW.id, COALESCE(NEW.email, ''), NEW.raw_user_meta_data->>'full_name');
        RETURN NEW;
      END;
      $function$
    $create_function$;
    RETURN;
  END IF;

  IF normalized_source IS DISTINCT FROM legacy_source THEN
    RAISE EXCEPTION
      'public.handle_new_user() has an unknown definition; manual review is required before changing signup behavior';
  END IF;

  EXECUTE $create_function$
    CREATE OR REPLACE FUNCTION public.handle_new_user()
    RETURNS trigger
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = pg_catalog, pg_temp
    AS $function$
    BEGIN
      INSERT INTO public.profiles (id, email, full_name)
      VALUES (NEW.id, NEW.email, NEW.raw_user_meta_data->>'full_name');
      RETURN NEW;
    END;
    $function$
  $create_function$;
END;
$signup_function_preflight$;

COMMIT;
