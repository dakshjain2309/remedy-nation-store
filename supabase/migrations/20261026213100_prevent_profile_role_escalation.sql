CREATE OR REPLACE FUNCTION public.guard_profile_role_assignment()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, auth
AS $function$
DECLARE
  jwt_role text := auth.role();
  is_trusted_context boolean;
BEGIN
  is_trusted_context :=
    jwt_role = 'service_role'
    OR (
      current_user IN ('postgres', 'supabase_admin')
      AND (jwt_role IS NULL OR jwt_role IN ('postgres', 'supabase_admin'))
    );

  IF TG_OP = 'INSERT' THEN
    IF NEW.role IS DISTINCT FROM 'customer' AND NOT is_trusted_context THEN
      RAISE EXCEPTION 'Only trusted server or database administrator contexts may assign profile roles'
        USING ERRCODE = '42501';
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.role IS DISTINCT FROM OLD.role AND NOT is_trusted_context THEN
      RAISE EXCEPTION 'Only trusted server or database administrator contexts may assign profile roles'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS guard_profile_role_assignment ON public.profiles;
CREATE TRIGGER guard_profile_role_assignment
AFTER INSERT OR UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.guard_profile_role_assignment();
