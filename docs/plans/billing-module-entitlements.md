# ThreeD Billing and optional Module entitlements

## P7 — Production Billing Integration

**Deferred by Marty on January 1, 2027.** This milestone follows the [P6.5 production readiness review](../releases/v0.57.0.md#p65-production-readiness). The earlier P7 Billing history migration is complete and must not be repeated. No release version is assigned. Keep production enforcement unset pending explicit rollout approval.

When development resumes:

1. Map approved Stripe Live Products and monthly and annual Prices to ThreeD Plus, Pro, Ultra and Building Standards. Keep Test and Live mappings separate.
2. Verify paid Live invoices against the account, customer, subscription and price mappings. Record each eligible period once and verify that Billing reads it for the correct owner.
3. Confirm the pre-launch cutoff and session ownership before granting historical access. Preserve all research and Project associations through subscription changes.
4. Verify signed-in expiry, read-only history and reactivation with an isolated Test account. Check that pending edits require explicit retry.
5. Complete regression checks, the isolated release build and operator review before any production activation.

## Earlier Billing checkpoints

**Instance activation and User access.** The [ThreeD App Instance hierarchy](app-module-architecture.md) places Billing under Account and identifies Building Standards as optional and paid. User subscription examples concern personal access within an enabled Instance. Individual purchases cannot activate a Module for the installation.

**Billing checkpoint · January 1, 2027 · P8.5 paused for [ThreeD Cart planning](threed-cart.md)**

Give eligible Paid Accounts the option to subscribe to Building Standards. Keep ThreeD in control of Design and preserve every record through every subscription transition. Use this first Module to establish an access policy that other optional Modules can reuse.

The baseline is v0.56.2 at `70c51c1b`. Marty approved the isolated policy, tests, one Billing history table and Stripe Test transactions. No target version or Live activation has been selected.

## P1 — Existing implementation assessed

| Evidence | Implication |
|---|---|
| [Billing Schema](../../src/libraries/schema/billing/index.ts) and [Customer creation](../../src/libraries/services/billing/stripe-customers.ts) | A User can own one Billing Account. Its creation can precede payment. Its presence cannot grant access. |
| [Checkout and plan changes](../../src/libraries/services/billing/checkout.ts) | Checkout creates one price item. Plan changes require a single eligible item. Additional items require explicit handling. |
| [Plan benefits](../../src/libraries/services/billing/plan-benefits.ts) | The approved mapping is empty. Comparison data cannot authorize operations. |
| [Billing webhook](../../src/app/api/billing/webhook/route.ts) | Checkout receipts record payment events. They cannot establish continuing subscription eligibility alone. |
| [Advisor actions](../../src/app/dashboard/building-standards/actions.ts) and [sessions](../../src/libraries/services/building-standards/sessions.ts) | Current checks cover identity and ownership. Existing research may predate paid access. |

The assessment used source inspection and an offline Plans check. Live Stripe configuration, actual Plan mappings and customer records remain unverified. See [ThreeD Billing](account-billing-schema.md) and the [Building Standards integration plan](building-standards-module.md).

## P2–P4 — Agreed commercial model

Base Subscription is the common foundation for the three purchasable Plans. A Paid Account has one active Base Subscription at a time. Building Standards is separately priced and requires an eligible active Base Subscription. No Plan enrolls Users automatically.

| Account or Plan | Building Standards availability |
|---|---|
| Free | Cannot purchase or start premium work |
| Plus | Optional purchase |
| Pro | Optional purchase |
| Ultra | Optional purchase |

An entitlement permits assistance. The User chooses when to use it. Free-form Design, Project ownership, editing, Undo and explicit Project Save remain independent of Building Standards.

### Logical relationships

- A User owns zero or one Billing Account. An Account can have many historical subscriptions. Each Base Subscription selects one Plan.
- A Plan can offer multiple Modules. An optional Module Subscription belongs to one Account and identifies one eligible offering. The commercial offering describes access to an existing App Module.
- Billing determines effective access from the Account, Plan, Module and subscription history. Each grant must be traceable to its commercial origin. Keep Test and Production isolated.
- Building Standards owns research, answers, evidence and links. ThreeD owns Projects, Designs and objects. Learn owns educational content. Administrative roles and commercial access are separate decisions.

## P5 — Mandatory retention policy

**Subscription status must never cause deletion of any record, file or relationship in any Module.** This applies to direct deletes, cascading deletes, replacement writes, scheduled cleanup and provider event processing. Preserve stable IDs, foreign keys, history and stored assets. Explicit deletion independently requested and authorized by a User follows its own policy.

Preserve Accounts, Plans, payment and entitlement history, Projects, Designs, objects, Multimedia, research sessions, progress, answers, tags, references, Project and object associations, assessments, recommendations and reports. Keep historical access subject to current identity, ownership and Project permissions.

| Transition | Required behavior |
|---|---|
| Subscribe to a Base Plan | Enable eligible purchases. Require separate Module activation. |
| Switch between Plus, Pro and Ultra | Retain the active Building Standards purchase and its data. |
| Schedule cancellation of the Module or Base Subscription | Maintain paid access through the agreed paid period. End dependent premium access when the Base Subscription ends. |
| Payment fails or access is suspended | Preserve everything. Apply the agreed grace policy once defined. |
| Premium access ends | Allow authorized historical reading. Block new premium work and updates. |
| Reactivate | Restore eligible access to the same records and associations without recreating them. |

## P6 — Module authorization

Define the server-side decision for each operation before designing tables. Billing supplies the commercial access level. Each service also verifies the actor and resource permissions. A grant never overrides a revoked Project permission.

| Proposed level | Allowed behavior |
|---|---|
| `none` | No premium operations. Public Learn Guides remain public. |
| `read` | View authorized saved research, answers, associations and existing results. No autosave, edits, new assessments, live comparisons or report generation. |
| `full` | Use subscribed features within existing ownership and permission limits. |

Apply the decision to Dashboard and direct URLs, Project research, Scene Toolbar overlays, Advisor actions, API calls and background writes. Show a clear read-only state and a reactivation path. Recheck writes if access changes during an open session. Preserve unsaved input without falsely reporting a successful save.

### Operation matrix

The three access levels are agreed. The operation boundaries below are proposed for review. They apply to the personal Building Standards experience. Existing App permissions still govern access to each record.

| Operation | `none` | `read` | `full` |
|---|---|---|---|
| Use free-form Design or open public Learn Guides | Existing rules | Existing rules | Existing rules |
| List and open authorized saved sessions, answers, tags and progress | No | Yes | Yes |
| View saved references, Project associations, object links and existing reports | No | Yes | Yes |
| Start or resume interactive guidance, refresh research or generate a report | No | No | Yes |
| Run Saved Design Measurements or Review With My Research | No | No | Yes |
| Save Progress, autosave, retry a save, save a copy or edit tags | No | No | Yes |
| Link or unlink Projects, objects or questions | No | No | Yes |

For example, after expiration a User can open an existing Window question and see its saved link. Measuring the Window again or comparing its current geometry requires `full`. Opening the Design and editing the Window remain subject to ThreeD's existing permissions.

### Server decision and failure handling

1. Authenticate the actor. Resolve the actor's own Billing Account in the correct environment. Never accept an access level from the client.
2. For `full`, require verified current eligibility for both the Base Plan and Building Standards. A cancellation scheduled for period end preserves access until that boundary. Changing between eligible Plans preserves an active Module purchase.
3. With verified historical rights only, return `read`. Without current or historical rights, return `none`. A missing or contradictory provider response means verification is unavailable. Keep that reason separate from the three permission levels. Allow independently verified historical reads and block unverified premium operations. Do not record an expiration, start another purchase or change saved data because a lookup failed.
4. Check the requested operation and current ownership before returning data or performing work. Apply existing session revision and Project checks even for `full`. For a session linked to several Projects, exclude inaccessible associations without deleting them. Never save a filtered projection back over the session.
5. Recheck at the server write boundary, including queued autosaves and retries. On lost access stop automatic retries, retain the unsaved draft in the open view and explain that it was not saved. Require renewed permission and a valid revision before saving again.

### Where enforcement belongs

| Existing path | Proposed behavior |
|---|---|
| [Advisor page](../../src/app/dashboard/building-standards/page.tsx) and [actions](../../src/app/dashboard/building-standards/actions.ts) | Check direct URLs and actions individually. For `read`, open saved history without loading the interactive Advisor or sourcing a new plan. For `none`, show eligibility information without private research. |
| [Scene research](../../src/app/dashboard/scene/SceneResearch.tsx) and [Project research](../../src/app/dashboard/projects/[projectId]/research/page.tsx) | Share the history view. The current Scene loader also loads current sources. Separate historical reading from live source discovery and editable Resume. |
| [Session controls](../../src/app/dashboard/building-standards/SessionControls.tsx) | Keep autosave unmounted in history. A manually submitted save must pass the same server checks. |
| [Inspection actions](../../src/app/dashboard/projects/[projectId]/research/inspect.ts) | Separate reading stored links from inspecting current geometry. Require `full` for inspection and link changes. |
| [Catalog administration](../../src/app/api/building-standards/[resource]/route.ts) | Preserve existing administrative checks. Purchasing Building Standards grants no catalog maintenance privilege. |

Saved reference IDs identify catalog records. They do not guarantee a copy of the original text. Display authorized saved evidence as available and flag unavailable references. Never present a fresh lookup as a historical snapshot.

### First code milestone — policy tests only

The [TypeScript policy](../../src/libraries/services/billing/module-access.ts) and [fixture suite](../../src/libraries/scripts/validate-billing-module-access.mts) use synthetic eligibility facts and explicit operation names. Run `npm run validate -- billing-module-access`. The policy is disconnected from App routes, Stripe and persistence. Its caller must independently establish current paid periods, historical eligibility and resource authorization.

Acceptance requires the seven purchase configurations, historical access after expiration, cancellation boundaries, lookup failure, a denied direct write, and an expired in-flight autosave. Test that unknown operations deny access and that commercial eligibility alone cannot override a failed ownership check. Service integration and browser tests must follow before enabling restrictions for Users.

### Decisions before live enforcement

1. Approved. Preserve authorized pre-launch research for reading without a previous purchase. Apply eligibility per session. While disabled, provide history through Account only. See [Instance access rules](instance-access-review.md).
2. What happens during trials, failed payments, grace periods, provider outages and conflicting subscription evidence? Define timing and recovery without inferring cancellation from a failed lookup.
3. Which administrative operations remain role-based? Define catalog maintenance separately from personal Advisor use.
4. Which existing Stripe prices correspond to Plus, Pro and Ultra? Confirm pricing, intervals and how dependent charges end when the Base Subscription ends.

## Manual migration

Marty confirmed P7 migrations complete. Do not repeat the creation script on migrated databases. These instructions remain for new installations.

1. Run [billing-module-access-periods.sql](../developers/sql/billing-module-access-periods.sql) once. Requires the existing `public.billing` table. The transaction creates an empty history table and its constraints and indexes. It intentionally stops on an existing table. If it already exists, verify its definitions before proceeding and do not drop it.
2. Run [billing-module-access-periods-verify.sql](../developers/sql/billing-module-access-periods-verify.sql) to inspect the counts and definitions. Expect 10 required columns, 7 validated constraints, 3 valid indexes and initially 0 rows. Confirm the foreign key references Billing with restricted deletion. This second file is read-only and repeatable.

The new table stores evidence for one verified period per Stripe account, mode, Module and source reference. Use a distinct stable reference per period, without secrets or payloads. Times represent the overlap of paid Base and Module periods with an exclusive end. Retain expired periods. The foreign key prevents deleting a Billing Account with history, including via User deletion. Resolve explicit account deletion policy before enabling writers. No backfill or grants occur. No runtime reader or writer is enabled.

## P8 Stripe verification

The [server reader](../../src/libraries/services/billing/standards-access.ts) uses the existing Billing mode, verified Stripe account and actor-owned Customer. It reads historical periods scoped by owner, account, mode and Module. The [catalog](../../src/libraries/services/billing/standards-catalog.ts) binds only the verified Test account with a localhost:4444 Checkout return origin. Advisor restrictions remain disabled. Keep optional prices out of `billing_plans` because that table supplies standalone subscriptions.

The [Stripe adapter](../../src/libraries/services/billing/stripe-module-access.ts) matches exact Product and Price IDs to a single Base item and an optional Building Standards item, independent of order. It verifies a complete, active subscription and matching paid invoice lines before passing the item periods to P6. Scheduled cancellation caps the periods. Current access ends at the earlier boundary. History alone cannot grant full access.

This first pass supports ordinary same-interval recurring invoices. It withholds full access for unverified cases including truncated results, multiple current subscriptions, unknown prices, trials, pending changes, prorations and zero-payment invoices. These conservative defaults require review before enforcement. A failed lookup preserves independently verified history and never changes subscription state.

Run `npm run validate -- stripe-module-access billing-module-access billing-plans-page billing-reports` for offline coverage. [Synthetic Stripe fixtures](../../src/libraries/scripts/validate-stripe-module-access.mts) exercise the adapter and policy. They do not exercise live credentials, the server's account lookup or a real payment.

### P8.2 — Stripe Test catalog

On January 1, 2027 a read-only Stripe SDK lookup matched the configured Test account and returned six active recurring USD prices on six active Products. Each is licensed, per unit, with an interval count of one. Retain both identities per Plan. Never infer eligibility by matching display names or amounts.

| Plan | Interval | USD | Test Product | Test Price |
|---|---|---:|---|---|
| Plus | Month | 20 | `prod_Vktm8l0XcNodyQ` | `price_0UjNytd0duLVF3aeUUNQVc0g` |
| Plus | Year | 180 | `prod_VktnJPBb44JF4c` | `price_0Ujj1ld0duLVF3aeydm1nXQ5` |
| Pro | Month | 30 | `prod_VlF9ug3mhVfqAK` | `price_0UjifHd0duLVF3aem2tf7wRy` |
| Pro | Year | 270 | `prod_VlFA0eXdcvecHS` | `price_0Uk2zkd0duLVF3ae1BAQ9Hz8` |
| Ultra | Month | 45 | `prod_VlEoreI8WOCnvG` | `price_0Uk31sd0duLVF3aeHTUuVxe1` |
| Ultra | Year | 405 | `prod_VlFBQdwpO2vBwx` | `price_0Uk31Wd0duLVF3aegeFJw3i9` |

The initial inventory preceded creation of the Building Standards Test prices. App publication in `billing_plans` and Live configuration remain unverified.

### P8.3 — Stripe Test transactions

On January 1, 2027 the [operator script](../../src/libraries/scripts/stripe-test-module-transactions.mts) created Test Product `prod_threed_p8_standards_v1` and two USD recurring Prices. Monthly is $10 (`price_0Ut6yld0duLVF3aeQS0Zp6S7`) and annual is $90 (`price_0Ut6yld0duLVF3ael6Q7dfne`). No App offer was published.

The script used three synthetic Test customers and Stripe's test Visa PaymentMethod. Direct subscription creation and a second read-only pass both verified the expected USD amounts and ThreeD policy decisions. The subscriptions are scheduled to end after one period.

| Synthetic purchase | Invoice | Module access | Scheduled end (UTC) |
|---|---|---|---|
| Plus monthly | $20 paid | none | 2027-02-01 14:38:53 |
| Pro monthly + Building Standards | $40 paid | full | 2027-02-01 14:38:56 |
| Ultra annual + Building Standards | $495 paid | full | 2028-01-01 14:38:59 |

For an operator-authorized read-only recheck during the active periods, run `node --import tsx src/libraries/scripts/stripe-test-module-transactions.mts --verify-test-only p8-20270101`. The active-state assertions will no longer apply after expiration. The separate write mode creates persistent Stripe Test records and requires explicit authorization. Neither mode belongs in CI.

The script passes exact mappings to the adapter for this run only. It bypasses App Checkout and does not write ThreeD history, grant User access or verify webhook delivery. The Test catalog, customers and invoice history remain in Stripe.

### P2 — Test webhook connectivity

Run `node --import tsx src/libraries/scripts/check-test-webhook.mts` with the developer App already running. This command signs a local no-op event using only the Test signing secret in .env.local. Expected responses are unsigned 400, valid 200, altered 400 and expired 400. It does not contact Stripe or send purchase events.

For actual forwarding, use the [Stripe CLI](https://docs.stripe.com/cli/install) with the matching Test account. Run `stripe login` if needed. In a private terminal run the following command and keep it running.

~~~powershell
stripe listen --events invoice.paid,checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed --forward-to http://localhost:4444/api/billing/webhook
~~~

Privately compare the listener signing secret with STRIPE_TEST_WEBHOOK_SECRET. A hosted destination can have a different secret. If needed, update only the local Test value, restart the developer App and rerun the local check. Never share listener output containing secrets.

Observe a matching Test event and HTTP 200 for the forwarded POST. A 200 alone does not prove entitlement. Verify the actual combined paid invoice and one matching Billing period separately. Do not repeat the purchase to test delivery. A listener must be running when the event occurs.

### P1.1 — Existing subscriber Module review

On localhost:4444 with Building Standards active, an eligible signed-in Test subscriber can open **Review Building Standards** on Plans. The review uses the actual Base Plan interval regardless of the pricing comparison toggle. Monthly Pro is $30 plus $10. Annual Pro is $270 plus $90. Review the renewal date, check the recurring consent box and choose **Add Building Standards** only to modify the Test subscription.

The server recomputes the quote for the authenticated owner's linked Customer and checks the subscription, item, renewal, catalog prices and installation again. Only one active, unscheduled, single-item subscription with matching Test prices is supported. The request adds one item with a stable retry key, preserves the billing anchor and disables prorations. The item is attached immediately. The first ordinary combined charge is expected at renewal. The displayed amount is the recurring subtotal.

Confirmation does not write an entitlement. Verify the two-item paid invoice and signed webhook separately at renewal. Existing subscribers with the Module already attached see its status. Removal and switching a combined plan are outside this step.

### P8.4 — Test Checkout

The public [Plans page](../../src/app/plans/page.tsx) returned all six matching Test Base price IDs across the monthly and annual views. Guests see optional pricing. A signed-in User eligible for new Checkout can check **Add Building Standards** on one Plan. The server rechecks the published Base and retrieves the matching active add-on. An open Checkout can resume only with the same selection. Existing subscribers use the separate P1.1 review.

| Test Plan | Base monthly | Combined monthly | Base annual | Combined annual |
|---|---:|---:|---:|---:|
| Plus | $20 | $30 | $180 | $270 |
| Pro | $30 | $40 | $270 | $360 |
| Ultra | $45 | $55 | $405 | $495 |

The [webhook](../../src/app/api/billing/webhook/route.ts) accepts signed Test `invoice.paid` evidence for the configured Stripe account. It matches the Checkout subscription metadata, owner, Customer, two distinct items, product and price pairs, USD amounts and overlapping periods. It records one P7 history row per invoice. Duplicate deliveries preserve the first row. Unsupported or incomplete invoices do not grant access. The original Checkout receipt path remains separate. No subscription event deletes history.

**Signed-in Test walkthrough**

1. Use a synthetic Test User without an existing subscription. Confirm Stripe Test mode and that the Test webhook forwards `invoice.paid` and Checkout events to `http://localhost:4444/api/billing/webhook` with the correct signing secret. Never share the secret.
2. Open [monthly Plans](http://localhost:4444/plans?billing=month) or [annual Plans](http://localhost:4444/plans?billing=year). Check the default unchecked state and select the add-on on Pro. Choose **Get Started** and verify both items, Test mode and total before submitting. This creates a recurring Test subscription if paid.
3. Complete Test payment and verify Checkout confirmation, successful signed delivery and one owner-scoped history period. Resend the same invoice and confirm no duplicate. Use a separate new Test User for Base alone and expect no Module history.

### Remaining integration steps

For existing single-item Base subscribers, **Review Plan Change** selects the dedicated Test portal `bpc_0Ut799d0duLVF3aezR5OCIHA` for the six verified ThreeD Billing offers. Both current and requested Product and Price pairs must match. Stripe requires payment-method updates enabled alongside price switching. The configuration uses `create_prorations`. The default portal and Live mode remain unchanged. The review does not add Building Standards. Existing-subscriber Module changes still require the separate flow below.

1. Complete the signed-in Test walkthrough. Keep Test and Live bindings separate.
2. Review billing timing and proration for adding and removing the Module. Stripe supports [multiple products on one subscription](https://docs.stripe.com/billing/subscriptions/quantities). The [Customer Portal limitations](https://docs.stripe.com/customer-management#limitations) require a separate item-change flow. Preview charges and confirm the intended item. Preserve the other item and guard retries against duplicate purchases. Keep single-item checkout and portal controls working.
3. Extend the existing signed [webhook](../../src/app/api/billing/webhook/route.ts) for [subscription and invoice events](https://docs.stripe.com/billing/subscriptions/webhooks). Reconcile current state on duplicate or out-of-order deliveries. Verify historical paid periods separately from the latest invoice before writing any history. Resolve explicit account deletion and pre-subscription research policy first.
4. Verify consent, cancellation, plan changes, late payments, refunds, outages and reactivation before wiring restrictions into Advisor, Project and Scene. No silent upgrades or retroactive data removal.

## P7–P9 — Delivery status

| Phase | Deliverable |
|---|---|
| P7 — Physical Schema | History migration confirmed. Obtain separate approval for any further persistence. |
| P8 — Stripe integration | Direct Test transactions and hosted Session creation verified. Signed-in payment, end-to-end webhook delivery and lifecycle reconciliation remain open. |
| P9 — Implementation roadmap | Sequence rollout for existing Users, server enforcement, account management, Module UI, guidance, rollback and acceptance checks. |

## Acceptance criteria for future implementation

- Exercise all seven purchase configurations, including direct requests that bypass navigation. Verify that a Billing Account, Customer or old receipt alone grants no premium access.
- Test expiration during autosave, downgrade, scheduled cancellation, failed payment, provider outage, duplicate events and reactivation using mocked billing and isolated persistence.
- Compare record IDs, contents, associations and file references before and after transitions. Permit expected Billing status and history changes. Require zero subscription-driven deletions or broken links.
- Verify former subscribers can read authorized saved work without writes. Revoke Project access and verify historical access cannot bypass that change.
- Confirm the existing Design workflow, Undo and Project Save work with the Module disabled. Use only localhost:4444 for signed-in Test review.
