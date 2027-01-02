# ThreeD Cart — C1 ownership and relationships

**January 1, 2027 · ThreeD Cart architectural reference**

[Cart master plan](threed-cart.md) · [App architecture](app-module-architecture.md) · [Billing checkpoint](billing-module-entitlements.md)

**Agreed.** Guests can save a Cart before signing in. Signing in provides a merge step. Cart is planned separately and works without a payment provider.

**Open.** How many editable Carts may a User maintain in one environment? Keep this decision open in the logical model. No uniqueness constraint, storage choice, physical Schema or SQL is approved here.

## Current Schema evidence

| Existing source | Observed relationship | Consequence for Cart |
|---|---|---|
| [User](../../src/libraries/schema/auth/index.ts#L19) | The primary key is `user.id`. | Use the authenticated ID for signed-in ownership. Guest identity needs a separate boundary. |
| [User sessions](../../src/libraries/schema/auth/index.ts#L70) and [Dashboard](../../src/app/dashboard/page.tsx#L28) | A session requires a User ID. The Dashboard uses the same fallback component key for unsigned visitors. | Neither a fabricated User nor the shared `guest` key can establish private Guest Cart ownership. |
| [Project permissions](../../src/libraries/schema/project/index.ts#L205) | Project access can be granted or blocked independently of ownership. | A Project role cannot confer purchasing permission, reveal a Cart or transfer an Order. |
| [Billing Account](../../src/libraries/schema/billing/index.ts#L8) | A User has zero or one Billing Account. Customer links are scoped by Account and mode. | A Guest or Free Account can save selections before a Billing Account exists. |
| [Checkout receipts and Plans](../../src/libraries/schema/billing/index.ts#L51) | The receipt key is an external session ID. The Plan key combines mode and an external Price ID. | Neither can be the durable ThreeD Order or offer identity. |
| [Subscription lookup](../../src/libraries/services/billing/checkout.ts#L117) | Billing currently obtains subscription and item identities from Stripe. | A change requires a stable ThreeD Billing target and a version check. |
| [Module access periods](../../src/libraries/schema/billing/index.ts#L71) | Historical evidence belongs to a Billing Account. | Billing evaluates access. A Cart, Order or payment return cannot grant access. |

The [Schema exports](../../src/libraries/schema/index.ts) have no Cart domain yet. The identities below describe proposed contracts for review.

## Who owns what

Each Cart has exactly one owner at a time, either a Guest session or a signed-in User. Opening a Cart from a Project does not share the Cart with Project collaborators. The same User may retain many past Carts and Orders regardless of the editable Cart limit.

~~~mermaid
erDiagram
    GUEST_SESSION o|--o{ CART : holds
    USER o|--o{ CART : owns
    USER ||--o| BILLING_ACCOUNT : owns
    CART ||--o{ CART_ITEM : contains
    CART ||--o{ ORDER : originates
    USER ||--o{ ORDER : confirms
    ORDER ||--|{ ORDER_ITEM : freezes
    ORDER ||--o{ TRANSACTION_ATTEMPT : tracks
    TRANSACTION_ATTEMPT ||--o{ PROVIDER_REFERENCE : correlates
    BILLING_OFFER ||--o{ CART_ITEM : identifies
    BILLING_OFFER ||--o{ ORDER_ITEM : identifies
    BILLING_ACCOUNT ||--o{ BILLING_SUBSCRIPTION : retains
    BILLING_SUBSCRIPTION o|--o{ ORDER_ITEM : targets
~~~

The two optional Cart owner edges are mutually exclusive and exhaustive. The diagram shows lifetime counts for the first Billing journey. A new purchase has no existing subscription target. A change requires one.

| Owner | Internal identity | Responsibility |
|---|---|---|
| Cart | Guest session, Cart ID and revision | Verify control of the Guest session or ownership by the signed-in User on every request. Detect stale changes across tabs and devices. |
| Cart | Item ID | Reference one Cart, one selling Module, a typed offer ID, intent and permitted quantity. |
| Billing | Offer ID and terms revision | Resolve Plan or Module, interval, currency, eligibility and versioned terms. Map external prices inside the integration boundary. |
| Billing | Subscription ID and revision | Resolve exactly one owner and environment. Preserve previous subscriptions and allow one active Base Subscription per Account per environment. |
| Cart | Order ID and Order Item IDs | Freeze owner, selection, targets, accepted terms, amounts and confirmation time once per confirmed Cart revision. |
| Cart | Attempt ID | One Order may need several attempts. Repeated delivery of the same request reuses its attempt. |
| Commerce adapter | Provider reference | Scope external references by provider, provider account, environment, object type and external ID. Keep credentials and raw payment details outside Cart. |

Billing is the seller for Plans and Module subscriptions. Building Standards retains its research. ThreeD retains Design authority. Future sellers must provide their own validated offer references. The browser cannot nominate a table, price or provider ID as authority.

## Guest save and sign-in merge

Proposed first experience, independent of the editable Cart limit:

1. A Guest saves a selection and can return from the same browser. Use a private Guest session. A visible Cart ID alone must never authorize access. Decide retention and recovery before choosing storage.
2. On sign-in, verify both the Guest session and the authenticated User. Secure the source for review as described below. Only then load the User's saved Carts and subscription context in the same environment.
3. Present a review with the Guest selection, existing selection and proposed result. If there is no destination, offer to claim the Guest Cart. If there are several, let the User select the destination. Leave other Carts untouched.
4. Recheck current offers and eligibility. Collapse identical quantity-one offers. Require an explicit choice for conflicting Plans or intervals. Never sum two Base subscriptions or silently discard an item.
5. Confirm against the reserved source, destination revision and current subscription revision. Apply the merge once and retain the source relationship. A stale review must be refreshed. A retry must return the original result.
6. If the User defers, preserve both selections without combining them. Sign-out must never expose account selections to the next Guest. Merging cannot start checkout, change a subscription or grant access.

**Example.** A Guest selects Pro monthly and Building Standards. On sign-in the User has a saved Plus annual selection. Show both alternatives and the Module's interval-dependent price. If the User already subscribes to Plus, offer to keep Plus and add only the Module. Require a separate explicit Plan-change decision before replacing Plus.

### Shared browser and deferred merge

Consider two people who use the same browser. A Guest selects Pro, signs in as User A, chooses **Decide Later** and signs out. User B then signs in. A safe design must prevent B from inheriting A's unfinished merge merely because the browser still has a Guest session.

Proposed boundary for review:

| Event | Ownership and recovery |
|---|---|
| Before sign-in | Only the current private Guest session can reopen the Guest selection. A copied Cart URL alone is insufficient. Explain that access on a shared browser is shared until the session ends. |
| Sign-in succeeds | Bind the pending merge to the verified User and Guest source revision once. Retire the old Guest access. Keep the account Cart unchanged until confirmation. |
| User defers | Preserve a private pending selection for that User. It cannot initiate checkout and does not count as a second editable Cart. Offer **Resume Merge** after that User signs in again. |
| User signs out or switches accounts | Clear account-specific selections from the visible interface. Start fresh for the next Guest. Another User cannot see, claim or merge the pending selection. |
| Two tabs try to claim one source | Accept a single claim. A second request by the same owner returns its existing review. A different owner receives no Cart details. |
| Guest access expires before sign-in | Do not recover private contents from a Cart ID, email or Project link. Decide the recovery and retention policy independently of subscription status. |

This introduces a pending claim separate from a confirmed merge. The prior Guest selection is preserved while access to it changes. Review whether first sign-in should reserve the selection automatically or require **Keep With My Account** before reservation. A reservation must never act as consent to purchase.

### Project association

The Plus and Building Standards purchase belongs to the Account even when launched from a Project Scene. It needs no Project ID. If a later materials Cart includes a Project reference, check Project visibility before showing its name or live data. When access is revoked, suppress that context while retaining the purchaser's own Order history. A Project Contributor must never inherit the purchaser's billing rights. Keep Project sharing and delegated purchasing outside the first milestone.

## One editable Cart or several?

| Decision point | One shared editable Cart | Multiple named editable Carts |
|---|---|---|
| Return from another device | Resume the same Cart immediately. | Show the last Cart and a way to switch. |
| Guest brings a conflicting Plan | Resolve the conflict now or defer the merge. | Keep a separate alternative or merge into a chosen Cart. |
| Compare Plus and Pro | Use a comparison or saved selection outside the active Cart. | Keep independent drafts for each alternative. |
| Another Cart completes checkout | Check the active Cart revision and subscription. | Revalidate every affected draft before its next confirmation. |
| Future materials and subscription purchases | Require separate checkout groups for incompatible items. | Allow separate shopping purposes, still checking eligibility at confirmation. |

**Recommendation for discussion.** Start with one default Cart that opens across Modules. Keep the question of additional editable Carts separate. A default determines where the Cart button takes the User. It need not determine how many drafts the User can own. In either model, a pending Order is frozen independently and cannot be edited through a merge.

## Two purchase traces

The following ThreeD identities are illustrative. Amounts use the [Test catalog](billing-module-entitlements.md#p82--stripe-test-catalog).

### Existing Plus subscriber

1. User U1 owns Billing Account B1. Billing resolves current monthly Plus subscription S1, its revision and the $20 recurring price.
2. Cart C1 contains one quantity-one change targeting S1 for the $10 monthly Building Standards offer M1. The existing $20 is context only.
3. Review shows $20 current, $10 additional and $30 proposed each month. Quote credits, effective date and amount due today separately. Removing M1 leaves S1 untouched.
4. Confirm Order O1 with one change item. Billing applies the verified change to S1 exactly once. If the legacy provider mapping cannot identify S1 unambiguously, preserve the draft and block submission.

### Guest becoming a new subscriber

1. Guest G2 saves monthly Plus P1 and Building Standards M1 in C2. On sign-in U2 reviews and claims or merges the selection. No existing Billing Account is required.
2. Review contains two items totaling $30 monthly, or one totaling $20 if U2 removes M1. Block a standalone Module purchase. Require matching intervals and currency.
3. Confirm there is no conflicting Base Subscription. Freeze Order O2. Billing resolves or creates U2's Billing Account through its authorized workflow and coordinates one new subscription.
4. Billing links the resulting subscription to fulfillment of O2 without rewriting its contents. If another tab already started a subscription, stop and refresh the review.

## Confirmation and handoff

**Billing is tied to Cart** through the Order and its transaction attempts. Each proposed Billing operation belongs to one attempt and one Billing Account with the same owner as the Order. A later Order may change the subscription established by an earlier Order. [Ecommerce listings](threed-ecommerce.md#schema-first-relationships) can identify how an item was discovered. They have no authority over payment or access.

Cart asks Billing for eligible offers and a quote. Without a provider, internal offers remain selectable and reviewable. Mark stale estimates clearly. Block financial confirmation when final terms are unavailable. Never create a provider Customer just to save a Cart.

At explicit confirmation, recheck ownership, environment, Cart and subscription revisions, offer terms and quote expiry. A changed price requires another review. Record the Order and retry identity before dispatch. Send Billing the Order ID, Order Item IDs, owner, environment, quote reference and typed intents. Billing validates these against its records and uses the provider-neutral Commerce API.

Cart tracks the attempt. A timeout leaves the attempt unresolved. Look it up before authorizing another attempt. The adapter verifies external responses. Billing reconciles the subscription and entitlements. Cart records the result once, even if the browser closes or events arrive twice. Subscription status must never delete Cart, Order, transaction, research or Design records.

## C1 review before physical design

The [C2 lifecycle proposal](threed-cart-lifecycle.md) shows how a submitted Order stays immutable while the User continues shopping. It applies to both editable Cart options.

- Decide whether Users need simultaneous editable drafts or only a shared default and saved alternatives.
- Agree on Guest retention, recovery across devices and deferred merge behavior on shared devices.
- Review Billing's proposed internal offer and subscription identities, including how existing subscribers are matched safely.
- Carry owner mismatch, Guest replay, stale quotes, overlapping checkouts, unavailable providers and duplicate events into C2 and C6. Test and Live references must never cross environments.

These are design criteria. No Cart runtime, migration or provider changes are included.
