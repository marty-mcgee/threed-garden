# ThreeD Cart — Experience, Commerce API and verification

**C3–C6 discussion draft · January 1, 2027**

[Main plan](threed-cart.md) · [Ownership](threed-cart-ownership.md) · [Lifecycle](threed-cart-lifecycle.md)

These are proposed interactions and test criteria. The current App still uses [Plans](../../src/app/plans/page.tsx) and [My Account](../../src/app/dashboard/account/AccountSubscription.tsx) for Billing. No Cart screen, API endpoint, simulator or fulfillment worker exists in this proposal.

## C3 — User experience

**Plans + Pricing** lets a Guest or signed-in User choose a Base Plan, interval and optional Module. **Add to Cart** saves the selection in ThreeD. **My Account → Subscription** opens a proposed change against the User's current subscription. A **Cart** entry in App navigation returns to the default selection and any unresolved Order. Its count excludes the existing Base Plan and items in submitted Orders.

### Review for an existing subscriber

~~~text
ThreeD Cart                                  Test

Current Subscription
ThreeD Plus                           $20 / month

Your Changes
Building Standards                    +$10 / month
Remove

Proposed Monthly Total                 $30 / month
Due Today                              To be calculated
Effective Date                         To be confirmed

Continue Shopping                      Review Order
~~~

The example uses Test prices. **Review Order** requests final terms without creating a transaction. Show immediate charges, credits, taxes where applicable, effective date and renewal terms before enabling a separate **Confirm Change** action. If the quote fails, keep the Cart editable and offer **Retry Quote**. Never present a missing amount as zero.

### Guest sign-in and recovery

| Situation | ThreeD shows | Primary action |
|---|---|---|
| Guest returns in the same browser | Saved selections and a reminder that signing in enables account recovery | Sign In to Continue |
| User has a conflicting draft | Guest and account selections side by side, or stacked on mobile, with the proposed result below | Review Merge |
| Merge choices are complete | Items to retain, changed intervals and anything left out | Confirm Merge |
| The current subscription changed | Previous and current terms with the changed lines identified | Review Changes |
| Confirmation requires customer action | Existing Order and next required step | Resume Payment |
| Payment outcome is unknown | Order reference and last verified update | Check Status |
| Paid, awaiting fulfillment | Payment received and Module activation pending | Check Status |
| Attempt definitively failed | Reason when safe to display, unchanged selection and retry eligibility | Retry Payment or Review Changes |
| Billing verified fulfillment | Order receipt, resulting subscription and effective date | View Subscription |

Use one solid green primary action per step and quieter secondary actions. Follow [ThreeD Styles](../../.agents/skills/threed-styles/SKILL.md). Keep the primary action reachable by keyboard and on narrow screens. Identify errors in text, announce status changes and return focus to the affected selection. Preserve work when a dialog closes. Distinguish leaving review from requesting cancellation.

## C4 — Provider-neutral Commerce API

The following internal operations are contracts for discussion. They are not public routes. The server derives identity and environment. The adapter receives only the data needed to execute the authorized operation. Cart never accepts external identifiers as ownership proof.

| Operation | Request | Result or failure |
|---|---|---|
| List capabilities | Seller, environment and purchase intent | Whether quotes, new subscriptions, changes, lookup and cancellation are supported. Unsupported actions remain unavailable. |
| Quote | Validated offer IDs, quantities, interval, optional subscription target and revision | Quote ID, terms revision, currency, recurring amount, immediate charges, credits, effective date and expiry. Estimates cannot be confirmed. |
| Submit | Frozen Order, accepted quote, attempt ID and retry identity | Verified outcome, required next action, processing or unresolved. Never automatically submit a second purchase. |
| Look up attempt | Attempt ID and server-resolved provider reference | Authoritative status and verified evidence, or unresolved if evidence is missing. |
| Request cancellation | Authorized attempt and reason | Cancellation pending, confirmed, unsupported or already settled. A request alone cannot settle an Order. |
| Receive event | Adapter-verified message and scoped event identity | Normalized evidence tied to an attempt. Reject mismatched owners, environments or amounts. Deduplicate before applying effects. |

Represent money as integer minor units with currency. Keep recurring amounts distinct from amounts due now. The adapter owns external IDs, signature verification, SDK errors and provider-specific redirects. Cart owns Order and attempt identities. Billing owns quote eligibility, the subscription target and fulfillment. A browser return only requests a fresh status check.

First run the same scenarios with no adapter and a deterministic simulator. The simulator must support delayed, duplicate, reversed and missing events. Then replace it with a Test adapter without changing ThreeD IDs or Cart logic. Stripe is the first example provider. This requires a seller-owned offer catalog independent of the existing Stripe lookup.

## C5 — Billing and Module access

The [Billing plan](billing-module-entitlements.md) remains the authority for the paid Module policy. P8.5 stays paused during design.

| User intent | Confirmed Order contents | Required Billing result |
|---|---|---|
| New Plus subscription | One Base item | One active Base subscription. No Building Standards grant. |
| New Plus with Building Standards | One Base and one compatible Module | One subscription and one verified Module entitlement. |
| Add Building Standards to Plus | One addition targeting the existing subscription | Preserve the Base identity and verify the Module's paid period. |
| Remove purchased Building Standards | One removal targeting the existing Module | Preserve Plus. Show the agreed end date and retain eligible access until it takes effect. |
| Remove an unconfirmed selection | No Order | No external call and no access change. |

Cart displays the verified result. Billing computes `none`, `read` or `full` from current and historical rights. Building Standards still verifies research and Project ownership. Expiration cannot delete data or disable free-form Design. Changes to proration, refunds, trials, grace periods and pre-subscription research rights require policy decisions.

## C6 — Acceptance scenarios

Each row needs observed evidence before the corresponding feature can be called complete. No scenario below is recorded as a passing Cart runtime test.

| Scenario | Evidence to collect |
|---|---|
| No provider or credentials | Save, reopen, change and review a Guest Cart. Show zero external calls and no available financial confirmation. |
| Guest merge cancelled, accepted and replayed | Compare both source revisions. Prove no silent loss, one transfer, no duplicate items and no access through the consumed Guest session. |
| Deferred merge on a [shared browser](threed-cart-ownership.md#shared-browser-and-deferred-merge) | Sign out as A and sign in as B. Verify B cannot discover or claim A's pending selection. Sign back in as A and confirm it remains recoverable once. |
| Project permission revoked | Hide private Project context. Verify the purchaser retains Order history and other Project participants receive no Cart rights. |
| Two owners or environments | Deny access to another owner's Cart, Order and target subscription. Reject Test references in Live. |
| Two devices confirm concurrently | Show one accepted Order and one dispatch for the revision. A competing operation on the same subscription must stop. |
| Price or interval changed | Preserve the selection, show the revised quote and require renewed consent. |
| Payment action interrupted | Resume the original attempt. Verify no duplicate charge after closing the browser or losing the response. |
| Cancellation races success | Deliver both event orders and replay each. Prove the same reconciled outcome with no double fulfillment. |
| Decline followed by retry | Authorize a fresh attempt only after definitive failure. Preserve the original attempt and Order terms. |
| Paid while Billing is unavailable | Recover fulfillment without charging again. Verify one intended subscription change and one entitlement period. |
| Module ends and later reactivates | Compare stored research, associations, Cart and Order IDs before and after. Confirm read-only history and restored access under the same ownership checks. |
| Provider replaced | Run the same cases with a simulated adapter and Test integration. Compare internal identities and outcomes. |
| Desktop and phone, light and dark | Inspect the real rendered flow, keyboard navigation, error recovery and visible totals on localhost:4444. |

Before implementation, review the C1 decisions, transaction boundaries and required persistence with Marty. Keep existing Billing checkout available while testing the independent Cart path.
