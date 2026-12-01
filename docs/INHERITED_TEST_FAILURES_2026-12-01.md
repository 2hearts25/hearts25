# Six inherited test failures

Release dated December 1, 2026. Suites run November 30, 2026 on commit `1dd92e3`, offline, with synthetic data only. Later commits add documentation and one verification script; they change no product code.

Each failure shows the same signature on the baseline `9007f75`, the multilingual commit `63702a0` and this release. No test was suppressed, skipped or weakened. **Every waiver below is proposed. None is approved until management accepts it.**

## QA-01a `tools/check-site.py`

* **Observed:** `AssertionError` at line 39. It requires exactly one form with `data-kind` on `/enrollment/` and `/contact/`.
* **Cause:** the test asserts the pre-1.2 inquiry-form markup. `/enrollment/` is now an information page.
* **Covered elsewhere:** `check-v120.py` and `e2e-info.py` passed.
* **Remaining risk:** the script stops at this assertion, so any check after it does not run.

## QA-01b `tools/check-registration.py`

* **Observed:** `KeyError: 'data-kind'` at line 21.
* **Cause:** `/register/` is now the JavaScript enrollment application, so the old form attribute does not exist.
* **Covered elsewhere:** `e2e-ui-v130.py` (five languages) passed.
* **Remaining risk:** as above.

## QA-02 Tour mailer test, type-checked

* **Observed:** `TS2353` at `receiver_test.ts` line 134: a test object has an extra `reference` property.
* **Cause:** the test fixture does not match the declared type.
* **Covered elsewhere:** the same 11 tests passed without type checking; every function entry point type-checks.
* **Remaining risk:** this test file is not type-checked.

## QA-04 `enrollment/test/e2e-function.mjs`

* **Observed:** six checks pass; the next expects `pdf_status` `generated` and receives `pending`. The log shows `rpc contact_capture_p4 404`.
* **Cause:** its mock implements only four database calls. The current function makes many more, including the one that returned 404. Which missing call leaves the status pending was not isolated.
* **Covered elsewhere:** `e2e-v130.mjs` (real function, real SQL, 27 checks) passed, including acceptance of the older 1.2.0-E1 format with exactly two PDFs and the original emails.
* **Remaining risk:** this older harness no longer tests anything past that point.

## QA-05 `enrollment/test/e2e-ui.py`

* **Observed:** the run stops at the health step (one required item) and times out waiting for Review.
* **Cause:** it enters 1.2.0 sample data into the 1.3.0 form, which requires fields the sample lacks. The November 30 closeout record reports 86 of 86 checks passing against production source `01816e3`; that run was not repeated here.
* **Covered elsewhere:** `e2e-ui-v130.py` passed in five languages through Review, signing and submission.
* **Remaining risk:** low. The test is obsolete for the current form.

## QA-06 `enrollment/test/e2e-lang.py` (cause now established)

* **Observed:** 30 checks pass and 12 fail (earlier reports said 13, which counted the summary line). All six runs stop at the health step: the field "topical product authorization" is required.
* **Cause:** the test is written for the 1.2.0 form: old sample data, old step navigation and an old database mock.
* **Method:** diagnostic copies changed only the test's inputs and plumbing, one layer at a time. No assertion line changed.

| Diagnostic copy | Change | Result |
|---|---|---|
| 1 | Current-form sample data; stops before submission | Gets further, still stops before Review (12 failed): the old harness skips the new steps |
| 2 | Plus 1.3.0 step headings and optional payment screen; stops before submission | 96 passed, 0 failed; all six runs reach Review |
| 3 | Plus the current-form backend (real function, real local SQL); runs to completion | 175 passed, 0 failed, including both PDFs, native-language answers, Arabic text and emails |

* **Conclusion:** the failure does **not** affect the current enrollment workflow. The diagnostic copies skip document uploads, which `e2e-ui-v130.py` covers.
* **Remaining risk:** until the repository test is updated, it gives no signal. Updating it was not part of this authorization.

## Also not run

`e2e-live.py` and `e2e-live-forms.py` contact the live site and were not run.
