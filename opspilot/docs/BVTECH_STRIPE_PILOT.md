# BVTech LLC payment and onboarding pilot

The Stripe implementation planner accepted a hosted web plan for a direct US business selling services and monthly seats. The December 27, 2026 pilot uses USD in the BVTech LLC sandbox. The examples are internal test amounts. They do not define client pricing or tax obligations.

## How to rerun the pilot

1. Open [Stripe sandbox keys](https://dashboard.stripe.com/test/apikeys) in the BVTech LLC sandbox and rotate any test secret exposed outside a secure store. Keep secrets out of Git, logs, CRM notes, email, screenshots and chat.
2. Sign in to [Pulse Billing](https://portal.bvtech.org/dashboard?tab=settings&panel=billing) as an owner. Choose the sandbox card. Use a fresh restricted test key. Allow Prices and Products reads, Checkout Sessions writes, webhook endpoint reads and writes, and Tax settings and registration reads. The server creates the dedicated test destination and stores the signing secret encrypted. If the destination already exists and the vault lost the secret, provide the matching signing secret from Stripe. The hosted page needs no publishable key in Pulse.
3. Check the two pilot prices. The appointment is $85 once and the managed service is $85 per seat per month. One seat test uses three seats. Use synthetic data from [Stripe testing](https://docs.stripe.com/testing) with an internal test inbox only. The same scenario and tax selection reuse a daily checkout. A completed subscription test continues renewing in test mode until canceled in that sandbox.
4. Return to Billing and choose **Check status**. Confirm the matching event in Stripe Workbench, successful delivery and a recent event in Pulse. The dedicated destination is `https://portal.bvtech.org/api/payments/sandbox/webhook`. Test events never authorize customer bookings, issue licenses, provision devices or mark production invoices paid.
5. Exercise the rest of the journey using `python -m unittest discover -s tests -p 'test_public*.py'` in a disposable environment with test settings and `node --test tests/*.cjs`. The isolated pilot captures email, provider responses, calendar availability and simulated device inventory. Never use a staff domain to provision a real client. Never post a business self-review.

## What each system owns

| Workflow | Current behavior | Launch decision |
|---|---|---|
| Upfront service | Pulse invoices are authoritative. Hosted Checkout collects the remaining USD balance. A signed paid event must match the recorded session, client, currency and current amount. | Require live credentials and a verified live destination. Confirm a partial balance, duplicate webhook, delayed success and expired session before accepting real payments. |
| Recurring managed IT | The Stripe sandbox uses a recurring seat Price. Pulse can already draft invoices for recurring contracts. | Choose one invoice generator per contract. Disable the competing schedule before migration. Do not transfer a test subscription to a real client. |
| Invoicing | The sandbox produces a Stripe invoice for successful one-time Checkout and recurring Billing. Customer invoices still originate in Pulse. | If choosing Stripe-hosted invoices, map every client and invoice, record the remote ID, pin the amount and currency, and replace that invoice's Pulse payment button with its Hosted Invoice Page. No parallel collection links. |
| Subscription changes | The separate sandbox listener records payment, failure and subscription lifecycle receipts. | For production, reconcile the latest subscription status and paid period by customer ID, verify authorized seats, define grace and cancellation rules, and scope [Billing Portal](https://docs.stripe.com/customer-management) sessions to the signed-in billing admin. Never provision from a return URL. |
| Tax | The Stripe Tax readiness check requires active settings, registrations and explicit product classifications and tax behavior. Test calculation is opt-in. | Confirm tax treatment by service and jurisdiction before activation. Review the head office and registrations in each environment. Avoid taxing a Pulse invoice that already includes tax. Verify expected taxable, exempt and out-of-jurisdiction examples. |
| Employee setup | Clients → Set up team software and sign-in. Assign the approved apps, confirm the work domain and roster, and link each reporting device to its user. | Check the first-day guide using an administrator and a regular employee. Windows users import their approved manifest with WinGet. Device inventory verifies installation. A download or enrollment alone is insufficient. |
| Review request | An opted-in client can receive one neutral reminder after resolution. Reopening defers it. | Confirm the public review link and suppression rules. Google Business publishing authorization is separate. |

## Production checks

Use the separate live destination `https://portal.bvtech.org/api/payments/webhook` for `checkout.session.completed` and `checkout.session.async_payment_succeeded`. Also subscribe to `checkout.session.async_payment_failed` for delayed payment retries. The live server key needs read access to webhook endpoints and read and write access to Checkout Sessions. Configure the matching live server key and signing secret only after validating the integration. In Customer payments choose **Check live destination**. Pulse checks for one enabled live URL with the two required payment events. A partial endpoint list, missing permissions or an unavailable check blocks new card checkout. Signed webhooks still process independently. A successful configuration check cannot establish that the saved signing secret matches.

After a signed delayed-payment notice, the invoice hides all payment methods until a matching success or failure arrives. A retry after failure also checks the prior session directly with Stripe. When a payment needs review, compare Workbench, the Pulse ledger and the outstanding balance before recording a correction. Never initiate a second collection while a previous payment remains unresolved.
 Verify Stripe Workbench shows a successful response and compare the transaction with Pulse's payment history. An invoice in dispute, a refund, an outdated balance or a missing checkout match needs accounting review. Do not send another payment request while the outcome is uncertain.

For a failed setup, keep the affected deployment inactive. Investigate in Stripe Workbench and the Pulse audit log. Reconcile before replaying events, changing destinations or replacing credentials. Production integration of refunds, disputes, Stripe-native recurring entitlements and automatic tax requires additional verification.

## References

- [Hosted invoices](https://docs.stripe.com/invoicing/hosted-invoice-page)
- [Checkout fulfillment](https://docs.stripe.com/checkout/fulfillment)
- [Subscription lifecycle events](https://docs.stripe.com/billing/subscriptions/webhooks)
- [Stripe Tax and Checkout](https://docs.stripe.com/tax/checkout)
- [Key management](https://docs.stripe.com/keys-best-practices)
- [WinGet import](https://learn.microsoft.com/windows/package-manager/winget/import)
