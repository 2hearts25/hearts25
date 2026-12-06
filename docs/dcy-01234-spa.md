# Official Spanish DCY 01234-SPA release candidate

## Source and baseline

On December 6, 2026, the attached copy and a fresh download from Ohio matched byte for byte. The state file is **DCY 01234-SPA, Rev. 7/2025**, a five-page letter-size AcroForm. Its SHA-256 is `99a5e514658b36924939ef67568903fac06587ca4b9f3315c9cefc31bb29fa41`. The original fields were blank or unchecked. The state PDF opens with its public empty document password. [Ohio DCY source PDF](https://dam.assets.ohio.gov/image/upload/childrenandyouth.ohio.gov/Forms%20Central/Early%20Care%20and%20Education/01234-SPA-ChildEnrollmentandHealthInformationforChildCare.pdf)

Public Ohio DCY searches identified the English July 2026 form but no newer official Spanish template. The direct Spanish Forms Central endpoint returned a request rejection. The authorized July 2025 Spanish edition is included as a supplemental record. The July 2026 English DCY 01234 remains the primary compliance form. Its template SHA-256 is `1380d98046475b275f46f31d8582f161c58d5f1419fe6dac9550b9a77eea337b`. [Ohio Forms Central Spanish endpoint](https://www.odjfs.state.oh.us/forms/num/DCY01234-SPA/pdf/) · [Ohio Transmittal Letter 48, English form](https://dam.assets.ohio.gov/image/upload/childrenandyouth.ohio.gov/For%20Partners/Rules%20and%20Resources/2026/TL_48.pdf#page=144)

The GitHub release baseline is `5a3c13fd8fb72a33776ef5c5ac67eec5f8c2674d`. All 40 files retrieved from production `submit-enrollment` v37 matched that commit. JWT verification was enabled and Netlify showed production deployment `6b1381e34f5d40118a6a29f2`.

## Field mapping and reconciliation

The state-issued text, field positions, page order, revision footer and page numbering remain intact. AcroForm widgets are filled from the settled Spanish submission. The state PDF has no selection widgets for toilet-training status or the two transport alternatives, so a small mark beside the applicable printed label records each explicit choice. Long text and text beyond the form font’s coverage resolve to the full original answer in the unchanged Spanish branded report. The report also carries responses that have no equivalent field in the state PDF.

| Page | State field or section | Canonical source and handling |
| --- | --- | --- |
| 1 | Child name, birth date, address, city, state, ZIP and landline | `c.first`, `c.last`, `c.dob`, `c.addr`, `c.city`, `c.state`, `c.zip`, `c.phone`. Use the original names and contact information. Apply the form's date format. |
| 1 | Actual first day | Leave open for the Director. The requested start `c.start` remains in the companion. |
| 1 | Parent 1 and Parent 2 identity, relationship, home address and phone, same-as-child choices | `p1.*` and `p2.*` name and relationship, `addr`, `city`, `state`, `zip`, `home`, `sameAddr`, `sameHome`. Reuse the corresponding child data only for an explicit same-as-child choice. Parent 2 fields are used only when `p2.has` is yes. |
| 1 | Parent work, email, mobile and contact instructions | `email`, `cell`, `workName`, `workPhone`, `workAddr`, `workCity` and `reach` for each applicable parent. The companion also retains contact preference and work-not-applicable answers. |
| 1 | Contact-information sharing | Each parent's `share` records the explicit yes or no. Select exactly the `shareWhat` categories for a yes. |
| 1 | Emergency contacts | First two `ec` records use name, city, state, phone, relationship and alternate contact. All contacts and their `adult`, `canResp` and `release` responses remain in the Spanish companion. This edition has no per-contact emergency-release selection. Release is not inferred from listing a contact. |
| 2 | Physician and repeated child name | `h.provName`, `h.provAddr`, `h.provCity`, `h.provState`, `h.provPhone`; repeat the child name. `h.provNone` is available in the companion. |
| 2 | Allergies, categories, narrative and action | `h.allergy`, `h.allergyTypes`, `h.allergyDesc`, `h.allergyAction`. Conditional answers are present only for a parent-reported allergy. |
| 2 | Developmental delay or special condition | Use yes for an explicit yes in `h.devDelay` or `h.chronic`, and no only if both are explicitly no. Include `h.devDesc`, `h.chronicDesc` and `h.procedureDesc` when present. |
| 2 | Specific care required for a condition | Mark yes when `h.chronic` is yes and `h.chronicNeeds` identifies care applicable at the program. Other cases remain open. The companion retains the choices and supporting detail. |
| 2 | Medication or medical food and administration during care | `h.meds`, `h.medsDesc` and `h.medsAtCare`. Mark no only for an explicit no on the applicable question. |
| 2–3 | Dietary restrictions and modified diet | `h.diet`, `h.dietDesc` and `h.dietModified`. The modified-diet field is used only for an applicable restriction. Its N/C box requires the explicit no-meals-or-snacks response. |
| 3 | Hospitalization, surgery or medical history | `h.history`, with N/A selected only for an explicit N/A. |
| 3 | Fears, reactions and comfort | `pe.fears`, `pe.fearReaction`, `pe.comfort`. The section remains blank when none are recorded. |
| 3 | Eating and sleep | `fe.infant`, `fe.drinks`, `fe.amount`, `fe.fav`, `fe.dislike`, `fe.noFeed`, `fe.seat`, `sl.bed`, `sl.wake`, `sl.nap`, `sl.trouble`, `sl.mood`, `sl.comfort`. Applicable structured choices use existing Spanish labels. |
| 4 | Behavior, routines, accommodations, services and personal care | `pe.devInfo`, `pe.more`, `pe.routines`, `pe.angerTriggers`, `pe.frustration`, `pe.negBehavior`, `h.other`, `h.accom`, `h.serviceProv`, `po.method`, `po.assist`, `po.signs`, `po.care`. Long values point to the Spanish companion. `h.services` and other relevant responses remain there. |
| 4 | Toilet-trained choice and diaper intervals | Mark `po.trained` only for explicit yes or no. Leave the selection open for in-progress training. The form's numeric intervals and old schedule choice stay open because the application records `po.diaperAck` and care instructions without an interval or election between schedules. |
| 4 | Emergency transportation and instructions | `et.choice` selects one alternative and identifies the center in that column. `et.denyAction` appears verbatim when it fits. The complete refusal appears in the companion for every tested length. Leave both state signature and date blocks open. |
| 5 | Combined handbook acknowledgment and parent signature/date | The online record distinguishes reported receipt from pending receipt. It does not record the completed 2025 state-form acknowledgment. Both boxes and the signature/date remain open. |
| 5 | Administrator completion and annual reviews | All staff, initial and date fields remain open. Source reset control remains in place. |

The deterministic comparison checked every field reported as printed by the prior Spanish Ohio generator against the Spanish companion’s existing field coverage. The companion retains original typed or drawn signature evidence and applicable signed statements. State-form execution remains a separate step, including the signature and date on the selected transport alternative only. The Spanish original staff notice distinguishes the two state form revisions and lists attendance, open health/diet/diaper fields, handbook, signatures and administrator items to complete before care.

## Validation and release

The representative Spanish zip contains the official Spanish five-page PDF, the Spanish branded PDF, the official English two-page PDF and the English branded PDF. The local suite exercises single and two parents, independent sibling medical responses, three emergency contacts and opposite release permissions, complex allergy, medication, food and health answers, infant care and developing toilet skills, both transport choices and short, 570-, 584- and 600-character refusal instructions, accents, signature evidence and all open review fields. It compares state text coordinates and all interactive widget rectangles on each page to the source, and checks the printed field inventory against v37.

Rendered all five pages at 110 dpi with Poppler and visually inspected the letter-size result. Verified visible answers and accents, checkbox placement, the refusal cross-reference, the unfilled signature and administrator blocks, revision identifiers and page numbers. Poppler emitted fallback warnings for unused fonts named by the source AcroForm. Every page rendered and the inspected content remained legible. No physical print or live submission was made.

Under deterministic inputs, the Spanish branded report, both English counterparts, both direct English PDFs, and the French, Arabic and Swahili original document pairs matched v37 byte for byte. Targeted enrollment, PDF, translation and archival tests ran locally. Browser and Edge integration tests use isolated storage plus mock Resend and Drive to exercise four-document Spanish output, secure parent retrieval, staff attachments, English counterpart delivery, sibling isolation, exact archival hashes, placement, ownership and retry and duplicate behavior.

Release after management review is a single `submit-enrollment` Edge Function deployment with its current JWT verification and provider configuration. The Spanish revision flag is stored only for newly accepted Spanish applications. Previous applications retain their original render path. There are no frontend changes, migrations, scheduler changes or Netlify work.

The rollback source ZIP was exported from the verified v37 commit. Its SHA-256 is `424ee01c7b166e232b30510610cd9b34241da5ddedae530c96d056c0440890fb`. If rollback is required after a future publication, redeploy only the v37 `submit-enrollment` function with JWT verification enabled. Preserve already-generated PDFs, signed evidence, storage hashes and Drive receipts. Reconcile any unfinished Spanish records before resuming the corrected release, since v37 does not render the new revision flag.
