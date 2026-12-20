import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  isArchivableCancelledOrder,
  parseOrderArchiveSelection,
} from '../lib/admin/order-archive-policy.ts';

const ORDER_ID = 'a7f810c3-8cb1-49f7-99d7-0fd77a28e236';

test('accepts a unique, valid bulk archive selection', () => {
  assert.deepEqual(parseOrderArchiveSelection([ORDER_ID]), { ids: [ORDER_ID] });
});

test('rejects empty, malformed, oversized, and duplicate selections', () => {
  assert.ok('error' in parseOrderArchiveSelection([]));
  assert.ok('error' in parseOrderArchiveSelection(['not-a-uuid']));
  assert.ok('error' in parseOrderArchiveSelection(Array.from({ length: 101 }, () => ORDER_ID)));
  assert.match(parseOrderArchiveSelection([ORDER_ID, ORDER_ID]).error, /Duplicate/);
});

test('only cancelled, unarchived orders are eligible for cleanup', () => {
  assert.equal(isArchivableCancelledOrder({ id: ORDER_ID, status: 'cancelled', archived_at: null }), true);
  for (const status of ['pending', 'processing', 'shipped', 'delivered', 'refunded']) {
    assert.equal(isArchivableCancelledOrder({ id: ORDER_ID, status, archived_at: null }), false);
  }
  assert.equal(isArchivableCancelledOrder({
    id: ORDER_ID,
    status: 'cancelled',
    archived_at: '2026-12-20T12:00:00Z',
  }), false);
});

test('archive migration changes only archive metadata and protects the RPC', async () => {
  const migration = await readFile(
    new URL('../supabase/migrations/20261220190000_add_admin_order_archival_audit.sql', import.meta.url),
    'utf8'
  );
  const archiveFunction = migration.match(
    /CREATE OR REPLACE FUNCTION public\.admin_archive_cancelled_orders[\s\S]*?\n\$\$;/
  )?.[0];
  assert.ok(archiveFunction);
  assert.match(archiveFunction, /public\.is_store_admin\(\)/);
  assert.match(archiveFunction, /orders\.status = 'cancelled'/);
  assert.match(archiveFunction, /orders\.archived_at IS NULL/);
  assert.match(archiveFunction, /SET archived_at = NOW\(\),\s+archived_by = auth\.uid\(\)/);
  assert.doesNotMatch(archiveFunction, /\bDELETE\b/i);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.admin_archive_cancelled_orders\(UUID\[\]\) TO authenticated/);
  assert.match(migration, /REVOKE ALL ON FUNCTION public\.admin_archive_cancelled_orders\(UUID\[\]\) FROM PUBLIC, anon/);
});

test('archive action remains admin-protected and requires a browser confirmation', async () => {
  const [actionSource, selectionSource] = await Promise.all([
    readFile(new URL('../app/admin/orders/actions.ts', import.meta.url), 'utf8'),
    readFile(new URL('../app/admin/orders/OrderArchiveSelection.tsx', import.meta.url), 'utf8'),
  ]);
  assert.match(actionSource, /const supabase = await requireStoreAdmin\(\)/);
  assert.match(actionSource, /rpc\('admin_archive_cancelled_orders'/);
  assert.match(selectionSource, /window\.confirm\(/);
  assert.match(selectionSource, /payment records, shipments, and audit history will be preserved/);
});
