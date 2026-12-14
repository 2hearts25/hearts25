# H2H-STRIPE-02 · 14 December 2026
## Configuration checkpoint
Both direct account endpoints enabled on 2026-09-30.endive. No signing secret installed by this run. Do not promote.

| Mode | Endpoint | Supabase URL | Receiver |
|---|---|---|---|
| Sandbox | we_1UmeYuEW5Qqhgxg2VrgnW1CM | https://gotxvmkchrptrdvukxzb.supabase.co/functions/v1/h2h-stripe-webhook | v1 unchanged, JWT parent v5 |
| Live | we_1UmeouIVUbcPWkGBQNzS8nL1 | https://zebeclcvrdmisnxkwode.supabase.co/functions/v1/h2h-stripe-webhook | v2, receipt only |

Production accepts only event identifiers, object identifiers, event types and Stripe creation times into an RLS-protected inbox. No payment, balance or enrollment writes. No automatic reversal. The service-only insert returns recorded or duplicate. Exceptions cause HTTP 503. Sandbox re-reads canonical Stripe objects under its existing preview API pin. Both event lists verified through Stripe and checked against https://docs.stripe.com/api/events/types. Version compatibility still needs delivered payloads.

## Subscriptions and implemented behavior
All rows are subscribed in both environments. Production only records metadata. Sandbox behavior below describes source logic, not observed Stripe delivery.

| Event | Purpose and sandbox behavior |
|---|---|
| checkout.session.completed | Checkout completed. Resolve setup or payment by current intent, never credit completion alone. |
| checkout.session.expired | Release expired session when no intent exists. Otherwise resolve current intent. |
| checkout.session.async_payment_succeeded | Late payment success. Require matched successful intent and amount. |
| checkout.session.async_payment_failed | Late failure. Resolve intent, withhold credit on failure. |
| payment_intent.processing | Pending payment. No credit while processing. |
| payment_intent.succeeded | Credit verified outstanding amount for matched attempt. Unmatched Dashboard payments go to review. |
| payment_intent.payment_failed | Track failure without credit. Open Checkout may remain retryable. |
| payment_intent.canceled | Resolve cancellation without credit. |
| setup_intent.succeeded | Review registration. Checkout resolves token binding. |
| setup_intent.setup_failed | Review failed registration. |
| charge.refunded | Review refund. No automatic reversal. |
| charge.dispute.created | Review dispute or late ACH return. No automatic reversal. |

Before automated reconciliation add mandate.updated and payment_method.detached to suspend affected collections, charge.dispute.updated and charge.dispute.closed for case outcomes, charge.dispute.funds_withdrawn and charge.dispute.funds_reinstated for cash movements, refund.created, refund.updated and refund.failed for partial and failed refunds. Consider charge.failed and charge.succeeded for charge-only Dashboard paths only with intent-level deduplication. Do not widen the allowlist until handlers exist.

## Evidence
- Baseline 2e7ce9cb. Production migration h2h_live_webhook_inbox_only (772deb75), receiver 5412b9db, test harness bbf745b0. Temporary v1 preflight read the correct live Stripe account and checked publishable key format. V2 removed preflight. Deployed v2 and existing sandbox sources matched GitHub.
- Synthetic local HMAC tests with mocked Stripe and database returned expected results for signed review, replay response, invalid, missing, stale, opposite mode, wrong account and failed persistence. No real secrets used.
- Rollback SQL tests verified sandbox partial cash, pending, success, same and different event IDs for one intent, late processing after success and zero residual entries. Production dry run verified idempotent insert and grants. Authenticated direct SELECT denied in both schemas (42501).
- Hosted missing signature returned 400. Before secret installation, a malformed signature reached disabled 503. Initial function logs showed sandbox 400 twice and 503 once, production preflight 200, 400 and 503 once each. No actual event rows or verified Stripe deliveries.
- Dashboard authentication blocked. Install STRIPE_TEST_WEBHOOK_SECRET and STRIPE_LIVE_WEBHOOK_SECRET in their respective projects via secure Dashboard transfer. Re-check invalid and expired signatures and test signed delivery, logs, replay and cross-mode isolation. No payment was initiated. No proof yet of hosted settlement, fees versus principal, waivers, ACH returns, setup completion, refunds, disputes or enrollment regression. Retain activation hold pending these tests, reconciliation review, credential verification and management approval.
