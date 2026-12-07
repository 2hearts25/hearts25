# Enrollment approval release closure

## PRE-01 Production acceptance

1. Exercise the complete approval, delivery, replay and status transition in the isolated acceptance suite. The fixtures and mocked provider endpoints stay local. Exercise the production migration’s synthetic-record rejection in the same suite.
2. After the additive migration and matching deployments, keep the approval flag off during the first production smoke check. Verify the staff page, its privacy headers and the public gateway JWT requirement. Verify an ordinary same-origin API request cannot act while approval is disabled. Check that approval has created zero issuance or status changes before activation.
3. After the release gates pass, set the approval flag and cutoff together. Record the cutoff and deployment versions. Submit no fictional enrollment in production. Leave pre-cutoff records out of automatic issuance and leave their disposition with the Director.
4. The first genuine application submitted through the ordinary parent workflow after the cutoff is the production end-to-end case. Wait for the Director’s actual enrollment decision and confirmed start date. The Director verifies receipt in the configured inbox, previews the link, checks the record and intentionally confirms when ready. Record only restricted operational evidence. Verify one dated approval and confirmation, expected child status and the existing document and Drive associations. Confirm a subsequent preview no longer offers another approval. Use a second language or sibling case only when one arrives through ordinary intake.
5. If a genuine application has yet to arrive or the Director has yet to decide, record production end-to-end acceptance as pending. If a mismatch could affect genuine records, disable the approval flag while preserving the original cutoff, approval evidence and all existing records. Reconcile unresolved cases before resuming.

## PRE-02 Approval links missing from intake

Watch Edge Function warnings for `enrollment_approval_intake_link_omitted`. The event carries the application reference and a fixed reason. `issuance_error` means the flag lookup or issuance threw. `click_tracking_unconfirmed` means the safety assertion is missing or false. `no_link_issued` requires reconciliation because both expected exclusions and invalid configuration can return no link. Intake and family delivery proceed through their ordinary paths.

At activation, daily during rollout, and after an issuance or configuration incident, the restricted database operator runs [the read-only worklist](deploy/enrollment-approval-recovery.sql). It finds genuine post-cutoff applications with generated PDFs and sent intake, a still-pending linked child, and no approval issuance at the child’s current status revision. The query works even when a warning ages out. Parent submission does not depend on the worklist.

Reconcile the worklist and alerts against the application, Director inbox and the Resend intake receipt before reissuing. A provider may have accepted a message before its receipt was recorded. Where an issuance row already exists, inspect delivery and expiration before replacing the link. A historical, synthetic, active or otherwise ineligible application is outside this procedure. Do not rerun intake or email the family to recover a Director link.

After resolving the error, use the existing authenticated [Director reissue procedure](ENROLLMENT_APPROVAL_HANDOFF_2026-12-06.md#existing-pending-children) with the verified reference, linked child ID and one fresh request UUID. Reuse the same UUID during the 23-hour retry window. After that window, reconcile provider acceptance before issuing a replacement. Verify acceptance to the Director and that the worklist item clears. Keep the reference and provider receipt in the restricted operations record.

## PRE-03 Acrobat Reader verification

The English DCY 01234 (Rev. 7/2026), page 2, and Spanish DCY 01234-SPA (Rev. 7/2025), page 5, passed in the installed Adobe Acrobat Reader application (64-bit, 26.3.22110.0). On a synthetic copy in each language, typed the administrator signature and date and the administrator initials and date for one annual review. Saved locally, closed the file, reopened it in Acrobat, and verified that the entries and the original parent signature and date were visible. The Spanish name retained its accents. Both saved PDFs passed qpdf structure checks. The other annual-review fields are covered by the automated fillable-form suite. The check used the built-in text fields.

## PRE-04 Translated R4 review

Compared Spanish, French, Arabic and Swahili against the management-approved English master in the [signature handoff](DCY_01234_SIGNATURE_FINAL_HANDOFF_2026-12-06.md#approved-wording-english-master-five-languages-implemented). Checked the affirmative receipt-and-review statement, the follow-up option, the helper, and the e-signature certification and authorization for the application and corresponding DCY 01234. Revised all four follow-up options to clearly apply when either receipt or review is outstanding. Narrowed the Swahili e-signature addition to the acknowledgments from the enrollment process. The production evidence count for wording R4 was zero at the preflight check.

Management accepted the technical and semantic review for publication. Independent review by fluent human reviewers of the exact Spanish, French, Arabic and Swahili release text, including legal register, remains a post-release item. No human translation review was performed as part of this closure.

## PRE-05 Synthetic production archive routing

Management deferred a new synthetic production archive-routing exercise. Do not submit new fictional applications in production. The approval migration retains the synthetic-record exclusion. The local fixtures cover archive isolation, and the first genuine post-cutoff application and the Director’s ordinary decision will supply live end-to-end acceptance. Do not generate or accelerate an approval for this check.

## PRE-06 Supplemental fixture synchronization

The first consolidated supplemental run reached its Master Child Record assertions before all fixture application links existed. A retry passed all eight backend groups, including matched filing, unmatched reconciliation, duplicate protection, private encrypted storage, and retirement of the synthetic test route. The test now waits for all five fixture links explicitly. This synchronization change is confined to the regression harness. Public supplemental intake uses the ordinary enabled path, and matched filing requires the same record partition. No test-only control is used by genuine submissions.

Before independently enabling supplemental intake, verify the deployed form and JWT-protected backend, confirm the enrollment-upload and child-record flags are enabled, confirm both storage buckets are private, and check the supplemental backlog and retired test path without submitting a production application. Keep synthetic production fixtures out of acceptance. Drawn administrator signatures remain an optional follow-up under PRE-03.

## Production configuration and release state

| Check | Result |
| --- | --- |
| Sending and Director routing | Resend reported verified sending and click tracking off for `hearts25.com`. A delivered intake envelope confirmed `hello@hearts25.com` and `hearttoheart3095@yahoo.com`. |
| Canonical origin | `https://hearts25.com` served HTTP 200 from Netlify. The live enrollment function returned HTTP 204 to an OPTIONS preflight with the same allowed origin. |
| Netlify target | `heart-to-heart-enrichment`, site `2c0a0593-ea18-4f4f-88bc-dd30a5d39ac5`. Current production deploy `6b1381e34f5d40118a6a29f2` is ready and was published by manual API upload. It has zero Netlify Functions or Edge Functions. |
| Candidate build | `netlify.toml` specifies `node build.mjs`, `dist` and Node 22. The manual production build injects the verified public anon JWT for the existing Supabase project. |
| Approval security | The production Supabase dashboard stored `H2H_APPROVAL_RESEND_CLICK_TRACKING_DISABLED=true`. The stored SHA-256 digest matched `true`. There was no `H2H_APPROVAL_LINK_DAYS` override, so the release uses 30 Eastern calendar days. |

The targeted regression passed all seven local approval groups, including the forced issuance outage, operator recovery and synthetic-child exclusion. The R4 and fillable PDF suites passed 209 and 97 checks respectively, with local PDF font warnings. Deno type checking, localization coverage, site-to-function wording parity and `git diff --check` passed.

### Cutover checkpoints

- Database baseline: supplemental migration `20261206202639` and child-record migration `20261206205901` are present. Both genuine records are pending. The approval flag is absent before migration, and supplemental intake is off. Capture the flags and existing record associations before and after cutover without logging family data.
- Edge baseline: JWT-enabled `submit-enrollment` v44, source `d8635c9e2ece83b3128ede7a4ec539d8c881b4bb`, provider bundle digest `63b83fe6a298b80be5b998eda80ccfa897fcaa5d2f3357119e65bf4ac88d3259`.
- Website baseline: Netlify production deploy `6b1381e34f5d40118a6a29f2` on the existing site. The published deploy is the website checkpoint. Retain the additive schema and preserve status revisions, original documents, approval evidence and Drive associations during recovery.
- Set the production Edge assertion only after the verified Resend setting. Preserve the 30 Eastern calendar day duration. Deploy the exact consolidated Git revision on both surfaces, keep approval off during the compatibility checks, then set the approval flag and cutoff together. Activate supplemental intake only after its independent checks pass.
- The first genuine post-cutoff application and the Director’s ordinary decision supply final production acceptance. Genuine end-to-end acceptance can remain pending after publication.
