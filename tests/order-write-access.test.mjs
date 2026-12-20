import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const migrationUrl = new URL(
  '../supabase/migrations/20261220193000_restrict_client_order_inserts.sql',
  import.meta.url
);

test('revokes table and column INSERT grants from untrusted API roles', async () => {
  const migration = await readFile(migrationUrl, 'utf8');

  assert.match(
    migration,
    /REVOKE INSERT ON TABLE[\s\S]*public\.orders,[\s\S]*public\.order_items,[\s\S]*public\.digital_downloads[\s\S]*FROM PUBLIC, anon, authenticated/
  );
  assert.match(
    migration,
    /REVOKE INSERT \(%I\) ON TABLE public\.%I FROM PUBLIC, anon, authenticated/
  );
  assert.match(migration, /has_table_privilege/);
  assert.match(migration, /has_column_privilege/);
  assert.match(migration, /Role % retains INSERT/);
});

test('removes direct-insert policies without granting authenticated insert access', async () => {
  const migration = await readFile(migrationUrl, 'utf8');

  assert.match(migration, /DROP POLICY IF EXISTS "Users can insert their own orders"/);
  assert.match(migration, /DROP POLICY IF EXISTS "Order items can be inserted with orders"/);
  assert.match(migration, /DROP POLICY IF EXISTS "Downloads can be created with orders"/);
  assert.match(migration, /DROP POLICY IF EXISTS "Admins can manage downloads"/);
  assert.match(migration, /CREATE POLICY "Admins can view digital downloads"[\s\S]*FOR SELECT/);
  assert.match(migration, /CREATE POLICY "Admins can update digital downloads"[\s\S]*FOR UPDATE/);
  assert.match(migration, /CREATE POLICY "Admins can delete digital downloads"[\s\S]*FOR DELETE/);
  assert.doesNotMatch(migration, /CREATE POLICY[\s\S]*FOR (?:ALL|INSERT)/);
  assert.doesNotMatch(migration, /GRANT INSERT/i);
});

test('preserves trusted checkout and payment finalization RPCs', async () => {
  const [migration, checkoutRoute, checkoutMigration, verifyRoute, webhookRoute] = await Promise.all([
    readFile(migrationUrl, 'utf8'),
    readFile(new URL('../app/api/orders/route.ts', import.meta.url), 'utf8'),
    readFile(
      new URL('../supabase/migrations/20261220192000_add_storefront_razorpay_checkout.sql', import.meta.url),
      'utf8'
    ),
    readFile(new URL('../app/api/checkout/razorpay/verify/route.ts', import.meta.url), 'utf8'),
    readFile(new URL('../app/api/webhooks/razorpay/route.ts', import.meta.url), 'utf8'),
  ]);

  assert.match(migration, /has_function_privilege\([\s\S]*'public\.create_storefront_order/);
  assert.match(migration, /has_function_privilege\([\s\S]*'public\.finalize_online_payment/);
  assert.match(checkoutMigration, /CREATE OR REPLACE FUNCTION public\.create_storefront_order[\s\S]*?SECURITY DEFINER/);
  assert.match(checkoutMigration, /INSERT INTO public\.order_items/);
  assert.match(checkoutMigration, /INSERT INTO public\.digital_downloads/);
  assert.match(checkoutMigration, /p_payment_method NOT IN \('cod', 'razorpay'\)/);
  assert.match(checkoutMigration, /GRANT EXECUTE ON FUNCTION public\.create_storefront_order[\s\S]*TO service_role/);
  assert.match(checkoutMigration, /GRANT EXECUTE ON FUNCTION public\.finalize_online_payment[\s\S]*TO service_role/);
  assert.match(checkoutRoute, /serviceClient\.rpc\('create_storefront_order'/);
  assert.match(checkoutRoute, /p_payment_method:\s*paymentMethod/);
  assert.match(checkoutRoute, /p_user_id:\s*user\?\.id\s*\?\?\s*null/);
  assert.doesNotMatch(checkoutRoute, /\.from\(['"](?:orders|order_items|digital_downloads)['"]\)\s*\.insert/);
  assert.match(verifyRoute, /serviceClient\.rpc\('finalize_online_payment'/);
  assert.match(webhookRoute, /serviceClient\.rpc\('finalize_online_payment'/);
});
