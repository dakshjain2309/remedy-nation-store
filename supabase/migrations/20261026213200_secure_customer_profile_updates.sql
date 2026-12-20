BEGIN;

DO $preflight$
DECLARE
  unexpected_policies text;
  owned_policy pg_policy%ROWTYPE;
  legacy_policy pg_policy%ROWTYPE;
  legacy_using_expression text;
  legacy_check_expression text;
  authenticated_oid oid;
  public_schema_oid oid;
  signup_function_owner oid;
  signup_function_is_security_definer boolean;
  signup_function_definition text;
  signup_trigger_enabled "char";
  profiles_owner oid;
  profiles_rls_enabled boolean;
  profiles_force_rls boolean;
  owner_can_bypass_rls boolean;
BEGIN
  SELECT oid INTO authenticated_oid
  FROM pg_roles
  WHERE rolname = 'authenticated';

  SELECT oid INTO public_schema_oid
  FROM pg_namespace
  WHERE nspname = 'public';

  IF authenticated_oid IS NULL OR public_schema_oid IS NULL THEN
    RAISE EXCEPTION
      'Expected Supabase authenticated role and public schema were not found';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    RAISE EXCEPTION
      'Expected Supabase anon role was not found';
  END IF;

  SELECT c.relrowsecurity, c.relowner, c.relforcerowsecurity
  INTO profiles_rls_enabled, profiles_owner, profiles_force_rls
  FROM pg_class AS c
  WHERE c.oid = 'public.profiles'::regclass;

  IF NOT profiles_rls_enabled THEN
    RAISE EXCEPTION
      'Row Level Security is not enabled on public.profiles';
  END IF;

  SELECT *
  INTO legacy_policy
  FROM pg_policy
  WHERE polrelid = 'public.profiles'::regclass
    AND polname = 'Users can update their own profile';

  IF FOUND THEN
    IF legacy_policy.polcmd <> 'w'
       OR NOT legacy_policy.polpermissive
       OR legacy_policy.polroles <> ARRAY[0]::oid[] THEN
      RAISE EXCEPTION
        'Legacy policy "Users can update their own profile" has unexpected command, mode, or roles; review manually before applying this migration';
    END IF;

    legacy_using_expression := regexp_replace(
      regexp_replace(
        lower(pg_get_expr(legacy_policy.polqual, legacy_policy.polrelid)),
        'auth[.]uid[[:space:]]*[(][[:space:]]*[)]',
        'auth.uid',
        'g'
      ),
      '[[:space:]()]',
      '',
      'g'
    );

    IF legacy_using_expression IS DISTINCT FROM 'auth.uid=id' THEN
      RAISE EXCEPTION
        'Legacy policy "Users can update their own profile" has an unexpected USING expression; review manually before applying this migration';
    END IF;

    IF legacy_policy.polwithcheck IS NOT NULL THEN
      legacy_check_expression := regexp_replace(
        regexp_replace(
          lower(pg_get_expr(legacy_policy.polwithcheck, legacy_policy.polrelid)),
          'auth[.]uid[[:space:]]*[(][[:space:]]*[)]',
          'auth.uid',
          'g'
        ),
        '[[:space:]()]',
        '',
        'g'
      );

      IF legacy_check_expression IS DISTINCT FROM 'auth.uid=id' THEN
        RAISE EXCEPTION
          'Legacy policy "Users can update their own profile" has an unexpected WITH CHECK expression; review manually before applying this migration';
      END IF;
    END IF;
  END IF;

  SELECT string_agg(
    format(
      '%I (%s policy)',
      polname,
      CASE polcmd
        WHEN 'a' THEN 'INSERT'
        WHEN 'w' THEN 'UPDATE'
        WHEN 'd' THEN 'DELETE'
        ELSE 'ALL'
      END
    ),
    ', '
  )
  INTO unexpected_policies
  FROM pg_policy
  WHERE polrelid = 'public.profiles'::regclass
    AND polcmd IN ('a', 'w', 'd', '*')
    AND polname NOT IN (
      'profiles_update_own_contact',
      'Users can update their own profile'
    );

  IF unexpected_policies IS NOT NULL THEN
    RAISE EXCEPTION
      'Unexpected public.profiles write policy(s): %. Review manually before applying this migration.',
      unexpected_policies;
  END IF;

  SELECT *
  INTO owned_policy
  FROM pg_policy
  WHERE polrelid = 'public.profiles'::regclass
    AND polname = 'profiles_update_own_contact';

  IF FOUND AND (
    owned_policy.polcmd <> 'w'
    OR NOT owned_policy.polpermissive
    OR owned_policy.polroles <> ARRAY[authenticated_oid]::oid[]
  ) THEN
    RAISE EXCEPTION
      'Policy profiles_update_own_contact exists with unexpected type, mode, or roles; review manually before replacing it';
  END IF;

  SELECT
    p.proowner,
    p.prosecdef,
    pg_get_functiondef(p.oid),
    t.tgenabled
  INTO
    signup_function_owner,
    signup_function_is_security_definer,
    signup_function_definition,
    signup_trigger_enabled
  FROM pg_trigger AS t
  JOIN pg_class AS auth_users ON auth_users.oid = t.tgrelid
  JOIN pg_namespace AS auth_schema ON auth_schema.oid = auth_users.relnamespace
  JOIN pg_proc AS p ON p.oid = t.tgfoid
  WHERE auth_schema.nspname = 'auth'
    AND auth_users.relname = 'users'
    AND t.tgname = 'on_auth_user_created'
    AND p.pronamespace = public_schema_oid
    AND p.proname = 'handle_new_user'
    AND NOT t.tgisinternal;

  IF NOT FOUND THEN
    RAISE EXCEPTION
      'Expected auth.users trigger on_auth_user_created using handle_new_user was not found';
  END IF;

  IF NOT signup_function_is_security_definer
     OR signup_trigger_enabled NOT IN ('O', 'A') THEN
    RAISE EXCEPTION
      'The existing profile signup trigger must be enabled and use SECURITY DEFINER';
  END IF;

  IF signup_function_definition !~* 'INSERT[[:space:]]+INTO[[:space:]]+(public[.])?profiles([[:space:]]|[(])' THEN
    RAISE EXCEPTION
      'handle_new_user no longer matches the expected profile INSERT flow; review its dependencies before applying this migration';
  END IF;

  SELECT r.rolsuper OR r.rolbypassrls
  INTO owner_can_bypass_rls
  FROM pg_roles AS r
  WHERE r.oid = signup_function_owner;

  IF signup_function_owner IN (
    SELECT oid FROM pg_roles WHERE rolname IN ('anon', 'authenticated')
  ) THEN
    RAISE EXCEPTION
      'handle_new_user is owned by an application role; review its SECURITY DEFINER execution context';
  END IF;

  IF (profiles_force_rls AND NOT owner_can_bypass_rls)
     OR (signup_function_owner <> profiles_owner AND NOT owner_can_bypass_rls) THEN
    RAISE EXCEPTION
      'handle_new_user owner cannot bypass public.profiles RLS under the current configuration';
  END IF;

  IF NOT has_schema_privilege(signup_function_owner, 'public', 'USAGE') THEN
    RAISE EXCEPTION
      'handle_new_user owner lacks USAGE on schema public';
  END IF;

END;
$preflight$;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON TABLE public.profiles
  FROM PUBLIC, anon, authenticated;

REVOKE INSERT (id, email, full_name, phone, role, created_at, updated_at),
       UPDATE (id, email, full_name, phone, role, created_at, updated_at)
  ON TABLE public.profiles
  FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS "Users can update their own profile"
  ON public.profiles;

DROP POLICY IF EXISTS profiles_update_own_contact
  ON public.profiles;

CREATE POLICY profiles_update_own_contact
  ON public.profiles
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = id)
  WITH CHECK ((SELECT auth.uid()) = id);

GRANT UPDATE (full_name, phone)
  ON TABLE public.profiles
  TO authenticated;

DO $signup_verify$
DECLARE
  signup_function_owner oid;
  profiles_owner oid;
  profiles_force_rls boolean;
  owner_can_bypass_rls boolean;
BEGIN
  SELECT p.proowner
  INTO signup_function_owner
  FROM pg_trigger AS t
  JOIN pg_class AS auth_users ON auth_users.oid = t.tgrelid
  JOIN pg_namespace AS auth_schema ON auth_schema.oid = auth_users.relnamespace
  JOIN pg_proc AS p ON p.oid = t.tgfoid
  WHERE auth_schema.nspname = 'auth'
    AND auth_users.relname = 'users'
    AND t.tgname = 'on_auth_user_created'
    AND p.pronamespace = 'public'::regnamespace
    AND p.proname = 'handle_new_user'
    AND NOT t.tgisinternal;

  IF NOT FOUND OR NOT has_table_privilege(
    signup_function_owner,
    'public.profiles',
    'INSERT'
  ) THEN
    RAISE EXCEPTION
      'The handle_new_user SECURITY DEFINER owner must retain INSERT on public.profiles after application-role grants are revoked';
  END IF;

  SELECT c.relowner, c.relforcerowsecurity
  INTO profiles_owner, profiles_force_rls
  FROM pg_class AS c
  WHERE c.oid = 'public.profiles'::regclass;

  SELECT r.rolsuper OR r.rolbypassrls
  INTO owner_can_bypass_rls
  FROM pg_roles AS r
  WHERE r.oid = signup_function_owner;

  IF (profiles_force_rls AND NOT owner_can_bypass_rls)
     OR (signup_function_owner <> profiles_owner AND NOT owner_can_bypass_rls) THEN
    RAISE EXCEPTION
      'The handle_new_user SECURITY DEFINER owner cannot insert through the current profiles RLS configuration';
  END IF;
END;
$signup_verify$;

DO $verify$
DECLARE
  role_name text;
  column_name text;
  table_privilege text;
  expected_update boolean;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated']
  LOOP
    FOREACH table_privilege IN ARRAY
      ARRAY['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']
    LOOP
      IF has_table_privilege(role_name, 'public.profiles', table_privilege) THEN
        RAISE EXCEPTION
          'Effective table-level % privilege remains for % on public.profiles',
          table_privilege, role_name;
      END IF;
    END LOOP;

    FOREACH column_name IN ARRAY
      ARRAY['id', 'email', 'full_name', 'phone', 'role', 'created_at', 'updated_at']
    LOOP
      expected_update :=
        role_name = 'authenticated'
        AND column_name IN ('full_name', 'phone');

      IF has_column_privilege(
        role_name, 'public.profiles', column_name, 'UPDATE'
      ) IS DISTINCT FROM expected_update THEN
        RAISE EXCEPTION
          'Unexpected effective UPDATE privilege for % on public.profiles.% ',
          role_name, column_name;
      END IF;

      IF has_column_privilege(
        role_name, 'public.profiles', column_name, 'INSERT'
      ) THEN
        RAISE EXCEPTION
          'Effective INSERT privilege remains for % on public.profiles.% ',
          role_name, column_name;
      END IF;
    END LOOP;
  END LOOP;
END;
$verify$;

COMMIT;
