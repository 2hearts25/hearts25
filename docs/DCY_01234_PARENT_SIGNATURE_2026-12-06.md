> **SUPERSEDED 2026-12-06 by `DCY_01234_SIGNATURE_FINAL_HANDOFF_2026-12-06.md`.** The round 1 finding (no review evidence, gate closed, decision needed) was resolved by management's Option 1. Kept for history only.

# DCY 01234 (Rev. 7/2026): Parent Signature and Date mapping (2026-12-06)

Targeted backend correction authorized by management. Rendering verification only; not deployed (no Netlify, no Edge Function deploy).
Baseline: `maint/parent-portal-2026-12-06` @ `a56041a` (production `submit-enrollment` v41 pins `8889110`).

## Outcome in one paragraph

The renderer now maps the parent's captured signature and original signing date onto page 2 for both signature methods, in all five
languages, per application. It does that **only when the application's signed evidence covers the State attestation**. The check fails
on every current application: nothing the parent signs today states that they **reviewed** the Parent Handbook. So the shipped
behavior is unchanged (cells blank, staff obtain the signature before care) until management resolves the finding below. Elle'Grace
and Mason Love were **not** corrected, and no signature was manufactured.

## Finding for management (decision needed)

The State text beside the Parent Signature cell: "I attest that the information is accurate **and that I have reviewed and received** a
copy of the program's policies and procedures (parent handbook)."

| Required statement | Stored, signed evidence | Covered |
| --- | --- | --- |
| Information is accurate | `acks.accuracy`: "I confirm the information in this application is accurate and complete..." (5 languages) | Yes |
| Handbook received | `ag.handbook` = "I received it" plus `acks.receipts`: "I confirm I received the documents I marked as received." | Yes, when the parent chose Received |
| Handbook reviewed | Nothing. The contract says only that the handbook "becomes effective upon approval and delivery". `contractAck` says the parent read the contract, not the handbook | **No** |

This matches the earlier finding in `docs/dcy-01234.md` (combined acknowledgment row). Treating "received" as "reviewed" would be
inferring a legal attestation the parent never made, so the code does not.

Options (management to choose; none is implemented):
1. Add one signed acknowledgment that states handbook review (new acknowledgment id, new wording version, five-language text with
   native review). Then set `HANDBOOK_REVIEW_ACK` in `enrollment/pdf-dcy-01234.mjs` to that id, run `node tools/sync-enrollment-function.mjs`,
   and every **new** application is signed automatically. This is wording on an existing step, not a new signature step.
2. Management determines in writing that the existing receipt acknowledgment is sufficient. Then `dcySignatureCoverage` is changed to accept it.
3. Keep the current process (Director obtains the signature on the official form).

Applications already submitted can never gain review evidence retroactively. **Elle'Grace Love (H2H-20261204-5E4C1FEB) and Mason Love
(H2H-20261206-0C98DA43) were submitted on the current enrollment form (12/04 and 12/06), whose acknowledgments contain no review statement, so they do not qualify under option 1.** I did not open their sealed
records (production keys are not available here); the form-wide gap is what decides it. Management should obtain each parent signature
and date through the existing Director process, or decide option 2. Their original PDFs and Drive records are untouched.

## What changed

- `enrollment/pdf-dcy-01234.mjs` (synced to `supabase/functions/submit-enrollment/` by `tools/sync-enrollment-function.mjs`)
  - `dcySignatureCoverage(meta, data)`: the evidence gate above. `HANDBOOK_REVIEW_ACK = null` keeps it closed.
  - Drawn signature: the stored PNG is validated (PNG header) and embedded in the Parent Signature cell. Typed signature: `/s/ <full name>`.
    Both are followed by "Electronically signed via Heart to Heart". An invalid image is never replaced by a typed name.
  - Date: the original signing date (`signedAt`, which the server sets from the application's `submittedAt`) in Eastern time, MM/DD/YYYY. Never the generation date.
  - Not touched: Program Administrator/Designee signature and date, the three annual review rows, all printed wording and layout.
    Ink is confined to the free band y 295–318 of the two cells (measured from the official file).
  - Evidence association: the PDF Keywords record the application reference, signer role, method, signing time and SHA-256 of the
    image (drawn) or name (typed). The sealed signature record is unchanged.
  - Return value adds `signature: { status: 'signed' | 'withheld', reasons }` so callers can see why a signature was withheld.
- `supabase/functions/submit-enrollment/index.ts`: the English-counterpart render stage now converts the stored PNG exactly like the
  original render stage (it previously passed the base64 string through). Required so the counterpart form can embed the image.
- Each application renders only its own `signatures`, so sibling applications keep independent signatures.
- No new signature step, no migration, no flag, no change to emails or Drive. Because the same renderer feeds the email attachment and the
  Drive archive, both receive the signed form as soon as the gate opens.

## Verification (rendering only, synthetic data)

`node enrollment/test/dcy-01234-signature.mjs [out-dir]`: **59 checks pass.**
- Shipped configuration: the form is identical to the unsigned form; reasons `evidence-handbook-reviewed`; receipt plus accuracy never imply review.
- With the review acknowledgment injected (tests only): drawn and typed, `en`/`es`/`fr`/`ar`/`sw` (non-English through the English counterpart path),
  Arabic and accented names, an evening submission (UTC 2026-12-01 03:22 prints 11/30/2026), two pages, statement present, image embedded,
  evidence reference present, every added item inside the signature/date band.
- Pixel diff against the official template: the only added ink below the page header is inside the two cells; visually checked.
- Sibling applications keep separate evidence; invalid image, typed without agreement, missing date and missing signature all withhold.

Not run: the full suites, `deno check` (no Deno in this sandbox; the `index.ts` change repeats the existing line 383 expression), live Drive/Resend.

## Open items

- Management decision above. Until then no official form carries a parent signature.
- The state-issued Spanish form DCY 01234-SPA (Rev. 7/2025, 5 pages, `pdf-dcy-01234-spa.mjs`) is out of this scope and its page-5 acknowledgment stays blank.
- Existing records: when a corrected signed version is eventually needed, the schema stores one Ohio PDF per application and has no document history,
  so "keep the original, mark the corrected version current, shortcut from Child Records" needs a design and an approved migration first.


---

# Round 2 (2026-12-06): management decision, Option 1 implemented

Management accepted the receipt-vs-review finding and chose Option 1. Implemented in the same branch; **not deployed anywhere**
(no Netlify, no Edge Function deploy).

## What changed

- **Handbook acknowledgment (existing Parent Handbook radio, no new screen):** received option now reads "I acknowledge that I have
  received and reviewed the Heart to Heart Enrichment Center Parent Handbook, including the center's policies and procedures."
  (`o['ag.handbook'].received`, five languages, English is the translation master). The "not yet" option stays, so the parent still
  discloses accurately; nothing is auto-attested.
- **E-signature acknowledgment (`acks.esign`):** old text + the certification/authorization sentence naming the Ohio DCY 01234 form.
- **Versioning (`enrollment/ack-wording.mjs`):** R3 = the wording currently published (frozen verbatim, per language); R4 = new wording.
  The new site sends `ackWording: 'R4'`; the server accepts absent/R3/R4, refuses unknown values, and **never requires R4**.
  Stored evidence (`acknowledgments`, `document-receipts`, the agreements rows, the sealed payload) records the wording used, and
  re-rendering any historical application uses its own wording. Historical receipt-only records are never review evidence.
- **Gate (`dcySignatureCoverage`):** signs only if accuracy + handbook received + R4 evidence (application, `acknowledgments` and
  `document-receipts` all R4; e-sign accepted). Fail closed with reasons. Same gate for both State forms.
- **DCY 01234-SPA (Rev. 7/2025), page 5:** Sí box, parent signature, date (drawn image or `/s/ Name`, statement, original signing date).
  Left blank by design: No box, page 4 emergency-transport signature/date blocks, administrator signature/date, annual review rows.
- No change to Drive configuration, folder mappings, OAuth, Child Records, shortcuts, routing or feature flags. No DB/migration.
- Existing Love, Elle'Grace and Love, Mason applications untouched; Director coordinates with management.

## Verification (targeted, synthetic, no live submissions)

- `node enrollment/test/dcy-01234-signature.mjs`: 59 checks pass (unchanged).
- `node enrollment/test/ack-wording-signature.mjs [out-dir]`: 181 checks pass. Covers wording/version in 5 languages (R3 frozen vs R4),
  evidence text recorded per wording, gate (every missing piece), English + Spanish State PDFs, drawn and typed, sibling independence,
  declined handbook, historical R3 compatibility, frontend/backend consistency (shared validator, ids, build/sync, server acceptance).
- `node enrollment/check-i18n.mjs`: passes (487 keys, 5 languages).
- Not run: `deno check`, `check-server-parity` (needs `dist/` build), full regression suites (per instruction).

## Deployment coordination (nothing deployed)

1. Deploy the Edge Function (`submit-enrollment`) first. It is backward compatible: the published site sends no `ackWording`, is
   recorded as R3, and behaves exactly as before.
2. Website deploy (new frontend declares R4 and shows the new wording) only with separate management authorization. Until then
   no new application can reach R4, so State-form signatures stay blank (current process continues).
3. No production validation requirement was activated.
4. Needs review before the website deploy: native review of es/fr/ar/sw translations and the drafted "not yet" option text; helper
   text near the receipt edition ("Choose Received") should be reconciled with the new wording.
