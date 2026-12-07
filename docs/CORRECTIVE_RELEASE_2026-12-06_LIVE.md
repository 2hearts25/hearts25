# Heart to Heart: consolidated production corrective release, final implementation report

Date: 2026-12-06 (Eastern). Branch: `fix/live-acceptance-2026-12-06`. Code commit `f695e52` (backend v48 source); website build from `5bd25b8` (D-01 English card copy fix); this report added on top (docs only).

## 1. Status summary

| ID | Item | Disposition |
| --- | --- | --- |
| LIVE-001 | Authorized pickup persons: prefill and normalization | **IMPLEMENTED AND DEPLOYED** (backend v48; website deploy `6b16213885ed94c17b909648`) |
| LIVE-002 | Dual-mailbox enrollment approval | **VERIFIED** (preserved; v48 unchanged here; 7/7 approval suite) |
| D-01 | Emergency reunification documents | **IMPLEMENTED AND DEPLOYED** (English v1.1 fallback authorized by management 2026-12-06). Translations: **HOLD — DOCUMENT APPROVAL** |
| D-02 | Parent Handbook v2.7 acknowledgment mapping | **IMPLEMENTED AND DEPLOYED** (backend v48 and website) |
| D-03 | Literal `null` text | **IMPLEMENTED AND DEPLOYED** |
| D-04 | Public document storage | **EXCLUDED BY MANAGEMENT** (nothing changed; `Terms/Spanish terms.docx` remains a separate review item) |
| D-05 | Outdated regression tests | **IMPLEMENTED** (repository; tests are not deployed) |
| D-06 | Tour request mailer: query secret | **IMPLEMENTED AND DEPLOYED** (tour-request-mailer v25). Secret rotation: **not done, management dependency** (§6) |
| D-07 | robots.txt consistency | **IMPLEMENTED AND DEPLOYED** |
| §11 | DCY 01234 electronic administrator signature | Preserved, no change. Manual Acrobat acceptance: **HOLD — MANAGEMENT VERIFICATION** |

## 2. Baseline verified before changes

- hearts25.com: Netlify deploy `6b160038157281e5b9f9a234` ("Enrollment approval release 9c3b5af…").
- `submit-enrollment` v47 was a stub importing raw GitHub `b0fda73`, which is the branch head.
- Inventory: storage bucket `Family docs` (public); cron `h2h-enrollment-sweep` and `h2h-communications-sync`. The only caller of `tour-request-mailer` is `website-inquiry` (v30), which uses the header.

## 3. Corrections

### LIVE-001: authorized pickup persons
- **Before:** the parent had to retype each released emergency contact. Matching compared exact digits and name order only, so `+1` numbers and "Last, First" names failed. The error named no contact.
- **Now (browser):** on arriving at Step 4, Review or Sign, each emergency contact marked Yes for release gets one pickup entry, prefilled and never authorized.
  - The name is split into first and last only when the split is reliable ("Last, First", or exactly two words). Otherwise the entry is prefilled and the step holds until the parent corrects it or clicks "The first and last name are correct".
  - Relationship is filled only from an unambiguous word list in the five languages. Otherwise it stays blank for the parent.
  - Phone is copied as written.
  - Each entry carries a notice naming the contact. Additional people can still be added.
- **Reconciliation:**
  - If a contact's name or number changes so that the entry no longer matches, the entry is refilled and its authorization cleared.
  - If release is withdrawn, an untouched automatic entry is removed. An entry the parent edited stays, but loses its authorization and shows a notice.
  - No duplicates on Back/Next, an in-page language switch, the review return, or a sibling carry-over (an existing entry is matched before a new one is created).
- **Conflicts:** "no additional persons" together with a released contact, and a released contact with no matching entry, both get messages that name the contact (for example "emergency contact 1 (Smith, Rosa)").
- **Shared normalization** (`enrollment/core.mjs`; the identical module runs in the browser and the Edge Function):
  - NFC only, no compatibility folding.
  - Case-insensitive.
  - Leading, trailing and repeated whitespace ignored.
  - "Last, First" accepted.
  - Phone punctuation ignored, and an 11-digit `1…` number equals its 10-digit form.
  - Name **and** number must both agree. There is no fuzzy matching and no telephone-only matching. Middle names, suffixes and compound surnames are compared as written.
- **Unchanged:**
  - Backend error codes.
  - The child-specific authorization scope and its invalidation.
  - Custody restriction and signer rules.
  - The pickup evidence version.
  - DCY 01234 mappings.
- **Files:** `enrollment/core.mjs` (+ synced `supabase/functions/submit-enrollment/core.mjs`), `public/assets/enrollment/app.js`, `enrollment/i18n/add-pickup/{en,es,fr,ar,sw}.mjs` (+ generated `en.gen.ts`, `i18n.gen.ts`). `enrollment/build-schema.mjs` needed no change: the schema is unchanged.

### D-01: emergency reunification
- **Inventory:** English v1.1 is "Family Emergency Reunification (1).pdf" (sha256 `ce939f94…`). The es/fr/ar/sw files in storage are H2H-14-F **v1.0**, read from each PDF. No v1.1 translation exists.
- **Before:** non-English Parent Portals offered the v1.0 translations as current.
- **Now:** every language links the English v1.1 PDF. Its card reads, translated, "English edition: version 1.1, adopted December 2, 2026. The <language> translation of version 1.1 is in preparation."
  - The v1.0 objects are recorded as `supersededEditions` in the catalog. They are not linked and remain in storage, unchanged.
  - The English card is byte-identical to production.
- **Files:** `enrollment/document-links.json`.

### D-02: handbook acknowledgment mapping
- **Before:** es/fr/ar/sw applicants received receipt `FAMILY-DOCS-2026.12-R1`, which recorded English **v2.6**.
- **New immutable receipt `FAMILY-DOCS-2026.12-R3`** for every language.
  - The handbook row records H2H-01 v2.7, `documentLanguage` = the applicant's edition, and that file's SHA-256. The checksums were read from the live objects: es `a8f4a7dd…`, fr `efc31ad2…`, ar `363c7fc1…`, sw `229618f0…`, en `dd1600d9…`.
  - The other receipts are unchanged.
  - R1 and R2 produce byte-identical evidence to before (verified), and the server still accepts them from pages opened before the release.
- **New catalog `document-links-FAMILY-DOCS-2026.12-R3.json`:** the application links the exact file the receipt records. The build stops if the catalog and receipt disagree.
- The Parent Portal handbook metadata now reads v2.7 with each edition's own adoption wording. Handbook PDFs were not changed. The PDF report adds the edition language for R3 records only.
- **Files:** `enrollment/agreements.mjs`, `enrollment/evidence.mjs`, `enrollment/pdf-h2h.mjs` (each synced to the function), `supabase/functions/submit-enrollment/index.ts`, `build.mjs`, `public/assets/enrollment/app.js`, `enrollment/document-links.json`.

### D-03: literal null
- **Root cause:** optional `null` items were passed to `root.replaceChildren(...)` and `.append(...)`, which turn `null` into text. The `h()` helper already filtered them, but these top-level calls bypassed it.
- **Fix:** a `present()` filter removes `null`, `undefined` and `false`, and keeps `0` and `''`.
- **Files:** `public/assets/enrollment/supplemental.js`, `public/assets/enrollment/documents.js`. No redesign.

### D-05: tests
- **`sibling-e2e.mjs`:** pickup arrival now asserts prefill, no preselected authorization, no duplicate on Back/Next and on sibling carry-over, and the named conflict. Receipts assert R3 with the handbook language and checksum per language.
- **`ack-wording-signature.mjs`:** every published dictionary key must still be identical. Only the 9 listed LIVE-001 strings may be new.
- **`dcy-01234-spa.mjs`:** asserts the approved flattened form.
  - Exactly the 22 approved live fields, at the State positions, empty; `Reset` removed.
  - Every original printed word preserved in order.
  - The family's answers printed as page text.
  - Checkmarks verified by rendered ink, with a positive control: a ticked box reads 90 dark pixels and an unticked box reads 0.
- **New:** `pickup-live-001.mjs` (normalization, prefill, server `validate()` parity, and the browser flows) and `null-text-d03.mjs` (8 forms × 5 languages × 2 modes plus the document-access page). The D-03 test fails against the pre-fix files (control run).
- **Approval tests:** dual-mailbox and shared-token replay tests already existed (`b0fda73`) and pass. No assertions were weakened.

### D-06: tour request mailer
- The query-parameter fallback was removed; only the `x-webhook-secret` header is accepted.
- **Deployed as v25** from the exact v24 source (Release 1.2.1 `789833f`) with only that line changed. This deliberately excludes undeployed Nov 30 wording changes to the family emails.
- **Tests:** 9/9 Deno tests, including a new rejection test. `receiver_test.ts` line 140 has a type error that also exists on the baseline; tests run with `--no-check`.
- **Files:** `supabase/functions/tour-request-mailer/{receiver.ts,receiver_test.ts,README.md}`.

### D-07: robots.txt
The crawler-specific group (Googlebot, bingbot, OAI-SearchBot, PerplexityBot) now also excludes `/parent-portal/forms/` in all five languages. Nothing else changed. robots.txt is an indexing directive, not access control; the pages keep `noindex` and `no-store`.

## 4. Targeted verification (synthetic data, local, no real records)

| Suite | Result |
| --- | --- |
| `pickup-live-001.mjs` | 10/10 PASS (also against the production build) |
| `null-text-d03.mjs` | PASS, 80 form renders + access states; FAIL against the original files (control) |
| `sibling-e2e.mjs` (enrollment, siblings, PDFs, Drive, master records) | 14/14 PASS |
| `enrollment-approval-e2e.mjs` (LIVE-002) | 7/7 PASS |
| `supplemental-e2e.mjs` / `supplemental-pdf.test.mjs` | 14/14 / 80 renders PASS |
| `dcy-01234-spa.mjs` / `dcy-01234.mjs` / `dcy-fillable.mjs` / `dcy-01234-signature.mjs` | PASS / PASS / 97 / 59 |
| `ack-wording-signature.mjs` | 209 PASS |
| `core.test`, `check-i18n` (487 keys × 5), `check-server-parity`, `drive-archive.test` (6), `translation.test` (4), `deno check index.ts` | PASS |
| tour-request-mailer `receiver_test.ts` | 9/9 PASS |
| `pdf-coverage.mjs` | FAIL, **inherited** (fails identically on `b0fda73`). It expects `pu.none` among printed fields; with the current form it is printed in the signed pickup-evidence text. Not changed (outside D-05). |
| Production build vs live site | 200 of 219 files identical (ignoring CRLF and Netlify's injected script); the 19 changed files are exactly the intended pages and assets, plus a new R3 catalog |

Production smoke after deployment:
- **`submit-enrollment` v48:**

  | Request | Result |
  | --- | --- |
  | GET | 405 |
  | No JWT | 401 |
  | Foreign origin | 403 |
  | Stale intake | 409 |
  | Invalid approval token | `invalid` |
  | Admin without secret | 401 |
  | Empty supplemental submission | 400 |

  All 41 raw GitHub files at `f695e52` are byte-identical to the commit. First scheduled enrollment sweep on v48 (02:30 UTC): 202.
- **`tour-request-mailer` v25:** health 200; no secret 401; query secret 401; wrong header 401.

## 5. Deployment

| Component | Before | Now | State |
| --- | --- | --- | --- |
| `submit-enrollment` | v47 (`b0fda73`) | **v48** (stub → `f695e52`, JWT on) | Live. Backward compatible with the current website (accepts R1/R2; matching only widened) |
| `tour-request-mailer` | v24 | **v25** (JWT off, own secret, as before) | Live |
| Website (Netlify) | `6b160038157281e5b9f9a234` | **`6b16213885ed94c17b909648`** — the verified prebuilt package `hearts25-site-5bd25b8.zip` (222 files, sha256 `1ab82e64…f469d0`) | Live, published 2026-12-06 ~22:00 ET with management authorization. Netlify build route chosen by management; the "build" only published `site/` unchanged (`netlify.toml`: echo + publish). After publication all 220 served files equal the verified build (CRLF and Netlify's injected script ignored); headers applied; live spot checks pass for LIVE-001, D-01, D-02, D-03, D-07. An earlier attempt (`6b1621022f38c030f286554a`) failed at build (Netlify has no `H2H_PUBLIC_ANON_KEY` build variable, so `build.mjs` refused to build) and was never published. |

No migration, database, storage, flag, Drive or Resend change. No credits purchased.

## 6. Outstanding items
- **D-06 secret rotation:** not performed; this session's controls blocked the secret-management call. Steps for management:
  1. Supabase → Edge Functions → Secrets → `H2H_TOUR_SHARED_SECRET` → new random value of 32 or more characters.
  2. Both functions read this one project secret, so the only caller is updated at the same moment.
  3. Afterwards, submit one test tour request with a test address and confirm the staff email.
  Until rotation, the existing secret keeps working through the header.
- **HOLD — DOCUMENT APPROVAL:** approved H2H-14-F v1.1 translations (es, fr, ar, sw). When supplied, add them under `editions` and rebuild.
- **Native-speaker review:** the 9 new pickup strings and the D-01 card note in es, fr, ar, sw.
- **HOLD — MANAGEMENT VERIFICATION:** Gmail notifications in both mailboxes, production PDFs, DCY 01234 administrator signing in Acrobat Reader, the Approve Enrollment link, start date, approval, Drive relocation and files/shortcuts, and the final confirmation email. None was performed on management's behalf.
- Not done (not authorized): live submissions or fictitious applicants.

## 7. Rollback checkpoints
- **Website:** republish Netlify deploy `6b160038157281e5b9f9a234`.
- **`submit-enrollment`:** redeploy the stub pinned to `b0fda7313ee2b8701cc32f97ab855ba654d51c54` (v47). Do this only together with the website rollback, because R3 pages need v48.
- **`tour-request-mailer`:** redeploy the `789833f` files (v24 source). That restores query-secret acceptance.
- **Repository:** `b0fda73` is the pre-release head.
