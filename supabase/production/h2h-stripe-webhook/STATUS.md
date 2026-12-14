# H2H-STRIPE-02 · 14 December 2026
## Configuration checkpoint
Both direct account endpoints enabled on 2026-09-30.endive. Both endpoint secrets installed. Sandbox delivery and replay verified. Hold financial promotion.

| Mode | Endpoint | Supabase URL | Receiver |
|---|---|---|---|
| Sandbox | we_1UmeYuEW5Qqhgxg2VrgnW1CM | https://gotxvmkchrptrdvukxzb.supabase.co/functions/v1/h2h-stripe-webhook | v2 after secret save, JWT parent v6 |
| Live | we_1UmeouIVUbcPWkGBQNzS8nL1 | https://zebeclcvrdmisnxkwode.supabase.co/functions/v1/h2h-stripe-webhook | v3 after secret save, receipt only |

Production accepts only event identifiers, object identifiers, event types and Stripe creation times into an RLS-protected inbox. No payment, balance or enrollment writes. No automatic reversal. The service-only insert returns recorded or duplicate. Exceptions cause HTTP 503. Sandbox re-reads canonical Stripe objects under its existing preview API pin. Both event lists verified through Stripe and checked against https://docs.stripe.com/api/events/types. Sandbox Checkout expiry delivered successfully. Other payload types require further testing.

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
- STRIPE_TEST_WEBHOOK_SECRET and STRIPE_LIVE_WEBHOOK_SECRET installed directly in their respective dashboards. Production SHA-256 digest matched the live Stripe destination. Both receivers returned 400 signature for missing and malformed signatures after installation. Production has zero inbox entries and no verified live delivery. No live payment initiated.
- Sandbox v2 verified the account and synthetic Checkout ownership, then received Stripe event evt_1UmewrEW5Qqhgxg2xv2PGGKT after the diagnostic expired an unpaid synthetic Checkout Session. Stripe showed HTTP 200 review and HTTP 200 duplicate after manual resend. Pending webhooks zero. Exactly one event persisted, zero ledger postings. Review is expected because the original test session had no bound family obligation. The separate setup session was left unchanged.
- Hosted sandbox signed fixtures produced 400 scope for live mode, 400 signature for a stale timestamp and 503 reconciliation_required for a missing intent. Sandbox QA probe retired at v10, JWT required. Edge logs show sandbox v2 two 200, four 400, one expected 503. Live v3 two 400. No unexpected failures in these checks.
- Remaining checks include authentic live delivery, hosted production stale and opposite-mode signatures, obligation-linked successful and failed payments, ACH settlement and returns, saved-method registration, waiver and fee allocation, refunds, dispute handling and enrollment regression. The current sandbox charging path does not separately allocate fees. Do not treat synthetic unit tests as settlement. Keep production financial processing disabled pending reconciliation and management acceptance.
