# H2H-STRIPE-01 | Website integration handoff
14 December 2026 · Sandbox contract draft · Integration blocked pending deployment and acceptance

## Boundary
No deployed or verified H2H payment URL yet. Do not wire production pages. The candidate path is /functions/v1/h2h-stripe/{action} on a dedicated test project. Use server-to-server POST with application/json and Authorization Bearer containing the signed-in Supabase user's access token. Browser CORS, a trusted guardian identity link, test project, customer provisioning, staff roles and return routes are pending. Never expose server credentials. Enrollment must work without payment registration. Keep financial_card_collection off and omit all legacy card fields.

## Contracts
All identifiers except Stripe IDs are UUIDs. USD amounts are integer cents. Only the verified guardian may access their family. No client-supplied balance, customer ID, fee, payment method or redirect URL. Never send bank details, card fields, child names, PFCC status or sensitive notes to Stripe.

| POST action | JSON fields | Success |
|---|---|---|
| setup | family | 201 {attempt,url} |
| pay | family, due | 201 {attempt,url} |
| list | family | 200 {dues:[{id,plan,family,due_on,cents,remaining}],receipts:[{receipt,due,cents,posted,source}]} |
| consent | family, plan, registration (successful setup attempt), agree true, terms "sandbox-v1" | 200 "ok" |
| revoke | family, plan | 200 "ok" |
| statement | family, year | 200 {year,currency,paid_cents,provider,status} draft only |
| record | family, due, source (cash/check/waiver), cents, reference (unique posting UUID) | 200 receipt UUID, staff only |
| auto | mandate, due | 202 {attempt,status}, private test worker only |
| webhook | signed Stripe event | 200 handled, duplicate or review |

Send users to the returned Stripe-hosted URL. Registration stores a token reference after verified success. Keep the attempt ID for later consent. No implicit autopay. Before enabling consent, show the applicable plan amount, frequency, first date, payment method, cancellation process and ACH mandate in the selected language. Obtain separate affirmative consent and retain a versioned copy with delivery evidence. Plan revisions must invalidate earlier consent before activation. No automatic retries or catch-up collections. Hardship suspends automatic selection.

PAY NOW reserves the full outstanding installment. Return currently goes to the homepage. Never treat a redirect as a receipt. Refresh list after settlement. A pending balance can still appear due. A status endpoint, payment lock display, failure messaging and setup verification UI are required before launch. For 400 correct invalid input, 401 reauthenticate, 403 stop, 404 check route, 405 use POST. On 503 or timeout do not retry a charge. Staff must reconcile the attempt and Stripe object first. Add differentiated conflict errors and recovery for stranded reservations before release.

Staff should match Dashboard payments against customer, amount, currency and obligation with a unique intent, then approve unmatched records in a future reconciliation queue. Never label them cash. Manual receipts need distinct references. Waivers reduce the obligation and are excluded from annual payments. Separate payer allocation, verified EIN, refunds, bank returns, disputes, partial reversals and private downloadable statements remain pending. No representation of tax eligibility. Childcare sales tax and all family processing and return fees are zero. Merchandise is outside scope.

## Deployment controls
Keep test and production secrets and projects isolated. Set H2H_SANDBOX=enabled only in test. Store H2H_STRIPE_TEST_KEY in Edge secrets with minimum account read, Checkout read/write, PaymentIntent read/write and SetupIntent read permissions. Verify restricted-key compatibility, API version and account ID. Keep H2H_AUTO_TEST unset. Use independent random H2H_WORKER_SECRET and endpoint-specific H2H_TEST_WHSEC. SUPABASE_SERVICE_ROLE_KEY stays server-only. Never log request bodies, secrets, webhook payloads or hosted URLs. Rotate after exposure. Live requires separate reviewed implementation and authorization.

For webhook routing, allow Stripe without Supabase JWT only after verifying the manual auth boundary. Prefer splitting webhook and worker from guardian traffic before deployment. Validate raw signature, five-minute tolerance, account isolation, replay, out-of-order delivery and persistence. Subscribe after validation to checkout.session.completed, checkout.session.expired, checkout.session.async_payment_succeeded, checkout.session.async_payment_failed, payment_intent.processing, payment_intent.succeeded, payment_intent.payment_failed, payment_intent.canceled. Add setup_intent.succeeded, setup_intent.setup_failed, charge.refunded and charge.dispute.created for review. Validate delayed setup resolution, review alerts and reconciliation before production. Register sandbox first. Production URL, key and signing secret must be distinct. No current registrations.

## Release tests
Run node --test tests/h2h-stripe/core.test.mjs with Node 24. In an isolated database run migration without COMMIT followed by tests/h2h-stripe/ledger.sql and ROLLBACK. Exercise actual hosted card and ACH success, decline, authentication, asynchronous failure, settlement, return, expiry, replay, concurrent PAY NOW and auto, revocation, hardship, zero dues, schedule boundaries, user isolation, manual receipts and refund reconciliation. Compare gross receipts with Stripe balance transactions and payout reports. Verify all notices, authorization text, errors and receipts in English, Spanish, Arabic (RTL), Swahili and French. Verify hosted-language fallback separately. No website, Netlify, enrollment or production changes authorized by this draft.
