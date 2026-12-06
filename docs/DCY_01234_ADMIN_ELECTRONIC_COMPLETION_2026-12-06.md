# DCY 01234: administrator electronic form completion (2026-12-06)

Branch `maint/dcy-admin-fillable-2026-12-06`, built on the accepted R4 commit `e127872` (unchanged, preserved). **Not deployed.** Separate workstream from the
Google Drive / Child Records branch (`maint/google-drive-child-records-2026-12-06`); this branch does not touch `index.ts`, Drive, Child Records,
shortcuts, routing, schemas or any acknowledgment wording.

## What the generated State PDFs now allow

The Director or an authorized designee can complete the administrator section in Adobe Acrobat Reader without printing, signing or scanning.

| Area | English DCY 01234 (Rev. 7/2026), page 2 | Spanish DCY 01234-SPA (Rev. 7/2025), pages 4-5 |
| --- | --- | --- |
| Program Administrator/Designee Signature + Date | fillable text fields | existing State fields kept fillable |
| Annual review rows (parent initials, date, administrator initials, date) x3 | fillable text fields (12) | existing State fields kept fillable (12) |
| Parent Signature + Date, captured signature present (R4 evidence) | **fixed content**, no field | **fixed content**, Sí box ticked, no field |
| Parent Signature + Date, signature NOT placed (R3 / insufficient evidence) | fillable, empty, never auto-populated | Sí/No, signature and date fillable, empty |
| Emergency-transportation signature/date blocks | n/a (checkbox form) | existing State fields kept fillable, empty |
| Everything the family submitted (answers, checkmarks, names, dates, supplements) | fixed content | **flattened into fixed content** (they were editable fields in the State template) |

English has 14 fillable fields when signed (16 when the parent signature is withheld); Spanish has 18 (22 when withheld). Field names, tooltips and rectangles are in
`enrollment/pdf-dcy-fillable.mjs`; rectangles were measured from the official page (cell lines at 288 dpi) and sit below the printed labels.
State wording, layout, revision dates and pagination are unchanged (2 pages / 5 pages).

Other changes: the Spanish template's "Reset Form" button is removed (one click would clear everything staff entered). The helper library's
`flattenOrphanWidgets` is deliberately not used (it also flattens live fields).

## How the Director completes and files it

1. Open the PDF from the confidential enrollment archive (the file the system generated).
2. In Acrobat Reader click the administrator signature field and type the name (or use **Fill & Sign** to draw a signature), complete the date, add annual-review entries when due.
3. **Save** the PDF with the same file name.
4. In Google Drive open the original file in the same archive folder, choose **Manage versions > Upload new version**, and select the saved file.
   The original generated document stays in the file's version history and the administrator-signed file becomes the current record. In Manage versions, mark the
   original version **Keep forever** (otherwise Drive may delete old versions after 30 days). Do not save the completed copy as a second file or in another folder.
5. This is a manual procedure. No Drive code, folder mapping or shortcut logic was changed; Codex's Drive remediation is independent. Naming of the Drive object is
   controlled there and should be confirmed against the Drive branch before relying on "same file, new version" (see Reconciliation).

## Security statement

A fillable PDF is **not** a cryptographic signature. Typed text and Fill & Sign marks carry no certificate, no tamper evidence and no authenticated signer identity, and
anyone with the file can edit the live fields. The parent's signature remains tied to the sealed application evidence (PDF keywords hold the application reference and SHA-256 of the captured signature),
and Drive version history preserves the original. No paid signature service is used. If a tamper-evident record is later required, a certificate-based signature or a signature service is a separate decision.

## Verification (targeted, synthetic, local; no live submissions)

`node enrollment/test/dcy-fillable.mjs [out-dir]`: **97 checks pass.**

| Requirement | Evidence |
| --- | --- |
| Parent signature preserved | Signed English and Spanish pages render **pixel-identical** (72 dpi) and text-identical to the accepted R4 output, in every page except the removed Reset button |
| Administrator signature placement / date | Fields inside the correct cells, below printed labels (geometry asserted); completed entries render in the right cells after reopening |
| Annual review fields | 12 fields per form present, empty; entries render; only pixels in the administrator/review area change |
| English and Spanish | Both builders, signed and historical (R3) variants, siblings with different evidence |
| Saved and reopened appearances | fill, save, reopen, save again, reopen: values and rendered text/appearances intact; `qpdf --check` clean |
| Existing State content preserved | Pixel and text identity above; page counts 2 and 5; historical R3 output pixel-identical |
| No editable parent information | Spanish signed output exposes exactly the 18 allowed fields; every field delivered empty |
| Parent signature obtainable when not populated | R3 English and Spanish expose parent signature/date (and Sí/No); entry saves and reopens |

Also rerun: original signature checks (59), R4 targeted suite (209, adapted to the flattened Spanish fields), `deno check` of the Edge Function (pass).
Not run: full regression suites, live submissions, `check-server-parity` (no website or dictionary change).

### Adobe Acrobat Reader: verified vs expected

- **Verified here:** nothing in Adobe software (it is not available in this environment). Poppler (`pdftoppm`, `pdftotext`) and `qpdf --check` read, render and validate the files; the pdf-lib library
  filled, saved and reopened them.
- **Expected, not verified:** typing into the text fields and saving in Reader; Fill & Sign drawn signatures placed over the fields; the saved file reopening with entries visible. These follow from
  the standard AcroForm structure used (plain text fields with appearance defaults, no XFA, no scripts, no signature fields, no encryption or permission restrictions).
  **Acceptance step for the Director:** open one real generated form in Reader, complete the administrator section both typed and drawn, save, reopen, and upload as a new Drive version.
- Known limitation: typed entries use Helvetica; characters outside Latin-1 (for example Arabic names) may not display in the field. Use Fill & Sign for those.
- Known pre-existing quirk (not introduced here, present in `e127872` Spanish output): the Ohio Spanish template's old cross-reference objects still name its encryption dictionary.
  Readers following `startxref` (Poppler, qpdf) treat the file as plain; only the JS library re-reading the file is confused, so the tests normalize with qpdf before reopening.
  If Reader behaves differently on the Spanish form, that is the first thing to inspect.

## Reconciliation before any production backend deployment

- Files changed: `enrollment/pdf-dcy-fillable.mjs` (new), `pdf-dcy-01234.mjs`, `pdf-dcy-01234-spa.mjs`, their synced copies under `supabase/functions/submit-enrollment/`,
  `tools/sync-enrollment-function.mjs`, tests, docs. `index.ts` is untouched, so a merge with the Drive branch has no overlap (merge-tree against `origin/maint/google-drive-child-records-2026-12-06` was clean when checked).
- Before deploying either branch: fetch the deployed `submit-enrollment` source (version and pinned commit), diff it against both branches, merge both onto the deployed base, re-run `deno check`, `tools/sync-enrollment-function.mjs` and the targeted suites (`dcy-01234-signature`, `ack-wording-signature`, `dcy-fillable`, Drive tests), and deploy once.
- Drive: confirm the Drive branch keeps the archived Ohio PDF filename/object stable and that "upload new version" on that object is what the Director sees; if the Drive branch creates one file per generation instead, the version-history step above must be adapted there, not here.
- Existing records (Love, Elle'Grace; Love, Mason) are unchanged; forms already archived stay as generated.
