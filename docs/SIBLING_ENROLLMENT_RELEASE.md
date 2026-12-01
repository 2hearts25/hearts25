# Sibling enrollment local candidate

## Source and concurrent development

The clean starting commit was 331211d6c76fd118dfef4cc4467769d59dc0cffa in the hearts25-dual-language checkout. The required ea41b6c commit is an ancestor. Development is on feature/sibling-enrollment-v1.

The read-only GitHub check found release/reconciled-2026-11-30 at bf24bad85604440a30a5af3f801fe954569d7c03. The histories diverge at 92a6f50. The remote release has a different Privacy Policy source, requires matching media versions, and has a broader consent-wording migration than the one inherited by the local consolidated baseline. The migration files overlap in staff newsletter, communications and emergency-email functions. The remote migration additionally covers verified links, unsubscribe and provider delivery events.

The separate local Parent Portal worktree is at dbce867bc18c71dce4b925aa2f8deb8ed228d2cf. Its own closeout calls for consolidation after sibling acceptance. The separate enrollment-completion checkout is at aea2229b0ee09cc247b268bd3171707f35b22234. Its media-consent work and the remote release render the approved disclosure. This candidate renders that same disclosure from the existing locale dictionaries and sends the local baseline media version. Consolidation still requires management to identify the governing privacy source and consent migration and approve the reconciliation of the local release lines.

## Implementation and modified files

- public/assets/enrollment/app.js, app.css and enrollment/sibling.mjs implement accepted receipts, editable family reuse, independent confirmation, fresh sibling drafts, cancellation, finish and inactivity handling.
- enrollment/sibling-copy.mjs and the [linguistic review entry](SIBLING_ENROLLMENT_LINGUISTIC_REVIEW.md) inventory the five language variants. The [field inventory](SIBLING_ENROLLMENT_FIELD_INVENTORY.md) classifies the complete canonical form, including the repeater columns and signing state.
- build.mjs ships the new browser modules and makes the legacy receipt URL public-copy only. public/assets/inquiry.js removes the old browser-storage reader for enrollment references.
- enrollment/test/sibling-e2e.mjs tests the built website, the existing Deno Edge Function, PostgreSQL migrations under PGlite and local provider mocks. enrollment/test/mock-drive.mjs supports the existing Drive folder lookup. enrollment/test/serve.mjs supports Windows paths and applies the existing no-store headers to enrollment routes. enrollment/test/e2e-ui-v130.py now waits for the inline receipt. README.md records the new timeout.

## Session security and duplicate decisions

The application keeps the draft, an explicit allowlist projection of the latest accepted application and an in-memory list of child names and durable references. It requires the endpoint's structured 201 response with ok=true and a correctly formatted reference, excluding the honeypot reference. It never serializes family reuse state or the receipt list to device storage or navigation state.

Every sibling starts with a new UUID, blank signing state, independent uploads and empty validation state. Category B section confirmations block progression and submission and are invalidated on relevant edits. The legal-authority check is fresh for each sibling. A separate fresh choice controls whether a second guardian applies. The signed disclosure, communications choices and canonical payload are captured independently for every child.

The active application uses elapsed wall-clock time. An 18-minute warning opens a keyboard-accessible modal with a two-minute countdown. Trusted user activity before the warning and explicitly continuing from the warning reset the timer. Network, rendering, and upload callbacks leave the timer alone. Visibility, focus and resume events recheck the deadline. Finish, End Session, expiration and pagehide clear the draft and receipts. Pageshow clears restored pages. Enrollment controls disable autocomplete and the routes retain no-store. Canceled uploads use their application-scoped abort signal. Existing server cleanup handles any already-staged but unsubmitted files. Expiration clears the visible state and invalidates outstanding handlers without aborting a submission already in flight.

Rapid submit actions share one in-flight request. Ambiguous failures offer a manual retry with the exact serialized payload and same UUID. Explicit validation rejections can return to editing. Accepted application payloads never reenter the editor. A sibling confirmation refuses a reference already shown in that session.

The existing SQL first checks idempotency key, then deduplicates on the contact key plus the child's first name, last name and birth date over 24 hours. Twins with distinct names and the same birth date, contact, address and program can receive different references. Two children with identical full name, date of birth and contact cannot be distinguished by the existing secondary check. Existing limits permit five applications per contact and ten per network source per hour. The browser imposes no sibling-count limit. These backend behaviors are inherited.

The schema contains infant-specific feeding and existing sleeping/care requirements. It does not define a separate safe-sleep acknowledgment. Any new requirement belongs to the approved canonical form and policy scope.

## Local verification

The complete website build generated 150 pages across five locales using a synthetic public-key fixture. Existing checks passed for 35 canonical core cases, seven translation and Drive cases, 471 enrollment translation keys, website/Edge parity and all built-site acceptance checks in tools/check-v120.py.

The Windows setup could not start the original e2e-ui-v130.py and e2e-v130.mjs runners. The bundled Python lacks Playwright, and the Node runner requires a Linux-specific PostgreSQL harness and dependencies. The Chromium replacement runs the unchanged function through Deno against the real migrations under embedded PostgreSQL, with loopback-only gateway, storage, email, translation and Drive fixtures. It uses a controlled browser clock and a persisted-pageshow simulation. It exercises real browser Back and Forward as a separate check. Physical devices and an actual browser tab suspension were outside the run.

To reproduce, build with an anon-role development fixture and run node enrollment/test/sibling-e2e.mjs with Node 24, Chromium, Playwright, Deno with cached dependencies, PGlite, @cantoo/pdf-lib and pdfjs-dist. H2H_CHROMIUM_PATH optionally selects a local Chromium binary. The test requires loopback networking and uses ports 8894, 8899, 9494 and 9495.

### Targeted acceptance results

All eight groups in the final sibling acceptance run passed using synthetic data.

| Requested cases | Observed evidence |
| --- | --- |
| 1–7 | One English application through Finish and a clean shared-device restart. Three successive Spanish applications, with the two-child checkpoint, twins, canceled draft, ordered unique references and previous saved answers verified. |
| 8–15 | Distinct allergy, diet, custody, pickup, surname and guardian data. Affirmative family review and invalidation after editing. Preschool-to-infant transition required fresh feeding information and started with blank sleep answers. Upload session tokens and file IDs differed. Signed payloads and consent fields were independent. PDF text excluded the other children's selected medical, dietary and custody values. |
| 16–25 | Blank device restart, browser Back/Forward, refresh, navigation away and simulated restored-page event. Keyboard warning focus, countdown, explicit Continue and End. A simulated elapsed-time jump cleared the interface while the real local backend completed the accepted request. Duplicate activation, lost-response same-key retry and the stale form response were verified. |
| 26–32 | Four PDFs per Spanish child and two for each English application. Arabic RTL at mobile width and French and Swahili warning flows. Local mock messages and archive receipts were per child, including accented names. A single contact and newsletter subscription persisted across conflicting choices, and the existing operational email grant was preserved. Keyboard operation and desktop, tablet and mobile-width Chromium layouts passed. |

The archive run verified 16 distinct stored PDF receipts across five applications. The English counterpart jobs delivered through their existing local workflow without administrative approval. These results cover the configured local fixtures.
