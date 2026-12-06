# Targeted maintenance release — Parent Portal forms, DCY 01236, duplicate uploads (2026-12-06)

**Status (2026-12-06):** The Google Drive backend remediation is complete. Both genuine Master Child Records are provisioned. Master child record registration and provisioning are enabled, and public supplemental intake is disabled. See §12 for the production handoff and rollback. The Parent Portal website release remains pending.

Baseline: `release/authorized-pickup-2026-12-04` @ `fcdac33` (newest production-aligned line; production deploy `6b10e31d…` serves `62e5e52`, which is its ancestor).
Branch: `maint/parent-portal-2026-12-06`. All commits carry `[skip netlify]`.

## 1. Corrections implemented

| Item | Result |
| --- | --- |
| §2 Duplicate upload (audit D-02) | Root cause: the server correctly answered an identical file with the existing id and `duplicate: true`, but the browser added a second "Uploaded" row with the same id; removing either row deleted the shared file and dropped it from review. Fix (`public/assets/enrollment/app.js`): the duplicate response keeps the existing row, adds no row and shows "already uploaded" (5 languages, `upDuplicate`). A file is only released on the server when no visible row still refers to it; a new upload waits for in-flight removals. Server duplicate detection unchanged. |
| §3 Spanish mixed-script rendering | **Not reproduced — open.** No defect evidence was found in the repo, H2H project docs, the Dec 4 audit or past chats. Scans of the live and built Spanish pages, the Spanish i18n bundle, the nine Spanish Parent Portal PDFs and Spanish PDFs rendered with Arabic names and mixed Arabic/Spanish answers showed no stray script, missing glyph or direction fault. No speculative change was made. Needs the original screenshot/URL/reference. |
| §4 DCY 01217 | Director outstanding list now asks for "Health care plan and medication permission (DCY 01236) or other written documentation permitted by Ohio rules". The website already used DCY 01236 for upload labels. Field mapping regenerated. Kept on purpose: the frozen 1.2.0 renderer (`v120/`, regenerates historical records only) and the field name of the state-issued Spanish DCY 01234-SPA (Rev. 7/2025) AcroForm, whose printed state wording cannot be edited. No historical record was modified. |
| §5 Medication clarification | Approved English and Spanish text verbatim; French, Arabic and Swahili localized. Shown on the DCY 01236 card, the DCY 01236 and H2H-13 online forms, the confirmation screen and the parent confirmation email. |
| §6 Official forms | DCY 01236: TL 48 pages 146–149 confirmed; the management-supplied file `DCY 01236 Health Care Plan Rev 2026-07` is page-for-page pixel-identical to my extraction and is used as the canonical file (4 pages, footers "DCY 01236 (Rev. 7/2026) Page n of 4", no form fields). DCY 01299: official standalone PDF used unaltered (2 pages, "DCY 01299 (Rev. 7/2026) Page n of 2"; text matches TL 48 pp. 150–151). Checksums below. |
| §7–8 DCY 01236 card and online form | New "Health and Medication Forms" category: title, "DCY 01236 — Revised July 2026", description, View/Download PDF, Complete Online, Upload Completed Form, in 5 languages. Online form covers every parent-completable field and condition (no-condition skip, clinician documentation substitute, up to 3 conditions and 3 medications, original-container exception, actions if unavailable, weight, permission dates, parent attestations unchecked by default). Clinician, certified trainer and program-staff sections are shown as outstanding and are never accepted from the website; the completed PDF prints them open with blank signature lines plus the page-4 administration log. Submissions are "received — pending center review", never an approval. |
| §9 All parent-completable portal documents | See the acceptance matrix (§3 below). 8 electronic forms. |
| §10–12 Shared ingestion | One endpoint `submit-enrollment/supplemental/submit` reusing the existing validation style, AES-256-GCM sealing, private storage, upload sessions, PDF fonts, translation adapter, Drive reservations, Resend and sweep. No new provider or service. |
| §13 DCY 01299 | The website has no incident-report reference or file (checked source and all 155 built pages), so nothing was obsolete or replaced. It stays a staff form and is not offered to parents. The current file is delivered as a release artifact. |

## 2. Files changed

- `public/assets/enrollment/app.js`, `enrollment/i18n/add-130/{en,es,fr,ar,sw}.mjs` — D-02.
- `enrollment/supplemental-forms.mjs` (definitions, 5-language labels, validation, outstanding items), `enrollment/supplemental-pdf.mjs` (completed record), `public/assets/enrollment/supplemental.js` (browser form) — synced into the function by `tools/sync-enrollment-function.mjs`.
- `supabase/functions/submit-enrollment/supplemental.ts` (submit, routing, PDF, Drive, Resend, retries); `index.ts` (route, flag, sweep hook, wiring, DCY 01236 outstanding text).
- `supabase/migrations/20261206150000_supplemental_submissions.sql` (table, RLS, service-role RPCs, `supplemental_submissions` flag **off**).
- `build.mjs`, `enrollment/document-links.json`, `public/assets/site.css`, `public/assets/enrollment/app.css`, `public/_headers`, `public/robots.txt` — portal actions, `/parent-portal/forms/` page (no-store, noindex, no analytics).
- `public/assets/documents/DCY_01236_Rev_2026-07.pdf`; `docs/release-2026-12-06/` (both official PDFs + `SHA256SUMS`).
- Tests: `enrollment/test/supplemental-e2e.mjs`, `enrollment/test/supplemental-pdf.test.mjs`; D-02 regression added to `enrollment/test/sibling-e2e.mjs`.

## 3. Parent Portal document inventory and acceptance matrix

| # | Document (portal) | Classification | Electronic submission | Languages | Test evidence |
| --- | --- | --- | --- | --- | --- |
| 1 | DCY 01236 Health Care Plan & Medication Authorization (new) | Mixed — parent + clinician/trainer/staff | `dcy-01236` online + upload | 5 | E2E API (matched folder, clinician upload, retries) + browser es |
| 2 | H2H-01 Parent Handbook | Mixed — informational, with a parent acknowledgment form (§11) + administrator verification | `parent-handbook-acknowledgment` online + upload (handbook's own wording, no box preselected) | 5 | Browser es; no preselection check |
| 3 | Ohio Licensing Appendix C | Informational (receipt recorded through the handbook acknowledgment) | Download only | — | Card unchanged |
| 4 | H2H-07 Withdrawal and Termination | Informational policy that requires two written parent submissions | `withdrawal-notice` (last day, contact method) and `review-request` (within 5 business days), online + upload | 5 | Browser fr, sw; API fr (reconcile route) |
| 5 | Family Allergy Guidance | Informational | Download only | — | Card unchanged |
| 6 | Family Emergency Reunification / H2H-14-F | Informational | Download only | — | Card unchanged |
| 7 | H2H-13 Individual Allergy Care Record | Mixed — parent + administrator/staff | `individual-allergy-care-record` online + upload | 5 | Browser en (online), es (upload + duplicate) |
| 8 | Community Resources | Informational | Download only | — | Card unchanged |
| 9 | H2H-05 Transition Into Center | Mixed — family notes + teacher/administrator | `transition-into-center` online + upload | 5 | Browser fr |
| 10 | H2H-05 Transition Within Center | Mixed — family input + staff plan/signatures | `transition-within-center` online + upload | 5 | Browser sw; API sw (Drive outage retry) |
| 11 | H2H-05 Transition Out of Center | Mixed — family notes + center | `transition-out-of-center` online + upload | 5 | Browser ar (phone, RTL, drawn signature); API en (RECONCILE route) |
| — | DCY 01299 Incident/Injury Report | Staff-only (not in the portal) | Not offered to parents | — | Release artifact only |

Every document with a parent signature, acknowledgment, permission, request or completed form has an electronic form; no applicable document was omitted. Not created (no existing approved source document in the portal): emergency-contact update form, standalone allergy action plan, tuition schedule acknowledgment.

## 4. Google Drive routing (superseded by §10 — master child records)

- **Verified** — the parent's enrollment reference decrypts to an application with the same date of birth and the same child name, and that application is linked to a master child record → the PDF and attachments go straight into that record's category folder (§10). Name alone is never used.
- **Unverified, missing or conflicting identity** → `Supplemental Records - Confidential/<YYYY>/<Month>` (Eastern Time; top level of the archive account's Drive), filename prefixed `RECONCILE - `, Director emailed. After the Director confirms the child, the admin action `supplemental-file` **moves** the same files (no copy) into the record and logs who reconciled it.
- Retries reuse reserved Drive file IDs, so an interrupted upload never makes a second copy. Folder IDs and match results are never returned to the browser.

## 5. Email

Director (existing recipients, BCC unchanged): subject `Parent Portal form received — <code> — <number>`; body has form, number, Eastern time, status, child initials, verification of the reference, parent name/relationship/email/phone, language, file count, Drive filing result and outstanding items — no diagnosis or medication. The PDF and uploads are attached (existing approved mechanism, 16 MB budget, overflow listed). The email waits for the Drive result and says "NOT yet filed — retrying" if Drive is still failing after two attempts. Parent: confirmation in the parent's language with the number and "received and pending center review" (plus the medication sentence for health forms), no answers or attachments. Resend idempotency keys are derived from the submission number.

## 6. Targeted acceptance results (synthetic data, local only)

| Suite | Result |
| --- | --- |
| `supplemental-e2e.mjs` (real Edge Function under Deno, real migrations in PGlite, mocked Resend/Drive/Storage, built site in Chrome) | **13/13 PASS** |
| `supplemental-pdf.test.mjs` (8 forms × 5 languages × online/upload, mixed scripts, no missing glyphs, forged staff/clinician fields refused) | **80/80 PASS** |
| `sibling-e2e.mjs` (enrollment, sibling, uploads, PDFs, Drive, parent access) incl. new D-02 check and master child records | **14/14 PASS**; the D-02 check fails against the pre-fix `app.js` (control run) |
| `check-i18n`, `core.test` (36), `dcy-01234-spa`, `check-server-parity`, `translation.test`, `drive-archive.test` (6) | PASS |
| `pdf-coverage.mjs`, `dcy-01234.mjs` | Fail identically on the untouched baseline (inherited, environment page-count/font) |
| `e2e-v130.mjs` | Fails at test 10 (`409 !== 422`) identically on the untouched baseline (inherited legacy fixture) |
| `deno check index.ts` | PASS |

Acceptance items 1–18: 1, 2, 4 (PDF text), 5–11, 12, 13, 14 (mocked Resend), 15, 16, 17, 18 verified locally; 3 not reproduced (open). Live verification against production Drive/Resend was not performed (not authorized).

## 7. Production changes required (when authorized)

1. Apply `20261206150000_supplemental_submissions.sql` (additive; flag created **off**).
2. Deploy `submit-enrollment` with JWT verification on (existing secrets; no new secret).
3. Publish the static build (adds `/parent-portal/forms/`, the DCY 01236 card/PDF, D-02 fix). Netlify `_headers`/`robots.txt` updated.
4. Smoke-test with a synthetic record and a test recipient, then set `supplemental_submissions = true`. Until then the portal buttons open a form whose submission answers "unavailable"; consider publishing the static build only together with the flag.

**Rollback:** set the flag off (stops intake immediately; queued submissions stay encrypted); republish Netlify deploy `6b10e31d7f1470a59edb38df`; redeploy the previous function source. The migration is additive and is retained.

## 8. Open items

- Spanish mixed-script defect: evidence needed (§1).
- Native-speaker review of new French, Arabic and Swahili strings and the new Spanish UI strings (H2H-01/05/07/13 field labels follow the approved editions; DCY 01236 labels are completion guidance only, marked as unofficial).
- Pre-existing, not in scope: Spanish/other handbook card metadata shows v2.6 while the edition is v2.7 (audit D-01).
- Retention for supplemental records follows the existing enrollment retention policy (no new repository); confirm the 12-month / 1-year schedules are configured in the existing process.

## 9. Production backend status — superseded by §11

## 10. Confidential master child records — original design (2026-12-06, 15:40 ET)

See §12 for the current root configuration and on-demand folder behavior.
**Drive structure** (root `1VbODS5CPxQhHqgi_2zR6JuQ1I2bdfFK0`, management-created, owner-only):

```
Child Records - Confidential/
  Pending Enrollment/ | Active Children/ | Former Children/
    <Last>, <First> - H2H-C-XXXXXXXX/
      01 - Enrollment Documents        ← Drive shortcut(s) "Original enrollment record - <reference>" → original enrollment folder
      02 - Health & Medication         ← DCY 01236, Individual Allergy Care Record
      03 - Permissions & Authorizations← Parent Handbook acknowledgment
      04 - Development & Transitions   ← H2H transition forms (into / within / out of center)
      05 - Incident & Injury Reports
      06 - Parent Correspondence
      07 - Supplemental Documents      ← any parent form without a specific category
      08 - Withdrawal & Termination    ← withdrawal notice, review request
  Synthetic Tests/  (same layout; synthetic records only)
```

**Identity.** Child ID `H2H-C-` + 8 hex, never reused or changed. A child is matched by a keyed HMAC of normalized first name, last name (case, spaces, hyphens and apostrophes ignored) and exact date of birth. One match → reuse the record (returning child: a second enrollment shortcut is added); siblings and children who share a name but not a birth date get their own records; more than one possible match, or missing identity data → **no record**, the Director is emailed to decide (`child_record_exceptions`). Synthetic applications (child first or last name beginning `ZZTEST`) can only create records in `Synthetic Tests`; a synthetic submission can never be filed into a genuine record.

**New enrollments.** Every accepted genuine application submitted after the `child_records` flag is turned on gets or reuses a record in **Pending Enrollment** automatically (at submit time, with the 10-minute sweep as the safety net). An application never makes a child Active. The existing Director enrollment email carries a `Master child record` line (ID, status, Drive folder state). Drive problems never block or lose an enrollment: provisioning retries with back-off (2 min → 12 h, 12 attempts) and emails the Director if it still fails. Applications submitted before the flag time are not linked (they are test records) — except Love, Elle'Grace, registered explicitly (below). Original enrollment folders and PDFs are never moved, copied, renamed or re-shared; only a shortcut is added.

**Staff procedure — status change** (same child ID, same folder; the folder is moved between status folders):
- Director confirms enrollment: `select public.child_record_set_status_p1('H2H-C-XXXXXXXX','active','director:<name>');`
- Child leaves: same call with `'former'`. Or the admin action `child-record-status` (`{action, childId, status, actor}`).
- Ambiguous match email → link explicitly with admin action `child-record-register` (`{reference, status, actor}`); misfiled supplemental → `supplemental-file` (`{reference, childId, actor}`).

**Folder names (management convention, 15:50 ET; renamed by management 16:16 ET).** Approved names: `Enrollment Records - Confidential` (ID `1kLTJjKVKnAUxdUF6Bu4cTq8H187u5O-M`), `Child Records - Confidential` (ID `1VbODS5CPxQhHqgi_2zR6JuQ1I2bdfFK0`), `Supplemental Records - Confidential` and `Supplemental Records - Confidential (SYNTHETIC TESTS)` (not yet created; created on first use with the new names). The code identifies each root by **ID** and accepts the approved name and, during the switchover, the previous name. The folders are renamed in place in the Drive web UI by the owner (the Drive connector is refused: `canEdit: false`), which keeps IDs, contents, shortcuts and sharing. **Order matters:** the live v39 function checks the exact old name `Confidential Enrollment Records`; rename only after the new function version is live, or enrollment archiving pauses until it is.

**Database requirement (documented before applying).** Migration `20261206220000_child_records.sql` (additive; no existing row is changed):
- Why: Drive cannot safely hold the child↔folder association. The stable child ID, its Drive folder ID, the keyed match value, the application links, retry state and Director exceptions must survive retries and concurrent sweeps — the same pattern as the existing `enrollment_drive_items` reservations.
- Adds tables `child_records`, `child_record_applications`, `child_record_exceptions` (RLS on, service role only, no PII in clear — names stay inside the encrypted application payload); flag `child_records` (OFF); columns `child_record`, `filed_category`, `reconciled_by/at` on `supplemental_submissions` and routes `child_record`/`reconciled`; service-role RPCs `child_record_*_p1` with an advisory lock so two sweeps can never create two records for one child.
- Rollback: flag OFF stops all linking; tables are left in place.

**Go-live steps (done 2026-12-06, see §11):** (1) apply the migration; (2) deploy `submit-enrollment` v40 pinned to the release commit, JWT on; (3) `child_record_register_p1('H2H-20261204-5E4C1FEB','pending_enrollment',false,'management-2026-12-06')` — Love, Elle'Grace, Pending Enrollment, shortcut to her enrollment folder `1Fm84yUNF3s8g7q2oRu9AShiwcvQ4XA8d`; (4) turn `child_records` ON; (5) verify in Drive; (6) management renames the two root folders.

**Original authorization issue.** The archive credential is a `drive.file` grant. The original manually created Child Records root returned 404 to the website. See §12 for the application-created replacement.

**Local acceptance (synthetic data, mocked Drive/Resend):** `supplemental-e2e.mjs` 13/13 (single child, repeat enrollment reuse + second shortcut, siblings, same name/different DOB, synthetic isolation, 8 categories, shortcut targets, no PDF duplication, Drive outage → retry → recovery, idempotent re-runs, Pending → Active move with same ID, filing into 02/04/08, retries without duplicates, Director email fields, RECONCILE for wrong DOB / missing reference / another child's reference, move-not-copy reconciliation, restricted test path); `sibling-e2e.mjs` 14/14 (every website enrollment incl. siblings and twins gets its own record, shortcut and email line — run with the old folder names, proving the switchover); `drive-archive.test` 6/6 (approved and previous root names accepted for the same ID, any other name refused); `supplemental-pdf` 80/80; `deno check` PASS.

## 11. Codex handoff — production implementation (2026-12-06, 15:57–16:25 ET authorizations)

### 11.1 Production evidence

| Item | Evidence |
| --- | --- |
| Baseline | v39 = stub pinned to `0e00d93`; migrations through `20261206202639_supplemental_submissions`; 36 applications, 203 Drive reservations; 0 supplemental rows |
| Migration | `child_records` applied, version **`20261206205901`** (repo file `20261206220000_child_records.sql`, sha256 `56ff2149…6fdde`). Additive: 3 tables (RLS on; grants only `service_role`/`postgres`), 4 nullable columns, route check widened (0 rows existed), 11 RPCs with fixed `search_path`, execute granted only to `service_role` |
| Edge Function | v40 (20:59:27 UTC, pinned `e1c6dd4`) → **v41** (21:20 UTC, pinned **`8889110`**, JWT on). Raw GitHub files verified byte-identical to the commit before each deploy |
| Smoke (v41) | GET 405 · no JWT 401 · foreign origin 403 · public supplemental 503 (flag off) · old test header with the real token 503 · old `/supplemental/test-file` falls through to enrollment intake (409) · admin without secret 401 · stale intake 409 · financial status 200 |
| Enrollment continuity | `H2H-20261206-0C98DA43` (submitted 20:55 UTC during the transition) archived by the first v40 sweep at 21:00: child folder `1p3Xtsur…` + both PDFs, private, owner-only; staff notice Resend `01a24d24-…` **delivered**; family and access emails delivered. No archive failures recorded |
| Folder names | Read back from Drive after management's rename: `1kLTJjKVKnAUxdUF6Bu4cTq8H187u5O-M` = **Enrollment Records - Confidential**; `1VbODS5CPxQhHqgi_2zR6JuQ1I2bdfFK0` = **Child Records - Confidential**; both PRIVATE, owner tohearts25@gmail.com, IDs unchanged. `Supplemental Records - Confidential` is created on first unmatched submission (none yet). Code verifies roots by ID and accepts the approved name and the previous name |
| Genuine applicants | All 36 applications are archived. Classified by Drive folder name/location (not by date): genuine = **Love, Elle'Grace** (`H2H-20261204-5E4C1FEB`) and **Love, Mason** (`H2H-20261206-0C98DA43`); the rest carry test names (ZZTEST, SmokeTest, QA-…, Synthetic…), including `Gold, Morgan` (`H2H-20261124-D061E293`) and `Smith, Justin` (`H2H-20261124-86AC81A9`), confirmed as test applications by management (16:25 ET). No genuine applicant is omitted |
| Master records | Created 21:20:35 UTC in one transaction with the flag: Elle'Grace **`H2H-C-320FB499`**, Mason **`H2H-C-F796369F`**, both Pending Enrollment, approved by `management-2026-12-06`; separate records (siblings). See §12 for their completed Drive provisioning. |
| Automatic creation | Flag `child_records` = ON since 2026-12-06 21:20:35 UTC (start time for automatic linking). No application arrived between Mason's and the flag time |
| Supplemental | Flag `supplemental_submissions` = OFF until the Parent Portal website release is published. When on, verified submissions file into the child's category folder; unmatched ones into `Supplemental Records - Confidential/YYYY/Month` (RECONCILE) |
| Test mechanism | Removed in v41 (`x-h2h-supplemental-test`, `H2H_SUPPLEMENTAL_TEST_TOKEN`/`_RECIPIENTS`, `/supplemental/test-file`). The secret was never saved in Supabase (probe at 21:04 UTC). Local token copy destroyed. Three synthetic child records created during the brief live check (no Drive folders, no reservations) were deleted |
| Live Resend for supplemental forms | Not exercised: synthetic testing was closed by management before the test secret existed. Verified locally with mocked Resend (§6, §10) and by production enrollment notices above |

### 11.2 Known issue — folder access (blocking Drive provisioning only)
The archive credential is a `drive.file` grant; production provisioning returned `Drive request failed (404)` for `Child Records - Confidential` because the folder was created by hand. Enrollment archiving is unaffected. Records retry automatically (2 min → 12 h back-off, 12 attempts, then a Director notice).

### 11.3 Root authorization

The website's existing OAuth integration created and verified the replacement root described in §12.

### 11.4 Historical rollback for the original rollout

See §12 for the current procedure.
- Stop automatic records: `update website_private.feature_flags set enabled=false where key='child_records';` (records and Drive folders stay).
- Function: redeploy the stub pinned to `e1c6dd4` (v40). **Do not** redeploy `0e00d93` (v39) or `fcdac33` (v38) while the enrollment folder is named `Enrollment Records - Confidential`: they require the old name and archiving would pause. If a pre-v40 rollback is ever needed, rename the folder back to `Confidential Enrollment Records` first.
- Migrations are additive and stay.

### 11.5 Staff procedure
See §10 (status changes with `child_record_set_status_p1`, same ID and folder; ambiguous matches by Director via the admin actions).

## 12. Google Drive remediation handoff (2026-12-06)

**Production.** `submit-enrollment` v44 runs commit `d8635c9e2ece83b3128ede7a4ec539d8c881b4bb` with JWT verification enabled. The Drive repair is on `maint/google-drive-child-records-2026-12-06`, based on the v41 production line. The accepted DCY 01234 signature work remains on its separate branch at `e127872`. This remediation used the existing services and required no migration or Netlify release.

- The website's existing Drive OAuth credential verified the enrollment archive and received 404 for the former Child Records root. It created and verified the owner-only replacement in My Drive. Supabase `H2H_CHILD_RECORDS_ROOT_ID` is set to that verified ID. The center's restricted operations handoff records the folder IDs, shortcut targets, and metadata readback. The former root remains empty.
- Both genuine Master Child Records are provisioned under Pending Enrollment and their previous errors are clear. Each contains only `01 - Enrollment Documents` with a native shortcut to its original enrollment folder. The enrollment archive reservations and genuine original PDFs matched their baseline. No production synthetic enrollments were submitted.
- The flag `child_records` controls automatic registration and pending provisioning. Its production cutoff was preserved, and there were zero later enrollment applications at verification. Categories are reserved and created only as needed through the same helper for matched filing and administrative reconciliation. Unmatched filing uses the independent Supplemental Records year/month path. `supplemental_submissions` remains off. Production supplemental filing was not exercised.
- Production checks returned 405 for an unsupported enrollment method, 401 without JWT, 503 for disabled supplemental intake, 200 for financial status, and 202 for the existing sweep. Locally, Deno type checking, six Drive archive tests and eight mocked backend checks passed, including concurrent category creation, reconciliation into a missing folder, retry reuse, a same-ID status move, and filename reference retention.

**Pause and rollback.** While v44 or the Drive repair source is active, pause with `update website_private.feature_flags set enabled=false where key='child_records';` and resume with `enabled=true` using the same SQL. Keep the cutoff timestamp, root override, existing records, reservations and both archives. To revert just the filename change, redeploy the JWT-enabled function pinned to `df6099a96aee51750e0f1962e7dbf13cd66bd489`, which preserves the Drive repair. If a full rollback to v41 is required, hold pending provisioning and pause administrative status and reconciliation actions first. The v41 worker can process queued jobs while the flag is off. Keep the verified root setting and job state for roll-forward.
