# ThreeD Billing

**[Account owns Billing](app-module-architecture.md).** Billing connects to [ThreeD Cart](threed-cart.md) for purchase transactions. The proposed [Cart–Billing relationship](threed-ecommerce.md#schema-first-relationships) connects each purchase attempt to its Order, affected items and verified Billing Account. Billing retains responsibility for [optional Module entitlements](billing-module-entitlements.md). Ecommerce owns the storefront. The sections below describe the current Billing implementation.

Open **Billing reports** from the account menu or **My account**. Billing under Account reports lifetime usage for the signed-in account. [App module architecture](app-module-architecture.md)

## Paid Account ownership

Each row in `billing` represents one Paid Account. Its primary key is `id`. Its required, unique `user_id` references the owning User. A User can have zero or one Paid Account. Deleting a User from the database cascades to their Paid Account. Scenario runs and usage reports retain their existing User and Project scope.

| Report | What each number counts |
| --- | --- |
| Projects | Owned Projects and their saved Simulation definitions, Scenario definitions, Simulation Results and tracked launches |
| Simulation outcomes | One saved Result per attempt, grouped by its recorded status |
| Scenario member history | Results matching a member of the current definition in the same Project, Design module and account. Repeated steps count a Result once. Two Scenarios sharing a Simulation can both include it. |
| Tracked Scenario runs | One row per owner launch, including drafts. The row preserves the launch name, ordered steps, grouping and the unique Result run ID reserved for each step. |
| Model Files | Owned File records by type, known bytes and counts with missing or invalid sizes. Reusing a Model in several Projects adds no File records. |
| Project Model File usage | Distinct owned File IDs per owned Project via active direct Model assignments and active ThreeD Module links. Repeated assignments within a Project count once. Account totals remain independent of Project assignments. |

## Stripe Customers

An active Super Admin creates a Customer from an existing Paid Account in **Admin → Billing → Billing**. The business operates the configured Stripe account. Its server credential authorizes Stripe requests. The ThreeD User owns the local Paid Account and supplies the Customer identity.

1. Install the locked dependencies with `npm ci` and apply the [Stripe Customer migration](../developers/sql/billing-stripe-customers.sql) after the Paid Account migrations. The migration starts with an empty link table.
2. Configure the server environment using the table below. Each account ID is the exact `id` returned by `GET /v1/account` with its corresponding key. Grant **Accounts → Read** (`connected_account_read`) and **Customers → Write** on each restricted key. Restart the app after changing environment variables. [Stripe key management](https://docs.stripe.com/keys)
3. Open **Admin → Billing → Billing → Billing settings**. The **Stripe Environment** switch defaults to Test (orange). Turn it on to use Live (green) for new requests, or off to return to Test. Each mode shows its own saved Customer links. Changing the switch takes effect immediately and records the Super Admin in the Settings audit log.

| Mode | Server key | Stripe account ID |
| --- | --- | --- |
| Test | `STRIPE_TEST_SECRET_KEY` | `STRIPE_TEST_ACCOUNT_ID` |
| Live | `STRIPE_LIVE_SECRET_KEY` | `STRIPE_LIVE_ACCOUNT_ID` |

An existing `STRIPE_SECRET_KEY` still works in its matching mode when the mode-specific key is absent. `STRIPE_ACCOUNT_ID` supplies the default for either missing mode-specific account ID. Billing checks the selected account against Stripe before creating a Customer. Deployments sharing the Settings database share the mode switch and each uses its own server credentials.

The link table reserves one request per Paid Account and Stripe mode. The Stripe account ID comes from server environment variables. Deployments sharing the same Billing data must use the same Stripe account for each mode. Apply the [customer link migration](../developers/sql/billing-stripe-customers-environment-scope.sql) with the app update. The migration rolls back if older data contains conflicting links for a Paid Account and mode. Retries reuse the original name, email, request ID and Stripe idempotency key. After 23 hours the app only searches for the request ID in Customer metadata. If an exact Customer cannot be recovered, review Stripe request logs and the `threed_request_id` metadata before taking further action. A local deletion or ownership transfer removes the link and keeps the original Customer in Stripe. [Stripe Customer creation](https://docs.stripe.com/api/customers/create) · [Stripe idempotency](https://docs.stripe.com/api/idempotent_requests)

## Subscription and access review

The Dashboard pricing route redirects to `/plans`. Approved rates in the selected environment supply the comparison. Product names may suggest workflows but cannot grant permissions. My Account reads the authenticated User’s Customer in the current environment. The portal action resolves the owner again on the server and checks the submitted environment before creating a session. It never accepts a browser-supplied Customer ID. Portal options depend on configuration.

| Observed state | Customer experience | Access policy before entitlement rollout |
| --- | --- | --- |
| No current subscription, canceled or expired | Show available signup offers. An existing Customer can still use the portal. | Preserve existing work and current authorization. |
| Active or trialing | Show the current period or trial end when available. Review eligible changes in the portal. | Preserve existing access. Never grant Project membership through payment. |
| Cancellation scheduled | Show the scheduled end when known. | Do not revoke early. |
| Past due, incomplete or unpaid | Show the status and prompt payment review. | Do not delete data or start duplicate checkout. |
| Paused, scheduled or multiple items | Show status. Avoid a single renewal date if item periods may differ. | Disable unsupported plan switches. |
| Archived or unknown offer | Show the existing subscription even when the offer list is empty. | Do not assign a replacement tier by name. |
| Lookup failure or environment mismatch | Show an unavailable or refresh message. Keep saved work reachable. | Do not infer Free or grant new capabilities. |

The [plan benefits lookup](../../src/libraries/services/billing/plan-benefits.ts) is for display in Plans and My Account. Each binding identifies one Stripe account, mode, product and price. Active and trial benefits are specified separately. Duplicate or missing mappings, unknown products, mixed items and unsupported states produce no capacity claim. The production mapping is empty. An account outside the current signup catalog may retain a separately confirmed legacy mapping. Scheduled cancellation alone does not change the active terms. No Project grant or write decision uses this lookup.

Before enforcing any limits, agree on a stable mapping from approved environment, product and price identities to benefits, including legacy prices. Count owned Projects once by ID and stored Files once by owner and File identity. Shared access and repeated placement do not transfer ownership. Keep missing byte counts distinct from zero. Archive treatment, revision scope, grace periods and grandfathering remain open. The [proposed allowances](user-experience-paid-accounts.md#proposed-offers-for-evaluation) are for evaluation only.

## Subscription Plans

**Admin → Billing → Plans** manages Stripe's Product catalog in the environment selected in Billing settings. A Plan is a Stripe Product with at least one recurring Price. A Product can have several Prices. A Stripe Subscription belongs to a Customer and its items reference Prices. Creating a Plan defines an offering. Customer enrollment is a separate operation.

The catalog reads and writes Stripe directly. The existing App setting selects Test or Live, and the server checks the key's account against the configured account before using the catalog. Give the restricted key Accounts **Read** and Products and Prices **Write** for catalog management. Products and Prices **Read** suffice for browsing. New prices use USD with monthly or yearly billing. Creating a Product with its first default Price is a single Stripe request. [Stripe Products and Prices](https://docs.stripe.com/products-prices/how-products-and-prices-work)

Change a rate by adding a new recurring Price, making it the default and archiving the old Price when appropriate. Existing subscriptions retain the Price on their subscription items. The former pricing guide redirects to Plans. Annual savings comparisons require a matching Stripe Product ID across approved monthly and annual rates. [Managing Stripe prices](https://docs.stripe.com/products-prices/manage-prices)

## Run history

A launch creates its record before the first Simulation starts. Each step receives its own Result run ID, including repeats and simultaneous steps. Opening a tracked run shows the saved member Results. A run qualifies as completed only when every reserved step has a matching saved, completed Result. Failed and cancelled runs retain their available Results. If the browser closes before it reports the outcome, the hub shows **Outcome unconfirmed**. Guest playback stays local.

Deleting a Scenario definition retains its run snapshot. Deleting the owning Project or account removes its run history. Pre-tracking Results remain available in the membership report. Their original launch context is unknown.

## Rollout and verification

Apply the [Paid Account migration](../developers/sql/billing.sql) to create the Billing root table, then the [unique owner migration](../developers/sql/billing-unique-owner.sql). Existing installations with the Billing table need only the latter for this rule. If a User already owns several accounts, the migration rolls back. The query at the top of the file lists the affected Users and account IDs for review. Reassign or remove surplus accounts deliberately, then retry. The [Scenario run history migration](../developers/sql/billing-scenario-runs.sql) is a separate prerequisite for the Scene and reports. [Billing schema](../../src/libraries/schema/billing/index.ts)

The integration fixture runs in memory. With `NODE_PATH` pointing to an isolated installation containing `@electric-sql/pglite` (tested with 0.3.15), run `node src/libraries/scripts/validate-billing-reports.cjs` from the checkout. Run `npm run validate -- account-usage learn-data-structure threed-simulation-launch threed-simulation-results threed-scenarios` for the related App checks.

## User checkout

Visitors review active fixed-rate USD subscriptions at `/plans`. My account links to the same catalog. Choosing a rate creates or reuses the signed-in owner's Paid Account and Stripe Customer. Stripe Checkout collects payment details and returns the User to Plans, where the App verifies the session owner and reads subscription status directly from Stripe.

Apply [the checkout receipt migration](../developers/sql/billing-checkout-receipts.sql) before enabling checkout. Production on Vercel returns to https://threedgarden.com/plans. Local checkout uses AUTH_URL or NEXTAUTH_URL. Set STRIPE_CHECKOUT_RETURN_ORIGIN to override the checkout origin independently of sign-in (HTTPS in Live). In each Stripe environment register `/api/billing/webhook` for checkout.session.completed, checkout.session.async_payment_succeeded and checkout.session.async_payment_failed. Set STRIPE_TEST_WEBHOOK_SECRET and STRIPE_LIVE_WEBHOOK_SECRET to the respective signing secrets. The selected environment's key needs Checkout Sessions write and Subscriptions read in addition to existing Customer and catalog permissions. Receipts store Stripe references and payment status. Card details stay in Stripe.

## Production Plans troubleshooting

If both billing intervals show the unavailable message, open the Vercel production runtime logs and search for `Plans page failed` after opening `/plans`. The page can return HTTP 200 while its catalog lookup fails. The diagnostic includes a stage and, when Stripe provides them, a status and request ID. [Vercel runtime logs](https://vercel.com/docs/logs/runtime)

If the stage is `stripe-account` and the status is 403, Stripe rejected the App's `GET /v1/account` verification before it read prices. Find the request in Stripe Workbench. In the API key editor, find `/v1/account` and check **Accounts → Read** in the **Permissions** column for the key mapped to the current ThreeD Stripe Environment. Click **Continue**, review the changes, then complete Stripe's final save. Retest both intervals after saving. If the key value changes, update its Vercel Production variable and redeploy so the new deployment uses it. [Stripe API keys](https://docs.stripe.com/keys) · [Vercel environment variables](https://vercel.com/docs/environment-variables)

## Self-service plan changes

Plans identifies the current rate by Stripe Price ID. Other plan cards open Stripe Customer Portal to review the requested switch. ThreeD reads the resulting subscription directly from Stripe on return.

In each Stripe environment, enable subscription switching in Customer Portal and add the eligible Products and Prices. Configure billing-change timing and proration there. The restricted server key needs permission to create Customer Portal sessions. The flow supports active or trialing single-item subscriptions without a subscription schedule.
