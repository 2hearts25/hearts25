# H2H-07 v1.2 enrollment release

The candidate uses contract `PPC-2026.12-R5` and form `1.3.0-E2`. It uses the five existing hosted H2H-07 v1.2 PDFs. The archived acknowledgment binds the applicant's edition, document language, object and SHA-256 to the signed choice. The unable-to-open choice records pending receipt.

## Publication sequence

1. Keep the Netlify hold in place until management authorizes publication. Keep production on the existing site while reviewing the build and source checksums.
2. After authorization, deploy only the candidate Supabase `submit-enrollment` function with JWT verification enabled. Leave `H2H_ENROLLMENT_R5_ENABLED` unset or false while checking that the existing R4 application remains compatible.
3. During the authorized publication window, set `H2H_ENROLLMENT_R5_ENABLED=true` and publish the matching static build. Both R4 and R5 requests are accepted during the transition. No database migration is required.
4. Check the localized H2H-07 links and record a new synthetic R5 receipt with an authorized test address. Keep signed R4 acknowledgments and their existing PDFs under their original version.
5. If required, restore Netlify deployment `6b0fbdeb2f987b80224e32f1` first. The candidate backend continues to accept R4 and can process records already signed under R5. Disable R5 intake only after returning the frontend to R4.

Drive archive activation is independent. Set the existing four archive settings through the authorized Supabase project using the renewed `drive.file` grant and the existing Confidential Enrollment Records root. Use the cutoff `2026-11-24T00:00:00-05:00`. The existing sweep archives saved PDFs. Verify receipts and retrieved SHA-256 digests against Supabase. Leave R5 activation, retention and intake controls as configured for the current website during this archive recovery.

## Focused verification

Run `node enrollment/test/sibling-e2e.mjs --withdrawal-only` with the existing isolated browser test dependencies. Run `node enrollment/test/check-server-parity.mjs` after building the site and syncing Edge Function sources.
