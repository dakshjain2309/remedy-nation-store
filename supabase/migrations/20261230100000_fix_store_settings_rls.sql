-- Fix RLS policy on public.store_settings so verified store admins can insert and update settings
-- (such as custom order_number_format) without hitting "new row violates row-level security policy".

ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Only admins can manage store settings" ON public.store_settings;

CREATE POLICY "Only admins can manage store settings"
  ON public.store_settings
  FOR ALL
  TO authenticated
  USING (public.is_store_admin())
  WITH CHECK (public.is_store_admin());
