# Enrollment approval and activation

Development handoff for the December 6, 2026 management brief and 30-day amendment. The approval feature is disabled by default. The production baseline was `submit-enrollment` v44 at `d8635c9`. The feature branch reconciles the accepted Drive line at `1b9a8ae`, the parent signature at `e127872`, and the administrator fillable PDFs at `a98d624`. The signature, fillable PDF and handbook implementations retain their accepted source.

## How the workflow operates

- The existing Director intake notification adds the English approval section, button, plain-text link and expiry date. Original PDFs, notices and packet attachments are preserved. A configured archive recipient receives the same intake content without the approval section or bearer link. The family notification is unchanged.
- The standalone page at `/staff/approve-enrollment/` shows only the child’s name, Master Child ID, application reference and status. It requires a calendar date and an explicit confirmation. Opening, previewing or canceling leaves the approval authorization usable.
- A confirmed POST links the dated evidence to the existing child and application. Status becomes Active immediately, including for future start dates. The requested start date on the original application is preserved. Active status records approval of enrollment. Attendance is recorded separately.
- The function immediately starts the existing Drive worker for the affected child. That worker reuses the child folder and existing reserved IDs, creates Active Children on demand and uses the scheduled sweep for retry. The page and Director confirmation distinguish verified relocation, pending synchronization and a failure needing administrative attention.
- The approval confirmation uses the existing Resend integration and a stable per-approval key. The first synchronization snapshot is saved for repeat sends, with a receipt stored after provider acceptance. An unresolved Drive failure continues through the existing operational notification.

## Authorization and security

The recipient is taken from the existing Director mailbox configuration. Possession of the link establishes authorization through that mailbox. It does not independently identify the individual using the link. The audit evidence records the intended recipient and `secure_director_email_approval` rather than claiming an individually authenticated staff action.

The token is a purpose-separated HMAC derived using server key material and the issuance/application identity. It is unguessable from identifiers and can be reproduced for a delivery retry. The database stores only its SHA-256 hash, the association and evidence. Initial notification issuance uses the existing random application UUID. Operator reissues use a fresh random request UUID and revoke the previous outstanding token for the child in the same transaction. No application endpoint accepts a recipient, target child or application reference alongside the bearer confirmation.

Links carry the token in the URL fragment. The page removes it from the address bar before sending it in the request body to the existing Supabase function. The page includes no analytics, third-party scripts or redirects. The existing staff-path headers set `no-store`, `no-referrer` and `noindex`. Build-time injection supplies only the existing public anon JWT, and the approval RPCs are callable only by `service_role`. Responses with record details use `no-store`. Invalid, used, revoked and expired responses disclose no child data. The endpoint checks the canonical website origin, limits request size and applies a database-backed 30-request-per-15-minute source limit. Confirm binds the authorization, locked child state and approval evidence in one transaction. The child status revision invalidates older links even if an administrator later returns a record to Pending Enrollment.

Resend click tracking is a sending-domain setting. Verify it is disabled for the configured sender before setting `H2H_APPROVAL_RESEND_CLICK_TRACKING_DISABLED=true`. This environment setting is an operator assertion, and the application fails closed without it. Keep the Director mailbox distribution and forwarding rules aligned with the intended recipient. Verify the deployed gateway’s forwarded-source behavior and confirm that infrastructure logging and email security products do not retain or rewrite the bearer URL. An automated link preview cannot approve enrollment. [Resend sending-domain tracking](https://resend.com/blog/introducing-custom-tracking-domain)

Expiry defaults to **30 Eastern calendar days** and is configurable through `H2H_APPROVAL_LINK_DAYS` (valid values 1–90). Expiration preserves the application and record status. A replacement uses the configured duration from its own issuance. The online approval page does not send an acceptance message to the family.

## Proposed database migration

`20261206222327_enrollment_approval.sql` adds the inactive `enrollment_approval` flag, a status revision and confirmed start date on the existing child row, a private approval and receipt table, and a bounded rate-limit table. It adds service-role RPCs for issue, authorization, rate limit, reissue receipt and confirmation processing. The public roles have no access. The status trigger increments the revision only on actual status changes. The migration reuses `child_record_set_status_p1` and exports no existing records. The migration needs separate production authorization.

The approval date is a timestamp and the start date is a SQL `date`. Receipt data records prior and new status, the approval reference, authorization method, recipient, current Drive synchronization state and provider receipt. Application references follow the existing application relationship.

## Proposed production publication

1. Confirm the candidate branch and current production source, test the final reconciled release, and obtain explicit approvals for the migration and both deployments. Keep `enrollment_approval` disabled.
2. Verify the sending domain’s Resend click tracking is off. Configure `H2H_APPROVAL_RESEND_CLICK_TRACKING_DISABLED=true` only after verification. Choose the desired expiry policy or retain the default 30. Verify the configured Director mailbox and the canonical website origin.
3. Apply the authorized additive migration. Deploy one reconciled `submit-enrollment` bundle with JWT verification enabled, the current Drive override, and the accepted DCY implementations. Publish the matching static page through the approved website release.
4. Verify the published page’s headers, no sitemap or navigation entry, API guards, and the encrypted application/PDF flow. Confirm the disabled feature accepts no approval actions. Use non-production fixtures for approval, mail and Drive acceptance.
5. When management authorizes enabling approval, set `enabled=true, updated_at=now()` on the **enrollment_approval** flag. This cutoff prevents historical applications from acquiring an automatic link. The **child_records** cutoff is independent. Keep public supplemental intake disabled until its own release.
6. Issue links for existing pending children only on explicit management instruction. Confirm operational visibility of pending Drive moves and email receipts.

## Existing pending children

An authorized operator uses the existing `submit-enrollment/admin` POST endpoint with its normal public gateway JWT and the existing secret in the `x-admin-secret` header. Use a secure client that does not log request headers. Send an action body like the following, substituting the confirmed application reference, Master Child ID and a freshly generated UUID.

```json
{
  "action": "reissue-enrollment-approval",
  "reference": "H2H-YYYYMMDD-XXXXXXXX",
  "childId": "H2H-C-XXXXXXXX",
  "requestId": "<random UUID>"
}
```

The response supplies expiry and delivery status, never the link. The backend verifies the application belongs to the child and has generated PDFs, and requires Pending Enrollment. The database retains the original application, PDF and signature evidence. Reuse the same request UUID after a transient delivery failure within 23 hours. After that window, verify provider delivery and, if a replacement is necessary, issue using a new UUID. The two existing genuine records were left pending and received no approval emails during development.

## Rollback and recovery

1. Disable only the `enrollment_approval` flag. Keep original tokens, evidence, child dates and folders for audit. Disablement prevents further authorization. To resume the same rollout, preserve the flag's original cutoff unless management has reconciled the intervening genuine applications and authorized a new cutoff.
2. If the bundle needs a full rollback, redeploy the last authorized JWT-enabled source and restore the matching prior static site release after authorization. Keep the additive migration, Drive root configuration and existing worker enabled. Neither rollback changes an approved child's status or moves an archive back.
3. For pending Drive synchronization, monitor the established child provisioning job and resolve the underlying Drive issue before retrying the same record. Keep all IDs, receipts and original targets. For permanent failure use the existing operational notice. The approval is already complete.
4. For a confirmation email with an unresolved provider receipt, use the saved approval reference to inspect Resend. Automatic sends retry within the provider’s idempotency window. After 23 hours the operator reconciles the receipt before any manual resend to avoid duplicate confirmation. [Resend idempotency window](https://resend.com/changelog/idempotency-keys)

## Acceptance and regression evidence

All functional approval tests ran against the real local Edge Function and migration with PGlite, and with Drive, Resend and Storage mocked. The browser used the locally built site. The six approval test groups covered these results.

| Area | Result |
| --- | --- |
| Notification | English button and plain-text link across five application languages, 30 Eastern calendar days, preserved PDFs and Master Child Record summary, archive and family recipient isolation, and token hash in storage. |
| Authorization | Invalid, expired, revoked and used links, cross-origin denial, manipulation rejection, required date and confirmation, throttling, denied anon/authenticated SQL access, and GET and preview behavior. Browser requests used only the two local origins. The token stayed out of URLs, referrers and application logs. |
| Director page | Desktop and mobile layouts, checkbox and date enabling, Cancel, pending synchronization confirmation, and cleared fragment. The page is outside the sitemap and has the staff-path security headers. |
| Enrollment | Future calendar date, one approval on concurrent HTTP requests, replay rejection, retained child/application links and audit evidence, historical-case reissue, refusal for stale former or already-active records, and independent sibling activation and dates. |
| Drive | On-demand Active Children folder, same child folder/category/shortcut IDs and target, no copies, temporary outage and retry, permanent failure notice, and verified recovery using the original IDs. A stale provisioning receipt remains pending until Drive confirms the parent. |
| Confirmation | Verified and pending Director messages, one provider receipt per approval across repeated sweeps, and independent approval and public supplemental flags. |

Regression runs verified the five-language dictionaries and backend parity, 36 core assertions, six Drive archive tests, four translation tests, eight supplemental backend checks, 14 sibling and enrollment groups, 209 R3/R4 acknowledgment and signature checks, and 97 administrator fillable-PDF checks. The sibling fixture now expects the accepted R4 evidence and verifies that Spanish parent answers render as fixed page content while the administrator field remains fillable. The PDF scripts ran with local Windows path adapters and reported font fallback warnings. Their assertions passed. Deno type checking and the local website build also passed.

The synthetic desktop, mobile, pending confirmation and Director email previews were captured under `artifacts/approval-acceptance` with the approval evidence logs. Recreate them with the local site build and `node enrollment/test/enrollment-approval-e2e.mjs` with the fixture dependencies available. The link in the exported email preview is redacted.

Remaining release decisions are migration, publication and enablement authorization, the Resend sending-domain check, and the timing of existing-child link issuance. Live Supabase, Resend and Google Drive approval traffic was outside the development test scope. Production remains on v44, public supplemental intake remains off, and both existing genuine children remain provisioned and Pending Enrollment.
