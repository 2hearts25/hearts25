# Portal and sibling enrollment consolidation closeout

December 1, 2026

This release preserves accepted Portal commit `e4e072984381078d5507cedf6dbae45eb4feaeb1`, accepted sibling commit `2d2a29665cbce64f63d78f8d6c8c1235ff6b001a`, the `bf24bad` consent lineage and committed follow-up `3ae613e`. It uses an independent worktree and branch. The accepted branches and existing worktrees remain available. No production mutation, migration, deployment, or push occurred.

## Handbook reconciliation and signed histories

| Location | Earlier wording | Approved H2H-01 v2.6 and correction |
|---|---|---|
| R3 contract responsibilities, fourth paragraph | “The Parent Handbook is not yet available. Handbook rules do not apply to you until Heart to Heart gives you the handbook.” | Cover p. 1 says “Effective upon approval and delivery.” The prospective R4 English paragraph is “The Parent Handbook becomes effective upon approval and delivery to the family.” Four matching interface editions await linguistic review. |
| Heart to Heart PDF, outstanding-document line | “Parent Handbook (coming soon — not yet issued)” | New records identify “Parent Handbook v2.6.” If pending, the PDF requests that it be provided. Existing unversioned render cases retain their historical wording. |
| Heart to Heart PDF, policy revision box | “Coming soon — no revision issued” | New records identify “H2H-01 v2.6 — effective upon approval and delivery” and include captured receipt evidence. |
| Director handoff | “Parent Handbook receipt (handbook coming soon)” | Follow-up explicitly asks staff to provide the applicable edition and record receipt. The Appendix C pending item has independent follow-up. |
| Per-child receipt | Unversioned received/pending flags with shared signer acknowledgment | Handbook p. 3 requires a separate child-specific enrollment record. Page 14 says “I acknowledge only the documents actually received, as checked below” and directs separate completion for each child. The new application has six edition-specific receipt choices and an independent Appendix C choice. |

Contract R4 uses the existing exact-contract-version check in the Edge Function. An old open form cannot sign R4 by retrying an R3 request. Reload the matching form and present its terms for review and signature. Prior signed evidence, previously generated PDF objects and frozen E1 files are unchanged. The historical canonical rendering fallback retains the old wording when it renders an older contract. For unsigned forms after release, pending receipts are permitted at submission. Staff must deliver missing required documents and record actual per-child completion before enrollment is finalized. Pending preserves the existing no-access path and does not create a receipt, contract acceptance, or a signature on an individual future transition plan.

## Document inventory and immutable receipts

The [full document inventory and application-to-policy matrix](PARENT_PORTAL_PUBLICATION_RECONCILIATION.md) lists the exact eleven production object paths, PDF hashes, printed IDs, revisions, effective dates or conditions, language, location and public classification. That inventory remains current except for the prospective receipt changes below. The attachment folder contains the addendum text only. Management still needs to provide the nine authoritative source PDFs or a readable approved source location. The public checks below establish production identity against previously observed public bytes. Independent source equivalence remains open.

| Document | Edition | Local release treatment |
|---|---|---|
| Parent Handbook, H2H-01 | v2.6, effective upon approval and delivery | Five portal and application editions, English download, pinned at SHA-256 `914707a33c1eb6c23999b86420ef6ddf28165c4ac73b82642dc079210b281157`. The original public object SHA-256 is `9187af4185baf9767c15492ffa3b4dabbb020fec36513aeb27d99f384ea0f0b3`. The local title and subject correction preserves page content. |
| Ohio Appendix C | 2026-07-01 | State-issued English copy and dedicated pending/received choice. |
| Community Resources, H2H-02 | v1.1, 2026-12-01 | English portal and pinned receipt edition. |
| Transition Into, H2H-03 | v1.1, 2026-12-01 | English portal and pinned receipt edition. Blank plan remains for actual transition. |
| Transition Within, H2H-04 | v1.2, 2026-12-01 | English portal and prospective pinned receipt edition. No requirement to sign a future transition plan. |
| Transition Out, H2H-05 | v1.1, 2026-12-01 | English portal and pinned receipt edition. |
| Withdrawal and Termination, H2H-07 | v1.2, 2026-12-01 | Verified public bytes retained. Portal and new acknowledgment activation held pending management decision. Existing v1.1 signing remains unchanged. |
| Individual Allergy Care Record, H2H-13 | v1.1, 2026-12-01 | Authorized blank English worksheet. Completed copies follow the private supporting-document path. |
| Family Allergy Guidance, H2H-13-F | v1.0, target 2026-12-01 | Public English family edition retained. No confirmed effective date entered. |
| Family Emergency Reunification, H2H-14-F | v1.0, target 2026-12-01 | Public English family guidance. Library South Branch remains primary. Horizon remains inactive. |

The six immutable document versions have paths, hashes and identifiers in `enrollment/agreements.mjs`. Builds fail if any pinned bytes differ. New admissions carry encrypted `FAMILY-DOCS-2026.12-R1` evidence in the existing application/append-only agreement path. Evidence captures the signer and signed text, document identifier and revision, English edition language, dated versions, and PDF SHA-256. The handbook's calendar date is unset because its text states the effectiveness condition. A confirmed receipt records the signing timestamp as acknowledgment time. A pending response records no acknowledgment time. All delivery timestamps remain unset because the system does not observe provider delivery. The application language is stored separately from the referenced English edition. Offline receipt is a parent attestation to the identified edition. The file hash identifies the reference copy and does not verify which offline bytes the family got.

For every new sibling application, the receipt choice, signer authority, signatures, health details, PDFs and administrative records remain child-specific. No family carryover covers the new receipt field. To change a document in a later release, add the new immutable asset and version, update the paired contract revision guard and preserve the old artifact and evidence.

Withdrawal remains held. The approved materials set a five-business-day period to request review and do not establish an administrator decision deadline or suspend a nonemergency termination on request. Obtain final wording and the prospective revision before activating any new acknowledgment. Also supply the approved Tuition & Fee Schedule, standalone developmental screening disclosure and parent-facing translated agreements appendix.

## Privacy, consent and confidential records

The consolidated policy uses `f4bc488` plus the approved emergency-email paragraph from `fe01e2d`, inherited through `3ae613e` across five languages. It explains default emergency email, the separate persistent opt-out and telephone alternatives. The working text continues to label the effective date as proposed. Management must provide the definitive English master, date, and approved translated editions. Confirm hosted security, records retention, backups and disclosures before making a finalized public statement. Terms files are unchanged.

The broader `bf24bad` migration sequence and the later local forward reconciliation in `3ae613e` both enter the new branch. `20261201225044_reconcile_consent_wording_forward.sql` addresses the three overlapping function definitions without editing prior migration files or existing consent history. Keep identifiers MEDIA-R2, COMMS-1.1, EM-1.1 and NL-1.1. Signed child authority uses the prospective R3 acknowledgment wording from the consent branch. A deployment still needs an actual migration-ledger compatibility check and a coordinated rollout of the matching form and function.

| Lifecycle surface | Verified in source or synthetic tests | Production evidence still needed |
|---|---|---|
| Application, signer, medical, custody, uploads and PDFs | AES-GCM sealing before persistence, private enrollment bucket configuration previously verified in production metadata, per-application and cross-family restrictions in local SQL, private resource handlers and staff authorization in source. | Confirm deployed versions, MFA and role settings, secret/key rotation and recovery, backup/restore protection and emergency staff access. |
| Drive and staff email | The function decrypts completed documents before handing PDFs to authorized Drive and email APIs over TLS. Mock archive files and Director attachments can be read as PDFs. They do not retain application-layer encryption. Provider mocks establish routing only. | Verify access, encryption at rest, mailbox/attachment policy, provider backups and retention before treating downstream records and attachments as appropriately protected. |
| Browser and server temporary data | Application and active sibling state are in browser memory and cleared after the approved 20-minute inactivity boundary. PDF rendering and transport use in-process plaintext bytes. | Confirm no production logging, filesystem copies, exports or downstream temporary retention expose family data. |
| Payment | Source separates optional raw card data into the restricted financial record with its own key. Agreements and PDFs use masked fields. Isolated access tests cover financial RPC restrictions. Integrated browser tests run with collection disabled. | Confirm enabled-card leak tests, processing authorization, actual production flags and key controls before enabling card collection. |

Both flagged objects still return HTTP 200. The earlier actual-content review found staff-only procedures and internal verification pages in the full allergy plan, and internal authorization in H2H-08. All downloaded bytes match the earlier review. The reason to restrict these two is their internal content. Approved blank forms remain public. Follow the [Storage dashboard procedure](PARENT_PORTAL_CORRECTIVE_RELEASE.md) for controlled archival/removal and signed-out verification. No public object was removed or replaced.

## Verification

- Static build generated 150 pages with the project's public anon key. Canonical enrollment 35/35, translation/Drive 7/7, five-language 475-key coverage and frontend/server parity passed. Local browser verified handbook and Appendix C downloads in five languages, 15 privacy viewports and 30 body/footer route checks, including RTL and canonical metadata. All 11 hosted objects anonymously downloaded with matching historical checksums. Source comparison remains blocked as noted above.
- Local forward consent reconciliation passed 14 checks, including historic evidence and grants preservation and reapplication. Local access control and intake limit suites passed, including cross-family and financial restrictions. No production security probes were performed.
- The synthetic signature fixture was restored from programmatically drawn geometric strokes. The legacy function and standalone PDF runners still use Linux paths for Deno, PostgreSQL and/or PDF tooling. The Windows sibling harness replaces those paths for the integrated browser, SQL, PDF and mock-provider tests. It does not establish production provider enforcement.
- All ten final integrated sibling acceptance groups passed. The run checked encrypted child-specific receipts and timestamps, stale media rejection, signed authority, sealed stored PDF bytes, R4 and handbook edition text, absence of the obsolete new-record PDF label, per-child PDF text separation, and per-child Drive and email routing.
- Independent linguistic approval is outstanding for the new sibling and receipt strings and the R4 contract sentence. No production push or deployment occurred. Build artifacts are release candidates subject to legal, source-document and provider-security gates.
