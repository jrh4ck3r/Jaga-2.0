# Master Admin organization deletion — targeted fix

Date: 28 October 2026. Branch: `codex/resume-master-admin`.
Starting and current HEAD: `f178d9ae329a07ac1146d1728804390252405eb3`.
Local implementation complete; follow-up SQL NOT applied to connected Supabase.

## Confirmed failure

The installed design intentionally permits **empty organizations only**. The
original lifecycle function raises PostgreSQL `P0001`, message
`Dependencies retained; archive instead`. This exact error was reproduced in
disposable PostgreSQL. The API previously converted it to a generic 409
`MASTER_CONFLICT`; the UI disabled deletion when any linked records existed.

The supplied organization name matches five archived rows. Read-only inspection
found four with one worker and one sticker each, and one empty row. All five
dependency RPC calls returned HTTP 200. The four workers have no personal-account
owner. Financial/document/order/collection/additional counts reported zero.
The empty fifth row already passed the old dependency check; its deletion failure
has NOT been established. Names are therefore insufficient to select a row.
The confirmation dialog now displays the organization UUID explicitly.

The original SQL is syntactically valid and implements its original restrictive
policy. This is a policy/feedback defect, not evidence of missing RPC arguments
or a stale schema cache. Its deployed signatures match the existing application.

## Changes in this task

- `api/masterAdmin.ts`: protected report route calls the new deletion-plan RPC;
  DELETE requires a current preview token and calls the new atomic deletion RPC.
- `api/masterAdminControls.ts`: allowlisted deletion errors, safe constraint/table
  identifiers, changed-preview responses, and missing-function failure handling.
- `src/components/MasterControlView.tsx`: complete categorized preview, blockers,
  exact name and reason, organization UUID, inline errors, retained input,
  reconfirmation after changed dependencies, and refresh after success.
- `src/lib/translations.ts`: English/BM deletion actions and blocker explanations.
- `docs/database/master_admin_organization_deletion_v2.sql`: two new service-only,
  SECURITY INVOKER functions; no table, FK, RLS or original-function changes.
- `docs/database/master_admin_deletion_metadata_readonly.sql`: bounded catalog
  inspection for owner/ACL/overload/FK/nullability/CHECK/trigger review.
- `scripts/fixtures/master_admin_schema.sql`: synthetic fixture gains withdrawal
  fields, legacy Auth identity lookup, emergency fields, and representative
  NOT NULL quotation/collection references confirmed in exposed metadata.
- `scripts/test_master_admin_isolated.cjs`: loads the follow-up in disposable
  PostgreSQL and updates expectations for the approved controlled-deletion policy.
- `scripts/test_master_admin_deletion.cjs`: targeted transaction/security tests.
- `scripts/test_master_admin_browser.cjs`: actual API/DB errors, controlled worker
  removal, stale preview reconfirmation, exact blockers, EN/BM and mobile checks.
- This handoff document.

The manually installed `master_admin_atomic_controls.sql` is byte-for-byte
unchanged. Subscription grants, payment logic, printing, mobile work and all
other pre-existing changes were preserved. No commit, push or deployment.
Task-file backup was hash-verified under ignored
`tmp/org-deletion-fix/backup-20261028-000757/`.

## Record handling

| Record | Proposed outcome when deletion is eligible |
|---|---|
| Organization row | Delete after exact name, reason and preview confirmation |
| Organization membership | Remove `profiles.organization_id` |
| Independent consumer accounts/profiles | Keep every user row, medical/contact data and privacy flags; detach membership only; keep independent QR assignments |
| Organization-only profiles | Archive and withdraw (`is_active=false`, `is_hidden=true`, `deleted_at` set), detach membership; retain medical/contact rows |
| Placeholder linked to a legacy Auth identity | Preserve as personal; never archive based solely on a placeholder flag |
| Organization-issued stickers | Keep row/PIN, disable and detach; never reset to claimable/unclaimed |
| Other organization's QR on an organization-only profile | Block for ownership review |
| Orders | Retain unchanged |
| Payments, quotations and collection/consent evidence | Retain every row; detach only a nullable organization reference; retain original organization identity and affected IDs in audit evidence |
| Issued/signed document snapshots | Retain JSON and version byte-for-byte, including historical organization identity |
| Existing audit and scan history | Retain unchanged; add one success audit with original organization, affected IDs, reason, actor and replay result |
| Non-nullable retained reference | Block all changes and identify exact table/column/count |
| Unknown/composite foreign key | Count matching references using actual catalog keys; block existing unknown dependencies, including cascading FKs |
| Legacy `qr_stickers` assignment | Block for explicit lifecycle review; do not blindly detach |

All collection forms are conservatively retained as potential consent evidence;
this fix introduces no retention-period or medical-data purge policy. In the
exposed deployed schema, `quotations.organization_id` and
`field_collections.organization_id` are NOT NULL, so existing rows genuinely
block physical organization deletion. Keep such organizations archived pending
a separately approved retention action; do not disable constraints.

The transaction rechecks the plan under table/row locks, checks the preview
fingerprint, binds idempotency to actor/payload, and writes audit evidence in the
same transaction. A trigger, constraint or audit failure rolls back all writes.
The fingerprint is only a concurrency precondition, never authorization.
No independent user, medical, consent, financial or legal row is physically
deleted. Existing Master Admin identity middleware remains in place.

## Actual verification

Node used: 24.19.0. All state-changing tests used synthetic disposable embedded
PostgreSQL and a mocked Supabase adapter. External services were blocked. This is
SQL/Express/React verification, not a claim of deployed Supabase integration.

| Command | Result |
|---|---|
| `npm run lint` | PASS — TypeScript |
| `npm run build` | PASS — existing large-chunk warning only |
| `node scripts/test_master_admin_deletion.cjs` | PASS — 54 checks |
| `node scripts/test_master_admin_isolated.cjs` | PASS — 58 checks |
| `node scripts/test_master_admin_browser.cjs <installed-playwright-path>` | PASS — 38 checks, EN/BM, headless Chrome, desktop/mobile |
| `node scripts/test_master_admin_policy.cjs` | PASS — 15 checks |
| `node scripts/test_s1_security.cjs` | PASS — 50 checks |
| `node scripts/test_b2c_b2b_separation.cjs` | PASS — 6 checks |
| `node scripts/test_emergency_qr_offline_notifications.cjs` | PASS — 13 checks |
| `node scripts/test_serverless_esm_startup.cjs` | PASS — 16-module native ESM graph and route smoke checks |
| `git diff --check` | PASS |

Coverage includes empty/non-empty deletion; independent personal QR/public API
access; withdrawn profile JSON and scan suppression; legacy Auth ownership;
nullable payment detachment; immutable legal retention; required references;
unknown/composite cascade blockers; duplicate requests; lost responses; changed
dependencies between preview/confirmation; audit failure rollback; constraint
rollback; anonymous/ordinary admin denial; direct anon/authenticated RPC denial;
and failure closed when the follow-up RPC is absent.

Browser evidence is synthetic and ignored under
`tmp/master-admin-resume/browser-en/` and `browser-bm/` (`deletion-preview.png`,
`deletion-blocked-mobile.png`).

## Deployed verification limits and release handoff

- VERIFIED READ-ONLY: existing master RPC signatures are exposed through the
  service API, dependency calls succeed with service context, and an anonymous
  dependency call using a nonexistent synthetic UUID returns HTTP 401 / `42501`.
- NOT VERIFIED IN DEPLOYED CATALOG: complete function ownership/ACLs, authenticated
  role EXECUTE denial, FK actions, trigger behavior and CHECK compatibility.
  PostgREST metadata alone does not prove these. No state-changing RPC was probed.
- NOT VERIFIED: real multi-session concurrency/lock behavior and complete RLS/Auth
  compatibility in an isolated Supabase instance. Embedded PostgreSQL tests cover
  transactional rollback and stale-plan rejection, not distributed concurrency.
- NOT RUN: root `test_b2b_suite.cjs`, pre-launch and other live-backed integration
  suites; no confirmed isolated Supabase configuration was supplied. Isolation
  guards were not weakened. No production test accounts or records were created.

Antigravity/founder should review the read-only catalog script, especially audit
action CHECKs, retention triggers and service-role access, then apply **only**
`master_admin_organization_deletion_v2.sql` to an isolated Supabase first. Verify
both new signatures, service execution, anon/authenticated denial, representative
constraints/triggers, and concurrent sessions there. Do not grant additional
privileges merely to bypass a blocker. The SQL notifies PostgREST to refresh its
schema cache. The application fails closed if either required function is absent.

After explicit approval, Antigravity can apply the follow-up to production and
the application can be deployed. The exact target row must be selected by UUID;
no automatic deletion of the five similarly named rows is authorized or performed.
CHIP mode, Resend flags, SMS configuration and environment files were not changed.

Rollback: revert only this task's application edits and remove the two new RPCs
through a reviewed migration if needed; the original functions remain intact.
Do not restore the entire pre-task working tree over unrelated work. Successful
organization deletion is not automatically reversible: use the retained audit
identity/ID mappings and a separately reviewed restoration transaction or backup.
Never reactivate archived medical profiles or revoked QR links automatically.
