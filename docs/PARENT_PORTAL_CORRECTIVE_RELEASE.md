# Parent Portal corrective actions and release handoff

December 1, 2026

## Public Supabase Storage

The production project is `zebeclcvrdmisnxkwode`. Unauthenticated checks returned HTTP 200 for both internal objects and for `Family Allergy Guidance.pdf`. The connected Supabase tools expose no Storage object removal action. A secure archival copy and deletion are pending. The accepted local portal excludes both internal links and continues to use Family Allergy Guidance.

1. Sign in to the Heart 2 Heart production project. Open **Storage → Files → Family docs**. Confirm the project reference above. [Open the production Storage dashboard](https://supabase.com/dashboard/project/zebeclcvrdmisnxkwode/storage/buckets).
2. At the bucket root, select `Allergy Management and Emergency Care Plan.pdf` and use **Download**. Repeat for `Translated Agreements Approval.pdf`. Save both in management’s access-restricted internal records location. Open both copies, verify they are readable and compare their SHA-256 hashes with the values below. If a checksum differs, verify the current version before deletion. [Supabase download instructions](https://supabase.com/docs/guides/storage/management/download-objects).
3. In **Family docs**, select only the two exact filenames above. Use **Delete** from the file action menu or selected-files toolbar and confirm the displayed filenames. Leave `Family Allergy Guidance.pdf` present. [Supabase object deletion instructions](https://supabase.com/docs/guides/storage/management/delete-objects).
4. Refresh the listing and confirm both exact filenames are gone. From a signed-out browser or unauthenticated GET, test both original public object URLs and fresh cache-busted variants. Both should return an error without serving PDF bytes. If a cached URL still serves a PDF, recheck after cache invalidation. Confirm Family Allergy Guidance still returns a readable PDF.

| Public object URL | Previously verified SHA-256 |
|---|---|
| `https://zebeclcvrdmisnxkwode.supabase.co/storage/v1/object/public/Family%20docs/Allergy%20Management%20and%20Emergency%20Care%20Plan.pdf` | `1389f07a16330ba9c49cc511992f84e6e5d45f45914b624cd546be7c9ea6b3db` |
| `https://zebeclcvrdmisnxkwode.supabase.co/storage/v1/object/public/Family%20docs/Translated%20Agreements%20Approval.pdf` | `0b875dafed6dac223191a1a58d2e105601496355e1fb4ac6a77dbc3c4346bd6c` |

## Withdrawal and Termination

- The public H2H-07 v1.2 combines family withdrawal and center termination policy with administrative instructions. Family-facing provisions include notice and fee rules, termination grounds and protections, review and payment resolution, temporary exclusion and safety, exit support, final statements, and refunds. The operational workflow includes staff coaching and case documentation, licensing and incident reports, internal sign-offs, and secure record retention.
- The separate management review draft retains the family-facing provisions from both pages and removes staff workflow instructions. Approve its wording, assign a publication revision and effective date, and confirm whether it will have a separate public object. Production v1.2 remains untouched under this assignment.
- Existing enrollment evidence identifies the v1.1 policy and its existing options, including the no-access path. Obtain the exact approved v1.1 source if it is to be provided again. Any adoption of a new edition for future acknowledgments needs explicit version approval, a verified document association and preservation of existing signed records. The local link stays held.

## Handbook and other document decisions

- **Parent Handbook H2H-01 v2.6.** The shared card stages the English object name and revision for all five locales. Its status remains pending and its effective date is unset. Management must confirm the final PDF and its actual effective date before switching the shared card to available. The PDF identifies Cleveland Public Library — South Branch, 3096 Scranton Road as the primary location, as management confirmed. It describes Horizon Education Centers — Market Square Center as proposed and inactive pending host agreement, verified capacity and safe access. The handbook PDF already responds publicly by URL. No handbook wording or PDF changed.
- **Developmental Screening Disclosure.** Supply the final approved dated parent-facing H2H disclosure, with the approved screening tool and population, schedule, administrator or responsible role, handling and communication of results, follow-up and applicable consent and child-level reporting practices. Confirm the effective date and the delivery or acknowledgment requirement. Obtain the center’s answers for any operational fields left open in its source.
- **Translated Agreements Appendix.** Supply the approved dated parent-facing appendix, its exact agreement revision and language mapping, and the approved language files if they exist. Confirm the publication scope, effective date and which wording governs. Keep internal approvals and reviewer records restricted.
- **Emergency Reunification.** Supply or approve the final family H2H-14-F edition and its effective date. Confirm the notification and pickup instructions in that edition, and either confirm the proposed secondary host’s agreement, access and capacity or explicitly keep it inactive. Primary site approval is confirmed above.
- **Transition Within Center.** Supply the final approved H2H-04 v1.2 and confirm the effective date for receipt use, how v1.2 should be identified in future receipt evidence, and the correct treatment of existing v1.1 evidence. The publicly reachable v1.2 contains a blank individual transition agreement. The local portal and receipt link stay pending.
- **Ohio Appendix C.** The state-issued downloadable copy and five cards were preserved.

## Website Privacy Policy

Commit `f4bc488` is an ancestor of the accepted portal commit and already supplies ten sections in all five locales. The separate post-reconciliation addendum had not been incorporated as a new policy revision. The attachment supplies the instructions only. The latest management-approved source, including the definitive wording, revision, effective date and any approved PDF, is still needed. The existing copy labels December 1, 2026 as proposed. Exact fidelity to a newer source and final readiness for Google OAuth Branding remain unverified.

The existing five-language policy text is byte-identical to the policy at `f4bc488`. It already covers enrollment and portal services, signed authorizations, analytics, Google Cloud Translation, Google Drive, file-specific access, Limited Use, retention, optional marketing and confidentiality. This correction adds localized in-page links from the Parent Portal, enrollment and application pages, and parent and family resource pages using existing approved labels. Existing footers, Terms cross-links and the canonical `https://hearts25.com/privacy/` were preserved. No policy text, Terms text, translations, integrations or acknowledgment wording changed.

For the final review, confirm the approved copy against operational settings and procedures in use at release, including archive availability and authorized access, translation behavior, retention, and actual analytics and communications behavior. Any new translated legal wording requires independent linguistic review.

## Branch consolidation and verification

The correction is on `feature/enrollment-dual-language-pdfs-v1` in a separate checkout. `feature/sibling-enrollment-v1` still has uncommitted implementation files in its checkout. The separate enrollment-release checkout on `feature/enrollment-completion` also remains independent. Review and commit sibling work when accepted. Then compare the accepted branch histories and assemble a dedicated release candidate from their verified commits. Resolve any overlapping enrollment UI, policy-link or manifest changes without changing prior signed evidence. Rebuild, rerun scoped tests, and issue a new checksum from the consolidated commit. The current ZIP covers only the Portal branch.

The GitHub read-only check found no remote refs for the Portal or sibling branch. The separate enrollment-completion remote ref was `40cceae8b0d94f88df0af9d28bffc40ac96d74d4`. No push occurred. The repository configuration and commit markers alone cannot establish that a push to a new branch rules out Netlify production, branch or preview builds. Obtain authoritative trigger confirmation before pushing. No Netlify access or settings changes occurred.

Local build generated 150 pages. Enrollment core passed 35 tests, five-language string coverage passed, and frontend/backend parity passed. Edge verified 15 privacy viewport/locale combinations, all ten headings and Google policy links in each locale, canonical and alternate metadata, 30 body and footer link checks, five Appendix C downloads, pending handbook links and the privacy sitemap. Earlier portal viewport and Supabase download verification still stand. Full regression remains outstanding because the existing harness references Linux-specific Deno and PDF dependency paths and the `enrollment/test/sig-sample.png` fixture is missing.
