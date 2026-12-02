# Final pre-deployment smoke test

December 1, 2026. **Overall verdict: HOLD.** The repaired static release and isolated R4 enrollment flow passed their completed functional checks. No unresolved P0 or demonstrated material P1 software defect was found. Live R4 Drive and email delivery, and a known-compatible production rollback pair, remain essential unverified prerequisites.

Starting HEAD `75513eaded5a1c3b880eda3876b87288b332de36` on `release/portal-sibling-acceptance-2026-12-01`. Accepted website baseline `35e37554643999a5044996757a1c1c9e763b1aee`. Repair commit `5b9794eb544da7e678e9a40ba654c80562480159`. No production changes, enrollment submissions, bookings or migrations were made.

## Acceptance matrix

| Workstream | Result | Evidence and outstanding items |
|---|---|---|
| Website navigation and buttons | PASS | Local 150-route navigation and five keyboard menus passed. All 25 localized inquiry, tour and newsletter browser interactions passed with intercepted endpoints. |
| Internal and external links | HOLD | Static scan of 13,130 references found no missing local targets. Of 40 external destinations, 34 returned HTTP 200 after the WIC repair and six had inconclusive network results. See QA-01. |
| Fragment and hash links | PASS | No empty destinations, placeholder hashes or unresolved internal fragments in the generated link crawl. |
| Five-language presentation | PASS | Local Edge across 150 routes at 390, 768 and 1440 px, plus representative visual review. |
| Terms of Service | PASS | All five local routes loaded. Accepted copy and earlier section/link checks remain applicable. |
| Privacy Policy | PASS | All five local routes loaded. Approved copy and proposed-date labels remain intact. |
| Accessibility and Nondiscrimination | PASS | All ten local routes loaded. Prior wording, contact and navigation checks remain applicable. No broad conformance claim. |
| Cal.com scheduling | PASS | Public destination returned HTTP 200. Thirty local CTA keyboard/new-tab checks used browser interception. No booking. |
| Parent Portal downloads | PASS | All nine live approved public PDFs rehashed to their recorded values. Five locale catalogs and prior bundled download checks remain valid. |
| Parent Handbook | PASS | Active v2.6 card; earlier locally pinned checksum and approved byte distinction preserved. |
| Handbook acknowledgment | PASS | Isolated R4 recorded independent reported receipt and pending status with pinned versions, without inventing delivery. |
| Enrollment R4 | PASS | Full isolated browser/Edge/SQL flow with synthetic applications, uploads, authority, signed receipts, retries, duplicate and rate limits. Hosted function remains R3. |
| Multi-child registration | PASS | Synthetic siblings independently reviewed, signed and stored with distinct references and PDFs. |
| English PDFs | PASS | Isolated generation/text checks and page rendering of both representative forms. |
| Dual-language PDFs | PASS | Isolated Spanish original/English counterpart flow and rendered Arabic original samples. Provider routing for this run was mocked. |
| Google Cloud Translation | PASS | Live existing integration adapter, 24 HTTP 200 requests, six each for ES/FR/AR/SW. Four translated and two review-required results per locale. R4 persistence, PDF integration and fallback were isolated/mock-tested. |
| Google Drive archival | HOLD | Local R4 mocks verified per-child routing, 16 archived PDFs and retrieval/readability. No designated live test folder and OAuth refresh bundle were available. QA-02. |
| Email delivery | HOLD | Isolated R4 mocks confirmed recipient and attachment routing. Previous hosted verification confirmed the sender domain. Live provider acceptance and delivery were not tested. QA-02. |
| Confidential record protection | PASS | Isolated SQL authorization and encrypted byte checks, protected-route headers, and static credential/fixture-marker scan. Hosted private buckets and RLS were previously verified. Hosted card status was rechecked and returned disabled. This does not attest downstream provider controls. |
| Session timeout | PASS | Isolated warning at 18 minutes, expiration at 20, and blank restart after expiry or explicit end. |
| Mobile UX/UI | PASS | 450 three-width route loads yielded no horizontal overflow, broken loaded images, local HTTP failures or console errors. Keyboard menu and representative Arabic mobile and French tablet visuals checked. All 25 intercepted public-form workflows passed separately. |
| Desktop UX/UI | PASS | Same sweep and representative desktop inspection. |
| Build and regression testing | PASS | 150-page production-configured build, syntax and Edge type checks, 35 core tests, seven translation/Drive tests, ten integrated R4 groups, five-language parity, access-control and intake limits. Seventeen inquiry and tour-mailer tests passed with type checking skipped for that suite because of an inherited negative-fixture type mismatch. The enrollment function type check passed separately. |

**Acceptance count: 23 workstreams, 20 PASS, 0 FAIL, 3 HOLD.** Counts are matrix entries after repairs, not a sum of overlapping checks. Execution included 450 browser route/width combinations, 30 booking checks, 10 private-route cache checks, five keyboard menu checks, 25 intercepted form workflows, 40 external GET checks, nine public PDF checksum checks and 39 synthetic rendered PDF pages in addition to the regression suites above.

## Repair register

| Repair ID | Severity | Location | Defect and root cause | Repair | Retest | Commit |
|---|---|---|---|---|---|---|
| FIX-01 | P2 | `public/_headers`, ES/FR/AR/SW staff document routes | The unprefixed rule did not cover localized paths. Browser test saw a missing cache-control header. | Added matching localized no-store, no-referrer and noindex rules. | Ten parent/staff cache checks and all five staff header blocks passed. No authorization model change. | `5b9794e` |
| FIX-02 | P2 | `build.mjs`, five Family Support WIC links | Ohio eligibility link returned 404 in direct checks, including its canonical case variant. | Linked the official USDA WIC eligibility tool, preserving localized labels. | Replacement returned HTTP 200 and appeared in all five final generated routes. | `5b9794e` |
| FIX-03 | P2 | `supabase/tests/access-control.sql`, synthetic card-purge fixture | Fixture used database-session calendar date while purge uses Eastern time. The fixture could land on the wrong day around UTC midnight. | Calculated the fixture date in Eastern time. Production SQL and card settings were untouched. | Isolated access-control suite passed after correction. | `5b9794e` |

No significant visible redesign required before/after captures. Screenshots and synthetic render sheets were retained in the workspace smoke-evidence directory and excluded from deploy artifacts. Arabic and English PDF page sheets were visually checked for representative wrapping, signature visibility and RTL. An Arabic internal form can end with a mostly empty administrative signature page. Pagination polish is deferred as P3 with no data loss observed.

## Open items and cutover prerequisites

| ID and severity | Route or component and reproduction | Observed versus expected | Impact, dependency and decision |
|---|---|---|---|
| QA-01 · P2 | External GET of Ohio Benefits, ODJFS, Ohio Medicaid families, OCRC filing, Ohio DCY complaint and HHS complaint paths found in the generated links. | Shell received five 404s and one 403. Independent official-page checks found some of the same complaint resources, so outages were not established. | Retest affected links interactively from a normal network. Retain approved complaint text and update only a demonstrated dead destination. Not a deployment blocker by itself. |
| QA-02 · verification gate | Live R4 Drive and email. Compare the isolated provider configuration, send a synthetic R4 case and read its archive and test inbox. | Local mocks passed. No isolated Drive OAuth refresh credential plus segregated folder, or isolated Resend configuration plus designated test mailbox were provided. | Provision those test inputs securely and run one authorized synthetic sibling case. Confirm provider acceptance, delivered attachments, archive retrieval and hashes, and restricted sharing. Blocks full production acceptance. |
| QA-04 · recovery gate | Production Netlify deploy and Supabase R3 references in the approved cutover runbook. | A compatible static/function rollback pair has not been demonstrated. | Verify the rollback pair before opening production submissions. Preserve the existing forward migration order, R3 history and queued R4 evidence. Blocks cutover. |

The center still needs to confirm actual developmental screening and DCY reporting practices and delivery of the required written information. This is an operational prerequisite to completing regulated enrollment. No new page or PDF was created. Keep payment-card collection disabled. Obtain separately authorized cutover and credits. Follow the paired function/site sequence and rollback in the [accepted runbook](FINAL_RELEASE_STABILIZATION.md).

**Recommended management decision:** accept the targeted repairs and hold cutover until the isolated live-provider case and compatible rollback checks pass. Resolve the inconclusive external-link coverage with a short targeted retest.
