BEGIN;

CREATE TABLE public.shipments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES public.orders(id),
  courier_name text NOT NULL,
  tracking_number text NOT NULL,
  tracking_url text,
  status text NOT NULL DEFAULT 'ready',
  dispatched_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT shipments_courier_name_not_blank
    CHECK (btrim(courier_name) <> ''),
  CONSTRAINT shipments_tracking_number_not_blank
    CHECK (btrim(tracking_number) <> ''),
  CONSTRAINT shipments_tracking_url_https
    CHECK (
      tracking_url IS NULL
      OR tracking_url ~* '^https://[[:alnum:]]([[:alnum:].-]*[[:alnum:]])?(:[0-9]{1,5})?([/?#][^[:space:]]*)?$'
    ),
  CONSTRAINT shipments_status_valid
    CHECK (
      status IN (
        'ready',
        'shipped',
        'in_transit',
        'out_for_delivery',
        'delivered',
        'returned',
        'cancelled'
      )
    ),
  CONSTRAINT shipments_delivery_not_before_dispatch
    CHECK (
      delivered_at IS NULL
      OR (
        dispatched_at IS NOT NULL
        AND delivered_at >= dispatched_at
      )
    )
);

CREATE INDEX shipments_status_created_at_idx
  ON public.shipments (status, created_at DESC);

ALTER TABLE public.shipments ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.shipments FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.shipments TO authenticated;

CREATE POLICY shipments_admin_select
  ON public.shipments
  FOR SELECT
  TO authenticated
  USING (public.is_store_admin());

CREATE POLICY shipments_admin_insert
  ON public.shipments
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_store_admin());

CREATE POLICY shipments_admin_update
  ON public.shipments
  FOR UPDATE
  TO authenticated
  USING (public.is_store_admin())
  WITH CHECK (public.is_store_admin());

CREATE TRIGGER update_shipments_updated_at
  BEFORE UPDATE ON public.shipments
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

COMMIT;
