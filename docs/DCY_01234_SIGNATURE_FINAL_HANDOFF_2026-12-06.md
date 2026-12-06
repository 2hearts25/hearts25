# DCY 01234 parent signature mapping: final handoff (2026-12-06)

Status: **development accepted by management; not deployed.** Branch `maint/dcy-signature-r4-2026-12-06` (baseline `maint/parent-portal-2026-12-06` @ `a56041a`;
production `submit-enrollment` v41 pins `8889110`). This document supersedes `DCY_01234_PARENT_SIGNATURE_2026-12-06.md` (round 1 report).

## Superseded findings (do not act on the earlier report)

| Earlier statement | Now |
| --- | --- |
| "No current acknowledgment states handbook review; the gate fails on every application; management must choose Options 1-3" | Management chose Option 1. Wording R4 states received and reviewed. The gate opens for R4 applications. |
| "`HANDBOOK_REVIEW_ACK = null` keeps it closed" | Retained only as a test-only override. The production gate keys on R4 evidence (`ackWording`). |
| "The Spanish DCY 01234-SPA is out of scope; page 5 stays blank" | Page 5 Sí box, signature and date are mapped under the same gate. |
| "Helper text 'Choose Received' should be reconciled" | Done: the Parent Handbook shows the approved helper; the edition note remains for the other documents. |
| "Existing applications cannot gain review evidence" | Still true and unchanged: historical R3 records are never review evidence. |

## Approved wording (English master; five languages implemented)

- Affirmative: "I acknowledge that I have received and reviewed the Heart to Heart Enrichment Center Parent Handbook, including the center's policies and procedures."
- Not yet: "I have not yet received or reviewed the Parent Handbook. Please follow up with me."
- Helper: "Please indicate whether you have received and reviewed the Parent Handbook. If you have not yet received or reviewed it, select the second option so our staff can follow up with you."
- E-signature authorization (unchanged since the previous approval): the R3 sentence plus "By signing electronically, I certify that the information provided in this enrollment application is accurate and authorize the use of my electronic signature on this application and the corresponding Ohio DCY 01234 Child Enrollment Form, including the acknowledgments I have made during this enrollment process."

Where: `enrollment/i18n/{en,es,fr,ar,sw}.mjs` keys `o['ag.handbook']` (received, pending), `ui.handbookHelp`, `acks.esign`.
The helper replaces the edition note under the Parent Handbook only; the receipts evidence records whichever text the parent saw.

## How it works

- **Wording versions** (`enrollment/ack-wording.mjs`): R3 = frozen wording of the published website; R4 = new wording. The new site sends `ackWording: 'R4'`; absent = R3; unknown values are refused. The server never requires R4.
- **Evidence**: R4 applications record `ackWording: 'R4'` on the application, the `acknowledgments` row (version "... (wording R4)") and the `document-receipts` row. R3 evidence and re-renders use the frozen text.
- **Gate** (`dcySignatureCoverage`): signs only with accuracy accepted + handbook answered received + receipts accepted + e-signature accepted + R4 evidence. Fail closed; reasons returned. Drawn (image) and typed (`/s/ Full Name`); statement "Electronically signed via Heart to Heart"; date = original signing date (Eastern, MM/DD/YYYY).
- **English form**: page 2 Parent Signature and Date cells. **Spanish form (DCY 01234-SPA)**: page 5 Sí box, signature, date. Never touched: administrator signature/date, annual-review rows, page 4 transport signature blocks, No box.
- **Director emails** (`index.ts`): for R4 applications the outstanding-item text says to check the signature cells and collect a signature only if they are blank; R3 text is unchanged.
- Siblings: each application renders only its own stored signature.

## Verification (targeted; no live submissions, no regression audit)

| Check | Result |
| --- | --- |
| `node enrollment/test/dcy-01234-signature.mjs` (original) | 59 pass |
| `node enrollment/test/ack-wording-signature.mjs` | 209 pass (incl. R3 view identical to the `a56041a` dictionaries in 5 languages; schema unchanged vs `a56041a`) |
| `node enrollment/check-i18n.mjs` | pass |
| `node build.mjs` (local, placeholder anon-role token) | 155 pages, 5 languages |
| `node enrollment/test/check-server-parity.mjs` (now also covers `ack-wording`) | pass: 713 values per language identical; shared modules identical |
| `deno check supabase/functions/submit-enrollment/index.ts` (Deno 2.9.6) | pass |

## Published-site compatibility

The published site sends no `ackWording`, so the updated backend records it as R3 with the frozen text. Proven by: R3 dictionary view equals the `a56041a` dictionaries; schema.json unchanged; validation (`core.mjs`) unchanged; no new required field. Its State forms keep blank signature cells and the Director process is unchanged.

## Linguistic review of the newly introduced text only

Automated consistency review (all five): each string uses the established handbook label of its language (Parent Handbook / Manual para familias / Guide des parents / دليل أولياء الأمور / Mwongozo wa Wazazi), keeps the center name, keeps option order (received first, not-yet second, matching "second option"), and keeps the same two conditions (received AND reviewed; not yet received OR not yet reviewed). Spanish addresses the family with tú in the helper (matching existing UI text) and the center in the plural in the follow-up request.
**Still needs human review (not performed here):** a fluent reviewer for es, fr, ar and sw to approve (a) the received/not-yet options, (b) the helper, (c) the e-signature certification sentence, and (d) in particular legal register in Arabic and Swahili ("أقرّ", "Ninakiri"). These are AI-drafted translations; the English text is management-approved.

## Deployment (nothing deployed; separate management authorization required)

1. Edge Function first (`submit-enrollment`): backward compatible, accepts R3 and R4, requires neither.
2. Website second (declares R4, shows the new wording). Until it is live no application reaches R4 and State-form signatures stay blank.
3. Netlify must have `H2H_PUBLIC_ANON_KEY` (existing build variable). The local verification build used a placeholder anon-role token and was not retained (`dist/` is untracked).
4. After deploy, one real R4 application is the first proof that the signature prints; Love, Elle'Grace and Love, Mason were not modified and remain a Director/management matter. Codex remains responsible for Google Drive remediation.

## Not changed

Parent Handbook v2.7 and its translations, Google Drive configuration and authorization, Child Records provisioning, folder names and mappings, shortcuts, supplemental routing, database schemas, existing enrollment records.


## Addendum: administrator electronic completion (separate branch)

The Program Administrator/Designee signature, date and annual-review fields are made fillable in a separate, later enhancement on `maint/dcy-admin-fillable-2026-12-06` (based on `e127872`, which is unchanged). It does not alter the R3/R4 wording, evidence, gate or parent signature mapping. See `DCY_01234_ADMIN_ELECTRONIC_COMPLETION_2026-12-06.md`. Statements above that the administrator and annual-review areas are "left blank" remain true of the content; on that branch those areas are blank fillable fields.
