ALTER TABLE public.orders
  ADD COLUMN archived_at TIMESTAMPTZ,
  ADD COLUMN archived_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE INDEX idx_orders_archived_at ON public.orders(archived_at);

CREATE TABLE public.order_admin_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  event_type TEXT NOT NULL CHECK (
    event_type IN ('created', 'status_changed', 'payment_status_changed', 'archived')
  ),
  previous_value TEXT,
  new_value TEXT,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_order_admin_events_order_created
  ON public.order_admin_events(order_id, created_at);

ALTER TABLE public.order_admin_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.order_admin_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.order_admin_events TO authenticated;

CREATE POLICY "Store admins can view order audit events"
  ON public.order_admin_events
  FOR SELECT
  TO authenticated
  USING (public.is_store_admin());

CREATE OR REPLACE FUNCTION public.capture_order_admin_event()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  current_actor UUID := auth.uid();
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.order_admin_events (
      order_id, event_type, new_value, actor_id
    ) VALUES (
      NEW.id, 'created', NEW.status, current_actor
    );
    RETURN NEW;
  END IF;

  IF OLD.archived_at IS NULL AND NEW.archived_at IS NOT NULL THEN
    INSERT INTO public.order_admin_events (
      order_id, event_type, previous_value, new_value, actor_id
    ) VALUES (
      NEW.id, 'archived', OLD.status, NEW.status, NEW.archived_by
    );
  END IF;

  IF OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO public.order_admin_events (
      order_id, event_type, previous_value, new_value, actor_id
    ) VALUES (
      NEW.id, 'status_changed', OLD.status, NEW.status, current_actor
    );
  END IF;

  IF OLD.payment_status IS DISTINCT FROM NEW.payment_status THEN
    INSERT INTO public.order_admin_events (
      order_id, event_type, previous_value, new_value, actor_id
    ) VALUES (
      NEW.id, 'payment_status_changed', OLD.payment_status, NEW.payment_status, current_actor
    );
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.capture_order_admin_event() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER capture_order_admin_events
  AFTER INSERT OR UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.capture_order_admin_event();

CREATE OR REPLACE FUNCTION public.admin_archive_cancelled_orders(p_order_ids UUID[])
RETURNS TABLE(order_id UUID)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  requested_count INTEGER;
  eligible_count INTEGER;
BEGIN
  IF NOT public.is_store_admin() THEN
    RAISE EXCEPTION 'Store administrator access is required.'
      USING ERRCODE = '42501';
  END IF;

  IF p_order_ids IS NULL
     OR cardinality(p_order_ids) = 0
     OR cardinality(p_order_ids) > 100
     OR array_position(p_order_ids, NULL) IS NOT NULL THEN
    RAISE EXCEPTION 'Select between 1 and 100 valid orders.';
  END IF;

  SELECT count(DISTINCT requested_id)
  INTO requested_count
  FROM unnest(p_order_ids) AS requested(requested_id);

  IF requested_count <> cardinality(p_order_ids) THEN
    RAISE EXCEPTION 'Duplicate orders cannot be archived.';
  END IF;

  PERFORM 1
  FROM public.orders AS orders
  WHERE orders.id = ANY (p_order_ids)
  FOR UPDATE;

  SELECT count(*)
  INTO eligible_count
  FROM public.orders AS orders
  WHERE orders.id = ANY (p_order_ids)
    AND orders.status = 'cancelled'
    AND orders.archived_at IS NULL;

  IF eligible_count <> cardinality(p_order_ids) THEN
    RAISE EXCEPTION 'Every selected order must exist, be cancelled, and not already be archived.';
  END IF;

  UPDATE public.orders AS orders
  SET archived_at = NOW(),
      archived_by = auth.uid()
  WHERE orders.id = ANY (p_order_ids);

  RETURN QUERY
  SELECT orders.id
  FROM public.orders AS orders
  WHERE orders.id = ANY (p_order_ids);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_archive_cancelled_orders(UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_archive_cancelled_orders(UUID[]) TO authenticated;
