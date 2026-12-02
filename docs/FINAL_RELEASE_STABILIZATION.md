# Heart to Heart final release stabilization

December 1, 2026

**Release decision: BLOCKED for production publication.** The local release candidate preserves the accepted Portal and enrollment implementation. The nine original family PDFs, definitive privacy approval, downstream record-protection evidence, hosted migration rehearsal and deployment authorization remain open. Netlify credit replenishment is a separate management prerequisite.

- Accepted starting commit: `eeeef9054cd466cfb5978f184a9f2bf14cc508e1`.
- Branch: `release/portal-sibling-acceptance-2026-12-01`.
- Isolated Terms commit: `f210a63f0a22284317114d2bff7be87030b8e368`. It changes exactly `terms/es.md`, `terms/fr.md`, `terms/ar.md` and `terms/sw.md`.
- No website deployment, booking, production migration, Storage write, credit purchase or push occurred.

## Acceptance inventory

Local PASS includes the prior accepted synthetic tests where executable code and fixtures remain unchanged. Production PASS is limited to the stated read-only observation. DEFERRED denotes an intentionally unexecuted hosted verification.

| Item | Local | Production |
|---|---|---|
| Terms of Service, five languages | PASS. Four source-copy updates and unchanged English. | DEFERRED. Final copy has not been published. |
| Privacy Policy, five languages | PASS for rendering and existing links. BLOCKED for final legal text/date. | BLOCKED for final approval and release. |
| Website Accessibility, five languages | PASS for accepted copy and targeted rendering/navigation. | DEFERRED. Hosted pages not retested. |
| Nondiscrimination, five languages | PASS for accepted copy and targeted rendering/navigation. | DEFERRED. Hosted pages not retested. |
| Cal.com Director scheduling | PASS on homepage, Contact and Virtual Tour in five languages. | PASS for public Cal.com event availability. Completion of a booking DEFERRED. |
| Parent Portal document library | PASS for existing catalog and pinned local downloads. | PASS for previously verified public objects. BLOCKED for independent comparison against the nine originals. |
| Parent Handbook v2.6 | PASS. Approved locally active asset. | PASS for earlier Supabase download of v2.6 body. Website metadata-corrected publication DEFERRED. |
| Active handbook acknowledgment | PASS through R4, with separate parent-reported receipt and pending paths. | DEFERRED. |
| Updated contract and document receipts | PASS for R4 and FAMILY-DOCS-2026.12-R1. | DEFERRED. |
| Multi-child registration | PASS with synthetic siblings. | DEFERRED. |
| Independent child signatures and authorizations | PASS with synthetic signed evidence. | DEFERRED. |
| English and dual-language PDFs | PASS with extracted generated synthetic PDFs. | DEFERRED. |
| Google Cloud Translation | PASS for isolated adapter and local fallback checks. | DEFERRED. Live provider configuration and behavior unverified for this candidate. |
| Google Drive archival | PASS for per-child archive routing in mocks. | BLOCKED for downstream privacy and encryption sign-off. |
| Enrollment email delivery | PASS with isolated family and Director provider mocks. | BLOCKED for attachment-protection sign-off. |
| Completed-document encryption | PASS for application-level encryption and local private-access test. | PASS for previously verified private bucket configuration. BLOCKED for full key, provider, backup and access-control sign-off. |
| Twenty-minute inactivity timeout | PASS with synthetic expiry and session restart. | DEFERRED. |
| Payment card collection disabled | PASS for default-off and database flag plus separate-key guard. | PASS. Hosted flag false and public enrollment availability endpoint returned HTTP 200 with enabled false. |

## Policies and scheduling

Accessibility and Nondiscrimination match the corresponding policy keys in later accepted commit `88f9f0c` across all ten editions. The earlier `066968e` copies were already carried forward with accepted localization and canonical-domain corrections. The displayed original dates remain effective December 1, 2026 and last updated November 24, 2026. No policy copy was restored from a superseded release. Checks covered headings, localized routes and footer links, language switching, Arabic RTL, contact email and telephone, relay 711, and external complaint links where applicable. This is targeted website verification. A comprehensive WCAG or legal assessment remains outside this verification.

The Cal.com CTA retains the URL and locale labels from `88f9f0c`. A live read returned HTTP 200 and the event title “Chat with the Director | Heart 2 Heart | Cal.com.” The homepage, contact and virtual tour use a standard external link with a localized accessible name and new-tab behavior. No Cal.com iframe or tracking script was found in those pages. [Director booking destination](https://cal.com/heart-2-heart-36263c/30min).

The four supplied translated Terms were copied without wording edits. Spanish is the marked publication section of the DOCX, which contained no insertions, deletions, tracked moves or comment parts. The embedded English reference matches the existing English master after title placement, approval label and formatting normalization. French, Arabic and Swahili kept substantive Markdown text. Formatting promoted titles, marked the seven acceptable-use items, preserved contact line breaks and gave existing Privacy Policy and Google policy references their working links. All four match source text after formatting normalization. Each contains the introduction, 19 numbered sections, seven §12 provisions, 911 and contact information, Google and Limited Use disclosures, and proposed December 1, 2026 date wording. No unresolved material discrepancy was identified in these targeted checks. Current terms do not expressly address sibling enrollment or the 20-minute timeout. No approved Terms amendment adding either provision was identified. English remains byte-identical with SHA-256 `790145df5e61848809985646bda48dea8c89101fba4bd87a08000d824c545aff`. No unrelated localization file changed in the Terms commit.

| Locale | Exact object in Terms bucket | SHA-256 | Result |
|---|---|---|---|
| ES | [Spanish terms.docx](https://zebeclcvrdmisnxkwode.supabase.co/storage/v1/object/public/Terms/Spanish%20terms.docx) | `16881f3c7d17aaa3aa0971f1f52ce9b6280d33672763578feeca9adc6117ed34` | PASS |
| FR | [French terms.md](https://zebeclcvrdmisnxkwode.supabase.co/storage/v1/object/public/Terms/French%20terms.md) | `0455998f22b655a05e515bf164c53a05a6ef3975d88bd909e7b35b52dc067ca4` | PASS |
| AR | [Arabic terms.md](https://zebeclcvrdmisnxkwode.supabase.co/storage/v1/object/public/Terms/Arabic%20terms.md) | `f69ee7a671d297367bc6877fa5a0834e303cb2e892d1e0c01eedf45a805623ee` | PASS |
| SW | [Swahili terms.md](https://zebeclcvrdmisnxkwode.supabase.co/storage/v1/object/public/Terms/Swahili%20terms.md) | `fed9652197751981c8db041815112bca58f14f3c527a02e1ab95565a5493fd19` | PASS. Bucket inventory shows no space after the period. |

## Family documents and Privacy Policy decisions

The instructions refer to a nine-PDF ZIP and checksums, but both attachment folders contain only instruction text. No matching original-document ZIP was found in the workspace inventory. Independent original/production/pinned checksum comparison is BLOCKED. The [published inventory](PARENT_PORTAL_PUBLICATION_RECONCILIATION.md) and [consolidation closeout](PORTAL_SIBLING_CONSOLIDATION_CLOSEOUT.md) carry the exact paths, page/content observations, statuses and previous production SHA-256 checks. The pinned receipt build enforces the six recorded checksums. For H2H-01, public object SHA-256 is `9187af4185baf9767c15492ffa3b4dabbb020fec36513aeb27d99f384ea0f0b3`. The metadata-corrected publication SHA-256 is `914707a33c1eb6c23999b86420ef6ddf28165c4ac73b82642dc079210b281157`. The prior equivalence check matched the text and decoded content streams on all 14 pages. No document was changed in stabilization.

Provide the final Tuition & Fee Schedule with approved rates and applicability, the approved developmental screening disclosure with actual screening and reporting arrangements, and the approved parent-facing translated agreements appendix with editions and effective date. Approve the Withdrawal and Termination review decision timeline and whether timely review stays the proposed action before activating a revised acknowledgment. Keep the secondary reunification location inactive pending confirmation. Preserve pending receipt options.

Privacy remains at `f4bc488` plus the approved emergency-email paragraph. Supply the definitive wording, public revision and effective date. Confirm how the final text distinguishes public blank documents and completed private records, application encryption and downstream decrypted copies, authentication and staff access, Google Cloud Translation and Drive, email delivery, analytics and Do Not Track, access/deletion requests, retention, and backups. No translation or policy rewrite was performed. Independent review of the new sibling and receipt strings remains open.

## Confidential record controls and card handling

Source and isolated tests show application AES-GCM encryption for submitted records, signatures, agreement evidence, uploads and generated Supabase PDF objects. Production bucket metadata previously confirmed both enrollment buckets private. The local access suite rejects cross-family operations and restricts financial RPCs. Staff access is code-gated by the Auth allowlist and an optional MFA requirement. Hosted staff document access currently reads false. Production Auth/MFA enrollment, secret/key rotation and recoverability, provider backups, log redaction, exports, temporary storage and restore permissions remain unverified. No secrets or actual records were retrieved. The 20-minute application reset is independent of Auth session duration.

Drive and Director email APIs receive decrypted PDF bytes over TLS. Plaintext PDF content is available to the delivery providers and authorised recipients, and the copies do not carry the application's AES-GCM protection. Local mocks establish routing and can read the PDF attachments. Production Drive folders, mailbox ACLs, provider encryption at rest, backup encryption, temporary-file policy and retention evidence were unavailable. The current evidence cannot establish compliance with management's requirement that completed documents remain private and encrypted throughout the lifecycle. Confirm whether provider-managed encryption and approved recipient access satisfy the requirement. If application-controlled protection is required beyond Supabase, the current transfer paths do not meet it. Bring the documented deficiency to management before altering the delivery architecture.

The previously inspected full allergy plan has staff-only procedures and internal verification pages. Translated Agreements Approval contains internal authorization. Recommend verified controlled archival and removal through the [existing Storage procedure](PARENT_PORTAL_CORRECTIVE_RELEASE.md). Approved blank forms and family policy PDFs remain appropriate for anonymous downloads. No removal took place.

Financial collection was verified off via the hosted flag and its read-only availability endpoint. The release retains the default-off and independent-key guard. Keep the hosted flag off and do not provision the dedicated key as part of release. Before any future activation, separately approve payment obligations and handling, verify access and retention, and test that raw values cannot leak through browser retries, logs, email, PDF exports, APIs, restores or archives. No real payment data was used.

## Hosted ledger, coordinated rollout and recovery

The read-only ledger shows 22 migrations. Hosted timestamps differ from local filenames for the enrollment completion, financial finalize, staff packet, communications, translation and Drive packages. Last hosted entry is `20261201153205 nonblocking_translation_delivery`. Hosted `20261201153142 admin_consent_wording_versions` is recorded. The hosted ledger has no `consent_wording_identifiers` or `reconcile_consent_wording_forward` entry. Read-only function inspection found the hosted channel routine uses a hard-coded COMMS-1.1 identifier, and the inspected consent functions do not call the shared wording helper.

1. Before authorization, match already applied migrations by name and definition, not timestamp alone. Export a protected schema snapshot and ledger, verify backup/recovery, and capture the current function versions, site build and flag states. Do not replay applied DDL through a blanket database push.
2. In a disposable hosted-state replica, add the preferred broader consent wording migration equivalent first, including the shared helper and verified-link, provider and unsubscribe paths. Apply the tested forward reconciliation second to resolve the three overlapping routines. If hosted ledger order requires monotonic versions, prepare newly timestamped equivalents for review while preserving historical local migration files. Check privileges, append-only evidence, old consent identifiers, and idempotency. Confirm exact rollout SQL with management before any hosted write.
3. In an isolated environment release the matching R4 submit-enrollment function and static site together, with payment collection disabled. Verify required document choices, independent sibling submissions, authorization denials, translations, delivery and child-record protection using synthetic records. Approve hosted use only after verifying provider security and independent linguistic review.
4. After separate authorization and replenished credits, coordinate the matching function/site release in a controlled change window. Use the approved migration order and observe safe health checks and rollbacks. Restore the previous compatible function and static ZIP together if needed. Preserve new signed evidence and confirmed receipts, and retain forward-only SQL or reviewed compatibility fixes instead of undoing historical records. Full database restore is a management decision and requires testing and reconciliation of intervening applications.
5. Netlify trigger settings and webhook behavior remain unverified. Repository markers do not authoritatively exclude production, branch and preview builds. No push or deploy is authorized until deployment and trigger risk are separately resolved.

## Regression evidence

The final build generated 150 pages. Canonical enrollment passed 35 checks and frontend/backend parity passed. The previously accepted candidate passed seven translation/Drive checks, ten sibling/browser/PDF groups, 14 consent migration checks and local access-control/intake suites. Executable enrollment, SQL, encryption and portal code did not change in stabilization. No repeat of the inherited Linux-only runners was needed. Source-to-copy checks passed for all four updated Terms. The release browser check covered 40 policy width and RTL checks, five-language alternate routes and 30 Director keyboard and new-tab checks. No production records or booking submissions were used.
