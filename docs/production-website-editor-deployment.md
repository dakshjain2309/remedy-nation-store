# Production Website Editor Deployment

This runbook is for the existing Remedy Nation Supabase database. It is deliberately separate from the clean-install migrations. It does not replay the initial store schema and does not create or modify migration-history records.

## Preconditions

The deployment runner verifies that the 11 original store tables and the existing `payments` and `payment_webhook_events` tables exist, that all 13 have RLS enabled, and that required store columns, the signup trigger, `public.is_store_admin()`, and the `product-images` bucket exist.

It also requires:

- No profile INSERT, UPDATE, DELETE, or ALL policies. Any policy requires manual reconciliation.
- Both `public.guard_profile_role_assignment()` and its trigger to be absent. A partial or prior installation stops the deployment; inspect it and prepare a separate reconciliation.
- No CMS tables/functions or CMS buckets, as the CMS foundation migration creates these objects.
- Every existing `storage.objects` policy must start with a top-level `bucket_id = '<literal>'` restriction, optionally followed by `AND` conditions, and must not reference either CMS bucket. The runner rejects unscoped or OR-broadened policies, predicates that mention either CMS bucket, and collisions with CMS policy names. Review any rejected policy manually; do not remove or weaken existing product-image policies.
- A tested, recoverable database backup and a maintenance window with no concurrent schema changes.

The runner deliberately refuses mismatched state. It does not prove that migrations 001–003 ran and does not mark them applied.

## Backup and recovery

1. In Supabase Dashboard, verify that a recent automated backup or Point-in-Time Recovery point exists and that its restore procedure is understood. Where the project supports it, create a fresh restore point immediately before deployment.
2. Run `supabase/deployment/production-website-editor-preflight.sql` as read-only SQL and securely retain its complete output, especially the existing `storage.objects` policies and `product-images` bucket state. The post-deployment `production-website-editor-verify.sql` is intended to run only after the CMS foundation has been installed.
3. Before allowing the runner to proceed, compare the live signup function with the only two accepted bodies. The old unqualified body is accepted only as a known legacy case and the migration replaces it with the fixed qualified body. Unknown bodies fail closed:

   ```sql
   WITH expected AS (
     SELECT
       'begininsertintoprofiles(id,email,full_name)values(new.id,new.email,new.raw_user_meta_data->>''full_name'');returnnew;end;'::text AS legacy_body,
       'begininsertintopublic.profiles(id,email,full_name)values(new.id,new.email,new.raw_user_meta_data->>''full_name'');returnnew;end;'::text AS safe_body
   ),
   actual AS (
     SELECT
       procedure.oid,
       owner.rolname AS owner,
       procedure.prorettype = 'trigger'::regtype AS returns_trigger,
       procedure.prosecdef AS security_definer,
       language.lanname AS language,
       procedure.prosrc,
       procedure.proconfig,
       regexp_replace(lower(procedure.prosrc), '[[:space:]]+', '', 'g') AS normalized_body,
       EXISTS (
         SELECT 1
         FROM pg_catalog.pg_trigger AS trigger
         WHERE trigger.tgrelid = 'auth.users'::regclass
           AND trigger.tgname = 'on_auth_user_created'
           AND trigger.tgfoid = procedure.oid
           AND NOT trigger.tgisinternal
           AND trigger.tgenabled IN ('O', 'A')
       ) AS expected_trigger_enabled
     FROM pg_catalog.pg_proc AS procedure
     JOIN pg_catalog.pg_namespace AS namespace ON namespace.oid = procedure.pronamespace
     JOIN pg_catalog.pg_roles AS owner ON owner.oid = procedure.proowner
     JOIN pg_catalog.pg_language AS language ON language.oid = procedure.prolang
     WHERE namespace.nspname = 'public'
       AND procedure.proname = 'handle_new_user'
       AND procedure.pronargs = 0
   )
   SELECT
     actual.owner,
     actual.returns_trigger,
     actual.security_definer,
     actual.language,
     actual.proconfig AS function_settings,
     actual.expected_trigger_enabled,
     actual.normalized_body = expected.legacy_body AS exact_approved_legacy_body,
     actual.normalized_body = expected.safe_body AS exact_approved_safe_body,
     actual.normalized_body = expected.safe_body
       AND actual.proconfig @> ARRAY['search_path=pg_catalog, pg_temp']::text[]
       AS safe_body_has_required_search_path,
     actual.owner = 'postgres'
       AND actual.returns_trigger
       AND actual.security_definer
       AND actual.language = 'plpgsql'
       AND actual.expected_trigger_enabled
       AND (
         actual.normalized_body = expected.legacy_body
         OR (
           actual.normalized_body = expected.safe_body
           AND actual.proconfig @> ARRAY['search_path=pg_catalog, pg_temp']::text[]
         )
       ) AS accepted_by_signup_migration
   FROM actual
   CROSS JOIN expected;
   ```

   No returned row means the expected zero-argument function is missing. `accepted_by_signup_migration = false` is a deployment blocker; do not broaden the matcher or replace the live function without review.
4. Inspect the Storage bucket state and policy expressions. `runner_will_reject` mirrors the production runner's conservative checks, including CMS policy-name collisions, unscoped policies, `OR` broadening, and predicates naming either CMS bucket:

   ```sql
   SELECT
     bucket.id,
     bucket.name,
     bucket.public,
     bucket.file_size_limit,
     bucket.allowed_mime_types
   FROM storage.buckets AS bucket
   WHERE bucket.id IN ('product-images', 'cms-draft-media', 'cms-published-media')
   ORDER BY bucket.id;

   SELECT
     policy.policyname,
     policy.permissive,
     policy.roles,
     policy.cmd,
     policy.qual,
     policy.with_check,
     policy.policyname = ANY (ARRAY[
       'cms_draft_media_admin_all',
       'cms_published_media_admin_select',
       'cms_published_media_admin_insert',
       'cms_published_media_admin_update',
       'cms_published_media_admin_delete',
       'cms_media_anon_write_guard',
       'cms_media_authenticated_guard'
     ]) AS cms_policy_name_conflict,
     CASE policy.cmd
       WHEN 'SELECT' THEN
         policy.qual IS NULL
         OR policy.qual !~* '^[[:space:]()]*bucket_id[[:space:]]*=[[:space:]]*''[^'']+''([[:space:]]*::[[:space:]]*text)?[[:space:]()]*(and([[:space:]]|[(])|$)'
         OR policy.qual ~* '(^|[^a-z_])or([^a-z_]|$)'
         OR policy.qual ~* 'cms-draft-media|cms-published-media'
       WHEN 'INSERT' THEN
         policy.with_check IS NULL
         OR policy.with_check !~* '^[[:space:]()]*bucket_id[[:space:]]*=[[:space:]]*''[^'']+''([[:space:]]*::[[:space:]]*text)?[[:space:]()]*(and([[:space:]]|[(])|$)'
         OR policy.with_check ~* '(^|[^a-z_])or([^a-z_]|$)'
         OR policy.with_check ~* 'cms-draft-media|cms-published-media'
       WHEN 'UPDATE' THEN
         policy.qual IS NULL
         OR policy.qual !~* '^[[:space:]()]*bucket_id[[:space:]]*=[[:space:]]*''[^'']+''([[:space:]]*::[[:space:]]*text)?[[:space:]()]*(and([[:space:]]|[(])|$)'
         OR coalesce(policy.with_check, policy.qual) !~* '^[[:space:]()]*bucket_id[[:space:]]*=[[:space:]]*''[^'']+''([[:space:]]*::[[:space:]]*text)?[[:space:]()]*(and([[:space:]]|[(])|$)'
         OR policy.qual ~* '(^|[^a-z_])or([^a-z_]|$)'
         OR coalesce(policy.with_check, policy.qual) ~* '(^|[^a-z_])or([^a-z_]|$)'
         OR policy.qual ~* 'cms-draft-media|cms-published-media'
         OR coalesce(policy.with_check, policy.qual) ~* 'cms-draft-media|cms-published-media'
       WHEN 'DELETE' THEN
         policy.qual IS NULL
         OR policy.qual !~* '^[[:space:]()]*bucket_id[[:space:]]*=[[:space:]]*''[^'']+''([[:space:]]*::[[:space:]]*text)?[[:space:]()]*(and([[:space:]]|[(])|$)'
         OR policy.qual ~* '(^|[^a-z_])or([^a-z_]|$)'
         OR policy.qual ~* 'cms-draft-media|cms-published-media'
       WHEN 'ALL' THEN
         policy.qual IS NULL
         OR policy.qual !~* '^[[:space:]()]*bucket_id[[:space:]]*=[[:space:]]*''[^'']+''([[:space:]]*::[[:space:]]*text)?[[:space:]()]*(and([[:space:]]|[(])|$)'
         OR coalesce(policy.with_check, policy.qual) !~* '^[[:space:]()]*bucket_id[[:space:]]*=[[:space:]]*''[^'']+''([[:space:]]*::[[:space:]]*text)?[[:space:]()]*(and([[:space:]]|[(])|$)'
         OR policy.qual ~* '(^|[^a-z_])or([^a-z_]|$)'
         OR coalesce(policy.with_check, policy.qual) ~* '(^|[^a-z_])or([^a-z_]|$)'
         OR policy.qual ~* 'cms-draft-media|cms-published-media'
         OR coalesce(policy.with_check, policy.qual) ~* 'cms-draft-media|cms-published-media'
       ELSE true
     END AS storage_policy_outside_runner_allowlist,
     (
       policy.policyname = ANY (ARRAY[
         'cms_draft_media_admin_all',
         'cms_published_media_admin_select',
         'cms_published_media_admin_insert',
         'cms_published_media_admin_update',
         'cms_published_media_admin_delete',
         'cms_media_anon_write_guard',
         'cms_media_authenticated_guard'
       ])
       OR CASE policy.cmd
         WHEN 'SELECT' THEN
           policy.qual IS NULL
           OR policy.qual !~* '^[[:space:]()]*bucket_id[[:space:]]*=[[:space:]]*''[^'']+''([[:space:]]*::[[:space:]]*text)?[[:space:]()]*(and([[:space:]]|[(])|$)'
           OR policy.qual ~* '(^|[^a-z_])or([^a-z_]|$)'
           OR policy.qual ~* 'cms-draft-media|cms-published-media'
         WHEN 'INSERT' THEN
           policy.with_check IS NULL
           OR policy.with_check !~* '^[[:space:]()]*bucket_id[[:space:]]*=[[:space:]]*''[^'']+''([[:space:]]*::[[:space:]]*text)?[[:space:]()]*(and([[:space:]]|[(])|$)'
           OR policy.with_check ~* '(^|[^a-z_])or([^a-z_]|$)'
           OR policy.with_check ~* 'cms-draft-media|cms-published-media'
         WHEN 'UPDATE' THEN
           policy.qual IS NULL
           OR policy.qual !~* '^[[:space:]()]*bucket_id[[:space:]]*=[[:space:]]*''[^'']+''([[:space:]]*::[[:space:]]*text)?[[:space:]()]*(and([[:space:]]|[(])|$)'
           OR coalesce(policy.with_check, policy.qual) !~* '^[[:space:]()]*bucket_id[[:space:]]*=[[:space:]]*''[^'']+''([[:space:]]*::[[:space:]]*text)?[[:space:]()]*(and([[:space:]]|[(])|$)'
           OR policy.qual ~* '(^|[^a-z_])or([^a-z_]|$)'
           OR coalesce(policy.with_check, policy.qual) ~* '(^|[^a-z_])or([^a-z_]|$)'
           OR policy.qual ~* 'cms-draft-media|cms-published-media'
           OR coalesce(policy.with_check, policy.qual) ~* 'cms-draft-media|cms-published-media'
         WHEN 'DELETE' THEN
           policy.qual IS NULL
           OR policy.qual !~* '^[[:space:]()]*bucket_id[[:space:]]*=[[:space:]]*''[^'']+''([[:space:]]*::[[:space:]]*text)?[[:space:]()]*(and([[:space:]]|[(])|$)'
           OR policy.qual ~* '(^|[^a-z_])or([^a-z_]|$)'
           OR policy.qual ~* 'cms-draft-media|cms-published-media'
         WHEN 'ALL' THEN
           policy.qual IS NULL
           OR policy.qual !~* '^[[:space:]()]*bucket_id[[:space:]]*=[[:space:]]*''[^'']+''([[:space:]]*::[[:space:]]*text)?[[:space:]()]*(and([[:space:]]|[(])|$)'
           OR coalesce(policy.with_check, policy.qual) !~* '^[[:space:]()]*bucket_id[[:space:]]*=[[:space:]]*''[^'']+''([[:space:]]*::[[:space:]]*text)?[[:space:]()]*(and([[:space:]]|[(])|$)'
           OR policy.qual ~* '(^|[^a-z_])or([^a-z_]|$)'
           OR coalesce(policy.with_check, policy.qual) ~* '(^|[^a-z_])or([^a-z_]|$)'
           OR policy.qual ~* 'cms-draft-media|cms-published-media'
           OR coalesce(policy.with_check, policy.qual) ~* 'cms-draft-media|cms-published-media'
         ELSE true
       END
     ) AS runner_will_reject
   FROM pg_catalog.pg_policies AS policy
   WHERE policy.schemaname = 'storage'
     AND policy.tablename = 'objects'
   ORDER BY policy.policyname;
   ```

   Do not modify or weaken any existing `product-images` policy based only on this report. A rejected policy requires manual review; the production runner intentionally stops instead of guessing its intent.
5. Database backups do not necessarily preserve Storage object bytes. The deployment must not modify the existing `product-images` bucket or its objects; verify its bucket and policy state before and after.
6. Run the deployment during a change window. The order is: read-only preflight; migration 004 admin-function validation; migration 006 legacy profile admin-policy correction; migration 007 signup search-path validation/fix; migration 002 role protection; migration 003 restricted profile updates; migration 005 CMS foundation; migrations 008 and 009 CMS validator corrections; then post-deployment assertions. Migration 006 depends on migration 004. Migration 007 fails closed unless the existing signup function matches an approved definition. Migration 008 is required because migration 005 calls nonexistent `jsonb_object_length(jsonb)`; migration 009 is required because seeded product IDs may be canonical UUIDs with legacy version bits.
7. The deployment is **not one atomic transaction**. Migration 002 has no transaction wrapper in its file and the runner wraps it in `BEGIN`/`COMMIT`; migrations 003–009 each contain their own `BEGIN`/`COMMIT`. Their explicit commits prevent safely enclosing all stages in a single transaction without editing the reviewed migrations. Every individual stage is transactional, but a later stage failure leaves earlier successful stages committed.
8. On any runner error, stop and retain the psql output. `ON_ERROR_STOP` terminates the runner; PostgreSQL rolls back an active failed transaction when that connection closes. Do not rerun the full runner: its preflight intentionally refuses a partially installed role guard or CMS state.
   - **Preflight failure:** no migration has run. Reconcile the unexpected state, capture a new preflight baseline, then start a new approved deployment attempt.
   - **Migration 004 failure:** its transaction rolls back. No later security migration has run. Review the exact function/privilege error; do not alter the existing function or its ACL to make the check pass.
   - **Migration 006 failure:** its transaction rolls back; only migration 004 has completed. Do not rewrite an unknown profile policy. Reconcile the policy definition manually, then rerun the runner only after the preflight state is understood.
   - **Migration 007 failure:** its transaction rolls back; migrations 004 and 006 remain committed. Preserve the error and inspect the signup function, owner, trigger, and search path. Do not replace an unknown signup implementation; obtain and review its authoritative definition before proceeding.
   - **Migration 002 failure:** the runner's transaction rolls back. Migrations 004, 006, and 007 have completed. Inspect the role-guard function and trigger state; after confirming both are absent and addressing the cause, run only migration 002 inside an explicit transaction (`BEGIN;`, `\i supabase/migrations/20261026213100_prevent_profile_role_escalation.sql`, `COMMIT;`).
   - **Migration 003 failure:** its own transaction rolls back; migrations 004, 006, 007, and 002 remain committed. Verify the role-guard function/trigger and profile grants/policies, resolve the exact preflight mismatch, then run only `20261026213200_secure_customer_profile_updates.sql` and verify its `COMMIT`.
   - **Migration 005 failure:** its own transaction rolls back; migrations 004, 006, 007, 002, and 003 remain committed. Confirm no CMS objects, CMS buckets, or CMS policies were left behind and that the post-003 profile state is correct. Resolve the reported cause, then run only `20261026213400_website_editor_foundation.sql`.
   - **Migration 008 failure:** its transaction rolls back; migrations 004, 006, 007, 002, 003, and 005 remain committed. Do not expose the CMS editor until the validator is repaired. Review the exact migration error, then apply only `20261028122000_fix_cms_jsonb_object_length.sql`.
   - **Migration 009 failure:** its transaction rolls back; migrations 004, 006, 007, 002, 003, 005, and 008 remain committed. Review the current validator and product identifiers, then apply only `20261028123000_accept_legacy_product_uuid_versions.sql`.
   - **Post-deployment assertion failure:** all eight stages have committed. Do not rerun any migration. Preserve the error/output, compare actual state with the preflight and verification reports, and use a reviewed forward-only correction for the exact discrepancy.
7. Never roll back by dropping the role guard or restoring broad profile grants. These security changes are independent of CMS availability. A full database restore is separately approved recovery and may discard orders, payments, or customer changes made after the restore point.

## Apply to the existing Supabase project

`production-website-editor-deploy.psql` is a **psql runner**, not text to paste into Supabase SQL Editor. Its `\ir ../migrations/...` paths resolve relative to the runner file in `supabase/deployment`, and `\ir ./production-website-editor-verify.sql` resolves to the verification file in that same directory. Invoke it from the repository root as shown below; psql resolves `\ir` include paths relative to the currently executing script, not the shell's working directory.

The responsive banner migration `20261110153000_add_responsive_banner_settings.sql` is a separate forward-only update and is not included in the existing foundation deployment runner. Review and apply it only after the CMS foundation and validator-correction migrations are installed, and before publishing documents with responsive banner settings. It updates the database document validator; it does not rewrite existing versions or change CMS media permissions.

1. Review the runner and all eight referenced migrations in this branch. Verify the project reference and database host from Supabase Dashboard; do not use production credentials in source files, command history, or logs.
2. Run `production-website-editor-preflight.sql` in the Supabase SQL Editor or through an approved read-only SQL session. Compare the results with the supplied production facts and all preconditions in this runbook. This preflight only reads database catalogs and settings.
3. Confirm the backup/restore point, maintenance window, and that no other schema changes are running.
4. From the repository root, run the runner using an approved `psql` installation. Supply the project host and username from Supabase connection settings and enter the database password only at the interactive prompt:

   ```sh
   psql -X --set ON_ERROR_STOP=1 \
     --host '<SUPABASE_DATABASE_HOST>' \
     --port 5432 \
     --username '<SUPABASE_DATABASE_USER>' \
     --dbname postgres \
     --password \
     --file supabase/deployment/production-website-editor-deploy.psql
   ```

   Use the connection mode and host supported by the project. Do not put the password in the command, this repository, or shell history. Do not run `supabase db push`, `migration repair`, `migration up`, or `db reset` as part of this deployment.
5. Before any migration, the runner checks all existing `storage.objects` policy expressions. It fails closed unless each operation-relevant `USING`/`WITH CHECK` expression starts with a top-level single-bucket equality, has no `OR`, and does not mention either CMS bucket. It also rejects CMS policy-name collisions and prints the approved existing policy baseline. This intentionally conservative check may require manual review of legitimate non-equality policies; do not bypass it by weakening the check. The runner validates `is_store_admin()` before the conditional profile-policy correction and signup-function validation, then applies the role and profile-update security changes followed by the CMS foundation and both required forward fixes. It never executes migration 001 or the local COD restoration migration `20261028132500_restore_place_cod_order.sql`; it does not alter the existing production `place_cod_order` function, `payments`, `payment_webhook_events`, `product_images`, or the `product-images` bucket.
6. Require the runner's post-deployment assertions to complete. Also run `production-website-editor-verify.sql` separately and retain its output. Test administrator and non-administrator behavior before enabling editor use.
7. Do not create migration-history rows. Direct SQL deployment leaves the history state unresolved; do not use migration tooling against this project until a separate migration-baseline plan has been approved.

## Cloudflare deployment

Database setup and the application release are separate changes. After the SQL checks pass and an operator approves the application release:

1. Confirm the Cloudflare Worker has the already-required `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and server-only `SUPABASE_SERVICE_ROLE_KEY` bindings. Set secrets only through the approved Cloudflare secret-management flow; never put the service-role key in a `NEXT_PUBLIC_*` variable.
2. Confirm `wrangler.jsonc` includes the expected `nodejs_compat` flag, ASSETS binding, and COD rate-limiter binding.
3. Run local `npm run build` and `npx opennextjs-cloudflare build` before release. The actual deployment command is intentionally not run during preparation.
4. After explicit approval, build and deploy the reviewed Worker from the repository root with `npx opennextjs-cloudflare build` followed by `npx opennextjs-cloudflare deploy`. Do not run `npm run deploy` unless the operator has approved the same deployment action; that script also deploys. Verify `/`, `/products`, admin login, editor access, media upload/preview, draft preview, publish, rollback, and public media delivery.
5. Verify the COD checkout and `place_cod_order` flow end-to-end, then verify payment webhooks and confirm PhonePe remains disabled.

## Fresh installation

Do not use the production runner for a fresh database. Apply timestamped migrations in ascending order to a disposable/fresh Supabase project. Migration 001 is the store schema and seed; 002 protects profile roles; 003 restricts customer profile updates; 004 creates or validates the admin predicate; 005 creates the CMS; 006–009 are forward corrections required by their corresponding earlier behavior; `20261028132500_restore_place_cod_order.sql` restores the verified COD function for local/fresh testing; and `20261110153000_add_responsive_banner_settings.sql` extends CMS validation for responsive banner settings. The production runner excludes both 001 and this COD restoration migration.

Do not infer a production migration baseline from this sequence or from matching schema objects.
