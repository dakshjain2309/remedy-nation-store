BEGIN;

DO $profile_admin_policy$
DECLARE
  admin_policy pg_catalog.pg_policy%ROWTYPE;
  normalized_expression text;
  legacy_expression constant text :=
    'existsselect1fromprofilesprofiles_1whereprofiles_1.id=auth.uidandprofiles_1.role=''admin''::text';
BEGIN
  SELECT *
  INTO admin_policy
  FROM pg_catalog.pg_policy
  WHERE polrelid = 'public.profiles'::regclass
    AND polname = 'Admins can view all profiles';

  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF admin_policy.polcmd <> 'r'
     OR NOT admin_policy.polpermissive
     OR admin_policy.polroles <> ARRAY[0]::oid[]
     OR admin_policy.polwithcheck IS NOT NULL THEN
    RAISE EXCEPTION
      'The legacy profile admin SELECT policy has unexpected metadata; review it manually';
  END IF;

  normalized_expression := regexp_replace(
    regexp_replace(
      lower(pg_catalog.pg_get_expr(admin_policy.polqual, admin_policy.polrelid)),
      'auth[.]uid[[:space:]]*[(][[:space:]]*[)]',
      'auth.uid',
      'g'
    ),
    '[[:space:]()]',
    '',
    'g'
  );

  IF normalized_expression IN ('is_store_admin', 'public.is_store_admin') THEN
    RETURN;
  END IF;

  IF normalized_expression IS DISTINCT FROM legacy_expression THEN
    RAISE EXCEPTION
      'The legacy profile admin SELECT policy has an unknown expression; manual review is required';
  END IF;

  IF to_regprocedure('public.is_store_admin()') IS NULL THEN
    RAISE EXCEPTION
      'public.is_store_admin() must exist before repairing the legacy profile policy';
  END IF;

  ALTER POLICY "Admins can view all profiles"
    ON public.profiles
    USING (public.is_store_admin());
END;
$profile_admin_policy$;

COMMIT;
