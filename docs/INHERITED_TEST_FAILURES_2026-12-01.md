# Six inherited test failures

Release dated December 1, 2026. Full run and diagnostics: November 30, 2026, on product code at commit `f8eba13`, offline, with synthetic data only. Later commits change release documents only.

**Full run: 33 suites, 27 passed, 6 failed.** The six failures stop on the same error on the baseline `9007f75`, the multilingual commit `63702a0` and this code. No test in the repository was suppressed, skipped, weakened or edited to produce a pass.

## Waiver basis

Management stated that it accepts individual waivers where current functionality has been adequately verified. The status below records whether that condition is met for each item, and the evidence. A waiver covers the old test only; it does not cover any future change to the same feature.

| ID | Test | Why it fails | Alternative coverage | Waiver condition |
|---|---|---|---|---|
| QA-01a | `tools/check-site.py` | Expects one form on the contact and enrollment pages; a footer newsletter form was added | Rules checked one by one; 100 of 100 form checks | Met |
| QA-01b | `tools/check-registration.py` | Expects a static registration form; registration is now an application | Rules checked one by one; five-language application tests | Met |
| QA-02 | Tour mailer test, type-checked | One test object has a property the test's type does not declare | 11 of 11 tests pass type-checked in a diagnostic copy | Met |
| QA-04 | `e2e-function.mjs` | Its mock lacks the database call that records PDF status | 19 of 19 pass with the mock completed; `e2e-v130.mjs` | Met |
| QA-05 | `e2e-ui.py` | Enters old-form sample data into the current form | 82 of 86 pass with current data; 4 expect the old version number | Met |
| QA-06 | `e2e-lang.py` | Written for the old form | 175 of 175 pass with current data and backend | Met |

"Diagnostic copy" means a throwaway copy that changes the test's inputs or stand-in services. No assertion line was changed. Scripts, differences and logs are in the release package under `qa-evidence/diagnostics/`. They are evidence and are not part of the repository's tests.

## QA-01a `tools/check-site.py`

* **Observed:** `AssertionError` at line 39: exactly one form on `/enrollment/` and `/contact/`.
* **Cause:** each of those pages has two forms, the inquiry form and the footer newsletter sign-up. An earlier version of this document gave a different cause; this one replaces it.
* **Effect:** the script stops there, so later rules did not run.
* **Rules checked one by one on all 145 pages:**
  * Pass: page language and direction, language links, internal links (9,550), image text and files, inquiry success page, no child-name field, program links, tour canonical link, "Coming Soon" labels, "FREE for families".
  * Superseded, lines 39 and 51 to 53: the form count, and the tour form's former Netlify hosting and field names. The tour form now posts to the `website-inquiry` function.
  * Superseded, line 57: the words "APPLICATION FEE WAIVED". The offer has read "FREE ONLINE APPLICATION — NO APPLICATION FEE" since release 1.1.0-P1 (commit `dec1799`), with translations on the four other languages' pages.
* **Forms:** contact, enrollment, tour and information forms in five languages, submitted in a browser to the real `website-inquiry` function and a local database: 100 of 100 checks (empty form refused, accepted with 201, confirmation page, language and consent in the request, no script or content-security errors).
* **Remaining risk:** the repository script gives no signal until updated. Email delivery for these forms was not exercised.

## QA-01b `tools/check-registration.py`

* **Observed:** `KeyError: 'data-kind'` at line 21.
* **Cause:** `/register/` is now the JavaScript enrollment application.
* **Rules checked one by one:** confirmation page not indexed, home page links to registration, and the application mounts: pass in five languages. Lines 21 and 25 (static form attributes and six static required fields) no longer apply.
* **Covered:** `e2e-ui-v130.py` submits the application in five languages. The diagnostic copies under QA-05 and QA-06 confirm that an empty required step is blocked and that the confirmation page shows the reference number.
* **Remaining risk:** as above.

## QA-02 Tour mailer test, type-checked

* **Observed:** `TS2353` at `receiver_test.ts` line 134: extra property `reference`.
* **Cause:** the test data does not match the type declared in the same test file.
* **Covered:** in a diagnostic copy, one type annotation on that line lets all 11 tests pass with type checking on. All 11 also pass in the repository without type checking, and every function entry point type-checks.
* **Remaining risk:** in the repository, this test file is not type-checked.

## QA-04 `enrollment/test/e2e-function.mjs`

* **Observed:** six checks pass; the next expects `pdf_status` `generated` and receives `pending`.
* **Cause (now isolated):** the function records PDF status with `enrollment_mark_p2`. The test's mock implements only `enrollment_mark_p1`. The `contact_capture_p4 404` line in the log is a second gap in the mock and is not what stops the test.
* **Covered:** with the mock answering both calls, all 19 checks pass. `e2e-v130.mjs` (real function and database scripts, 28 checks) also passes, including the older 1.2.0-E1 format.
* **Remaining risk:** the repository harness tests nothing past the sixth check until its mock is updated.

## QA-05 `enrollment/test/e2e-ui.py`

* **Observed:** the run stops at the health step (one required item) and times out waiting for Review.
* **Cause:** it enters 1.2.0 sample data into the 1.3.0 form.
* **Covered:** a diagnostic copy with current sample data, current step names, the optional payment screen, and stand-ins for two offline services: 82 of 86 checks pass across English, Arabic and Spanish on desktop and phone. This includes blocked empty steps, error markers, review contents, nothing stored on the device, signatures, parent 2 choice, confirmation page and no script errors. The other 4 are one check per run that expects form version `1.2.0-E1`; the request correctly carries `1.3.0-E2`, with the media and contract versions. `e2e-ui-v130.py` passes in five languages.
* **Remaining risk:** low. The repository test is outdated.

## QA-06 `enrollment/test/e2e-lang.py`

* **Observed:** 30 checks pass and 12 fail. All six runs stop at the health step: "topical product authorization" is required.
* **Cause:** old sample data, old step navigation and an old database mock.

| Diagnostic copy | Change | Result |
|---|---|---|
| 1 | Current-form sample data; stops before submission | 78 passed, 12 failed: the old harness skips the new steps |
| 2 | Plus current step headings and optional payment screen; stops before submission | 96 passed, 0 failed |
| 3 | Plus the current backend (real function, local database); runs to completion | 175 passed, 0 failed, including both PDFs, native-language answers, Arabic text and emails |

* **Covered:** the diagnostic copies skip document uploads, which `e2e-ui-v130.py` covers.
* **Remaining risk:** the repository test gives no signal until updated.

## Also not run

`e2e-live.py` and `e2e-live-forms.py` contact the live site and were not run.
