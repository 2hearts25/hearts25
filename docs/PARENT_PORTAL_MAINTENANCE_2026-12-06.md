# Targeted maintenance release — Parent Portal forms, DCY 01236, duplicate uploads (2026-12-06)

**Status: development and testing only. NOT deployed.** No Netlify deploy, no production Supabase function, migration, flag,
secret, storage object or record was changed. Production deployment needs separate management authorization.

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
| 11 | H2H-05 Transition Out of Center | Mixed — family notes + center | `transition-out-of-center` online + upload | 5 | Browser ar (phone, RTL, drawn signature); API en (Supplemental Files) |
| — | DCY 01299 Incident/Injury Report | Staff-only (not in the portal) | Not offered to parents | — | Release artifact only |

Every document with a parent signature, acknowledgment, permission, request or completed form has an electronic form; no applicable document was omitted. Not created (no existing approved source document in the portal): emergency-contact update form, standalone allergy action plan, tuition schedule acknowledgment.

## 4. Google Drive routing (actual capability)

- **Existing child folder** — only when the parent enters the enrollment reference and the server decrypts that application and finds the same date of birth and the same child name, and the existing archive has reserved that application's child folder (`folder:application:<reference>`). The folder is re-verified as owner-only, unshared and untrashed before use. Name alone is never used.
- **Fallback** — `Confidential Enrollment Records/Supplemental Files/<YYYY>/<Month>` (Eastern Time), created once, reused, never a child folder. Filename carries form, child last/first name, date and submission number. If the reference does not verify (wrong DOB, different name, unknown reference) the file is prefixed `RECONCILE - ` and the Director email says so.
- Retries reuse reserved Drive file IDs, so an interrupted upload never makes a second copy. Folder IDs and match results are never returned to the browser.

## 5. Email

Director (existing recipients, BCC unchanged): subject `Parent Portal form received — <code> — <number>`; body has form, number, Eastern time, status, child initials, verification of the reference, parent name/relationship/email/phone, language, file count, Drive filing result and outstanding items — no diagnosis or medication. The PDF and uploads are attached (existing approved mechanism, 16 MB budget, overflow listed). The email waits for the Drive result and says "NOT yet filed — retrying" if Drive is still failing after two attempts. Parent: confirmation in the parent's language with the number and "received and pending center review" (plus the medication sentence for health forms), no answers or attachments. Resend idempotency keys are derived from the submission number.

## 6. Targeted acceptance results (synthetic data, local only)

| Suite | Result |
| --- | --- |
| `supplemental-e2e.mjs` (real Edge Function under Deno, real migrations in PGlite, mocked Resend/Drive/Storage, built site in Chrome) | **13/13 PASS** |
| `supplemental-pdf.test.mjs` (8 forms × 5 languages × online/upload, mixed scripts, no missing glyphs, forged staff/clinician fields refused) | **80/80 PASS** |
| `sibling-e2e.mjs` (enrollment, sibling, uploads, PDFs, Drive, parent access) incl. new D-02 check | **13/13 PASS**; the D-02 check fails against the pre-fix `app.js` (control run) |
| `check-i18n`, `core.test` (36), `dcy-01234-spa`, `check-server-parity`, `translation.test`, `drive-archive.test` (5) | PASS |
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

## 9. Production backend authorization — status (2026-12-06, 15:12 ET directive)

**Baseline confirmed (read-only):**
- `submit-enrollment` production **v38** (`ezbr_sha256 2953d9fa…5e90`, JWT on) is byte-identical to `fcdac33` (42/42 files). Rollback source = `fcdac33:supabase/functions/submit-enrollment`.
- Published website `assets/enrollment/app.js` = `fcdac33`; `/parent-portal/forms/` returns 404 (new portal not published).
- Production migration history matches the repository through `enrollment_drive_supporting_documents` (`20261205031042`). The only pending migration is `20261206150000_supplemental_submissions` (additive; flag created OFF).
- Synthetic test child for Test A: `H2H-20261204-AB94A63D` (ZZTEST-Joaquín, Spanish), child folder `1lspromd…` inside the verified December `Tests` collection `1LUScZWk…`. Designated test recipient `justin.landes+zztest@gmail.com`.

**Candidate change for restricted live testing (commit after `a532b00`):** with the public flag OFF, intake returns 503. A request carrying `x-h2h-supplemental-test` equal to the Supabase secret `H2H_SUPPLEMENTAL_TEST_TOKEN` (≥32 chars) is accepted only for addresses in `H2H_SUPPLEMENTAL_TEST_RECIPIENTS` (default the designated test address). Test records (`is_test`) may use a child folder only if it sits inside the Tests collection; otherwise they go to `Supplemental Files (SYNTHETIC TESTS)/YYYY/Month` marked RECONCILE, filenames start `TEST - `, and the admin notice goes to `H2H_SUPPLEMENTAL_TEST_STAFF_EMAIL` (default `tohearts25@gmail.com`) with a `[TEST]` subject — never the Director. Local: supplemental e2e 14/14, enrollment/sibling e2e 13/13.

**Not yet done:** applying the migration to production was refused by this session's permission control, so no production change has been made. Edge Function deployment, the test secret and live Tests A–D wait on that approval.
