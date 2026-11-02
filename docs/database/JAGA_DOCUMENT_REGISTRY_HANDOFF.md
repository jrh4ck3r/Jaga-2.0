# Document registry SQL handoff — 31 October 2026

**Not installed in Supabase. Founder/database-owner review required.**

## Installation sequence

1. Review the deployed catalog using `JAGA_DOCUMENT_REGISTRY_READONLY.sql`. Retain a database backup and the function/constraint definitions. Confirm the base `corporate_document_settings`, `corporate_document_snapshots`, `public.users`, `organizations` and `auth.users` structures match the reviewed repository schema.
2. On a disposable Supabase/PostgreSQL installation, install the existing `20261015_corporate_document_centre.sql` **only if its base tables do not exist**. Do not replay it over an established database.
3. Apply **`migrations/20261031_document_registry.sql`** as the approved PostgreSQL schema owner. It is the single new document installation file. It does not require the audit-remediation SQL to be replayed. Do not install the old legal lifecycle migration or the snapshot-only quotation-acceptance migration as an alternative concurrency fix.
4. Review function ownership: privileged functions must remain owned by the controlled database owner, never a client/application role. Confirm `PUBLIC`, `anon` and `authenticated` have no table access or privileged EXECUTE rights; service_role has SELECT and the explicitly listed RPC EXECUTE rights, without registry/event/payment DML. The signature-authorization helper has no service/client EXECUTE grant and runs only inside the owner-controlled command.
5. A database owner must provision `corporate_document_signatories` with the **separately verified founder Auth UUID**, name and designation. Do not infer this identity from an admin flag or an arbitrary API parameter. It must match the existing founder-only server configuration. No founder identifiers are seeded by this migration. The founder then uploads an approved raster signature through the protected API. Old signature assets in global JSON settings are not silently promoted into authorization.
6. Run the browser journey and independent-connection contention tests in isolation. Review organization deletion/archival compatibility. Obtain founder approval before any production SQL or application release.

The application requires the new RPCs before its new write paths can operate. A missing schema returns an explicit unavailable response; there is no snapshot-only financial fallback.

## Objects and boundaries

- `corporate_documents`: one stable business identity, exactly one organization or existing customer, source relationship, optimistic revision, immutable current-snapshot pointer, lifecycle and integer-sen settlement totals and a unique recorded workforce-cycle key.
- `corporate_document_versions`: immutable snapshot-to-document mapping. Versions/events are not counted as independent documents.
- `corporate_document_events`: append-only actions, actors, request IDs, logical request fingerprints and results.
- `corporate_document_payments`: append-only **administrator-reconciled** manual evidence; not a gateway-success ledger and not an entitlement writer.
- `corporate_document_receipts` / `corporate_document_receipt_replacements`: one original receipt per payment and an explicit, non-forking replacement chain after a reasoned void. Voiding a receipt does not reverse payment.
- `corporate_document_signatories` / `corporate_document_signature_assets`: owner-approved signatories and private raster assets. Ordinary admins cannot upload/apply founder assets.
- `jaga_document_command`, `jaga_document_list`, `jaga_document_reconciliation`, `jaga_document_signature`: service-only APIs with an explicit database admin/signatory check. Fixed search paths and fully qualified tables. Mutations serialize request keys, lock document heads and reject stale revisions; invoice conversion also locks the source quotation.
- `jaga_document_signature_authorized`: internal, non-client-executable signature binding check.

The snapshot table remains append-only. Only the repository's named kind/status checks are replaced, allowing receipts and issued snapshots. Unknown checks abort installation for review. Replacement checks are NOT VALID to preserve unknown historical rows while checking new writes. Validate historical rows separately after reconciliation; do not rewrite or delete them to force a validation pass.

## Historical reconciliation

The read-only API inventory reports unmanaged snapshots, explicit organization-ID candidates and source snapshot references. It excludes template review/approval events. No name match, PDF filename or company-name string causes adoption. A candidate is not an approved backfill.

For an approved backfill: resolve every source chain, verify that all explicit IDs agree and exist, identify one business root and its current immutable version, check reference collisions and financial evidence, then prepare a transaction-specific insertion into the registry/version mapping. Preserve every snapshot and record the reconciliation evidence as a migration audit event. Ambiguous chains, contradictory owners and unsupported paid assertions stay unreconciled. No automated backfill is included or executed.

## Retention and rollback

Organization/customer/parent FKs use RESTRICT. Archive organizations with retained business history; permanent deletion must not cascade into invoices, payments, receipts or snapshots. Existing Master deletion SQL must be tested with these new dependencies: its fail-closed dependency checks may deliberately refuse permanent deletion. Do not weaken those checks or drop FKs to make deletion pass.

Before installation, rollback means discarding the reviewed local changes. After any records exist, disable the new document mutation UI/API if necessary and preserve all new tables and immutable snapshots. Do not replay the old snapshot-only payment handlers, drop financial history, restore draft-only constraints over issued records, or reopen broad client privileges. Restore a database backup only under an explicit recovery plan that preserves newly issued evidence.

## Verification limits / remaining financial policy

Local PGlite tests execute PostgreSQL DDL, constraints, role checks, rollback and stale-revision races. Its query scheduler serializes commands: this is not proof of contention across independent PostgreSQL sessions. Run two real isolated sessions with the same document/revision and conflicting acceptance or final-payment requests; exactly one must commit. Also test duplicate request keys, failure after audit insertion and migration reruns on the approved catalog.

Paid invoices reject direct revision. Credit notes, money refunds/reversals and gateway reconciliation are not implemented by this change; require an approved accounting policy and dedicated evidence-backed adjustments. No API here triggers CHIP, subscriptions, stickers, SMS, email or bank transfers. Tax treatment is not inferred and no bank account is supplied.
