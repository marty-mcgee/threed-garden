# ThreeD Cart — C2 lifecycle and recovery

**Proposed behavior for review · January 1, 2027**

[Main plan](threed-cart.md) · [C1 ownership](threed-cart-ownership.md)

An existing Plus subscriber selects Building Standards and closes the payment page. When they return, ThreeD should tell them whether they can continue, whether the payment is still being checked, or whether the Module is ready. They should never have to place a second Order to discover what happened to the first.

## What exists today

The [Billing checkout service](../../src/libraries/services/billing/checkout.ts) can resume an open session for a matching selection. The [Plans page](../../src/app/plans/page.tsx) distinguishes a returned session from a saved receipt. The [webhook](../../src/app/api/billing/webhook/route.ts) records Checkout receipts and qualifying Test invoice periods. These are useful integration points. None establishes a ThreeD Cart, immutable Order or durable transaction attempt.

The state names below are logical proposals. They apply whether a User has one editable Cart or multiple drafts. They do not prescribe tables, routes, retention deadlines or background jobs.

## Cart and review

| Current state | Event | Result |
|---|---|---|
| No Cart | Guest or User selects an offer | Create a draft for the verified owner in this environment. No Billing Account is required. |
| Draft | Add, remove or change a selection | Check the expected revision. Save the edit, advance the revision and invalidate any quote. An empty draft cannot be ordered. |
| Draft | Guest signs in | Present the [merge review](threed-cart-ownership.md#guest-save-and-sign-in-merge). Preserve both selections until confirmation. Deferral initiates no purchase. |
| Draft | Request review | Resolve the current offers, subscription and eligibility. Save the reviewed revision and quote expiry. If final terms are unavailable, keep an editable estimate. |
| In review | Selection, ownership, price, eligibility or subscription changes, or quote expires | Return to draft. Show the difference and require a fresh review. Do not dispatch a transaction. |
| In review | Signed-in owner confirms valid terms | Freeze the reviewed revision, create the Order and reserve its first attempt together. A repeated confirmation returns the same Order. |
| Draft or in review | User sets it aside | Preserve it for later. On return, verify ownership and refresh the terms. Closing a window alone is not a deletion or a cancellation request. |
| Submitted | User continues shopping | Start a new editable revision or another Cart according to C1. Keep the submitted contents immutable and make the pending Order easy to find. |
| Guest draft | Successful merge | Record the destination and consumed source revision. Replaying the merge does not copy items twice. Revoke Guest access to the transferred selection. |

For C1 review, a **default** identifies which Cart opens first. **Saved** describes persistence. A **Project association** could provide shopping context in a later phase. These properties can coexist without introducing separate Cart lifecycles or granting Project collaborators access to purchases.

## Order and transaction attempt

An Order records exactly what the User confirmed. An attempt records one effort to execute that Order. Billing owns the resulting subscription, its effective dates and the entitlement decision.

| Evidence or event | Attempt | Order | Permitted next action |
|---|---|---|---|
| Confirmation recorded before external dispatch | Reserved | Pending | Dispatch the reserved attempt once. Recover the same reservation after interruption. |
| Provider requests authentication or other action | Action required | Pending | Resume the existing action for the same owner. |
| Provider acknowledges processing | Processing | Pending | Check status. No additional payment attempt. |
| Connection drops, browser closes or response cannot be verified | Unresolved, unless stronger evidence is already recorded | Pending | Reconcile by the existing attempt reference. A return URL cannot settle the Order. |
| Definitive decline or verified expiry without a charge | Failed or expired | Needs attention | Offer a retry only after excluding another payable attempt and rechecking the accepted terms. |
| User requests cancellation while payment may still settle | Cancellation requested | Pending | Await a verified result. If cancellation is unsupported, show the pending status and prevent a duplicate charge. |
| Cancellation confirmed and no payment settled | Cancelled | Cancelled | Retain the Order. A later purchase requires fresh review. |
| Payment or a no-charge change is verified, but Billing has not confirmed the requested effect | Succeeded | Awaiting fulfillment | Retry reconciliation or fulfillment only. Never retry payment. |
| Billing confirms the intended subscription or scheduled change | Succeeded | Completed | Show the result and effective date. A scheduled change grants no early access. |
| A later refund, reversal or correction is verified | Preserve the original attempt | Record a linked adjustment | Reconcile financial and entitlement effects separately. Retain the original terms and history. |

For a retry with identical, still-valid terms, keep the Order and allocate a new attempt only after the previous one is definitively closed. Changed terms require a new confirmed Order linked to the previous one. Never replace the amount or items on the original Order.

## Concurrency and safety rules

1. Validate the actor, owner, environment, Cart revision, quote and subscription revision at confirmation. Guests can save and review selections. Confirming a subscription requires sign-in.
2. Admit one Order per confirmed Cart revision. Across Carts and devices, allow only one unresolved operation for the same Base purchase or subscription target. A second tab opens the pending Order or refreshes its review.
3. Record confirmation and retry identity before calling an adapter. On a crash after dispatch, reuse the attempt identity for lookup or safe replay. If a provider cannot establish the outcome, surface the unresolved Order for investigation.
4. Match evidence to the selling Module, owner, provider account, environment, Order, attempt, items, currency and accepted amounts. Quarantine mismatches. Duplicate events must have no additional effect. Stale events cannot undo stronger evidence.
5. A late success racing a cancellation must trigger reconciliation before any further charge. A paid Order with missing fulfillment remains recoverable. A refund is a separate authorized action.
6. Subscription changes cannot delete Carts, Orders, attempts, research, links, Projects or Designs. Keep the distinction between removing a draft selection, cancelling a pending Order and requesting cancellation of a purchased Module.

## Worked examples

### Existing Plus subscriber

The Cart contains one $10 monthly Module change. The existing $20 monthly Plus Plan is displayed for context. The proposed recurring total is $30. Only Billing can supply the amount due now and the effective date. An unavailable quote must not be presented as $0 due.

If the User leaves after confirming and a paid event arrives first, show **Payment Received** while Billing reconciles the change. Resume the same Order on return. Once Billing confirms activation, show **View Subscription**. A duplicate notification must not add a second Module or record another payment.

### Guest with a conflicting selection

A Guest saves monthly Pro and Building Standards. After sign-in, the User has an annual Plus draft. Preserve both until the User chooses a Plan and interval. If they choose annual Plus with Building Standards, review $180 + $90 = $270 annually using the current Test examples. Never combine the monthly and annual selections silently.

If another device starts Plus before confirmation, invalidate the new-subscription quote. Offer a new review targeting the existing subscription. Do not turn the original confirmation into permission to modify a different purchase.

## Decisions remaining

- C1 still governs editable Cart count, Guest retention, recovery and deferred merge behavior.
- Billing must establish quote validity, price-change handling, credits, proration and effective dates before financial confirmation is enabled.
- C3 should show the difference between resuming a payment, checking its status and retrying after a verified failure. C4 must specify which provider capabilities support those actions.
- C6 must test both event orders for cancellation and payment, interruption before and after dispatch, duplicate confirmations, delayed fulfillment and stale Guest merges. This document defines expected behavior only.
