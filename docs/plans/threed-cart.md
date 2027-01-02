# ThreeD Cart — Main Plan Goal

**January 1, 2027 · Agreed direction · Planning only**

Give Users one place in ThreeD App to choose products, change quantities, review an order and continue to checkout. ThreeD Cart is a separate commerce proposal. A User must be able to build and review a Cart without any payment provider connected. Stripe is the first example of an external commerce API.

## Current planning checkpoints

**Billing is tied to Cart.** Each confirmed financial attempt belongs to a Cart Order. Billing verifies the Order owner, executes the authorized operation and returns its result to Cart. [ThreeD Ecommerce](threed-ecommerce.md) is a separate proposal that can send selections to Cart. Cart can also receive selections from Plans and My Account.

[Cart ownership and relationships](threed-cart-ownership.md) traces both purchase journeys and the handoff to Billing. **Guests can save a Cart and merge it after sign-in.** Whether a User can keep multiple editable Carts per environment remains open. Review the [options](threed-cart-ownership.md#one-editable-cart-or-several) before setting that limit.

[C2 lifecycle and recovery](threed-cart-lifecycle.md) defines proposed Cart, Order and transaction attempt transitions. It covers Guest merge, changed terms, interrupted payments and delayed fulfillment without assuming a limit on editable Carts.

[C3–C6 discussion draft](threed-cart-experience.md) connects the proposed User experience to Commerce API operations, Billing outcomes and the acceptance scenarios. These are future implementation criteria. P8.5 remains paused during planning.

## Decision record

| Status | Decision |
|---|---|
| Agreed | ThreeD Cart owns the shopping experience and ThreeD record identities. Billing owns subscriptions and entitlements. A payment provider can be replaced. |
| Agreed | Guests can save a Cart and later merge after sign-in. Subscription changes preserve all records. |
| Proposed | Open a default Cart across Modules. Keep a pending Guest merge private to the signing-in User. Require separate confirmation for merging and purchasing. |
| Open | Decide the editable Cart count, Guest retention and recovery, and whether to reserve a Guest selection automatically on sign-in. |
| Open | Establish internal Billing offer and subscription identities, how to match legacy records, and which terms must be verified before payment. |
| Deferred | Project-specific shopping, other product categories and any physical Schema, API or payment changes. |

### C1 decision example

A Guest has selected Pro monthly with Building Standards. The account they sign into already has a Plus annual draft. Should the User be able to **keep both and edit either later**?

- **Yes** implies multiple editable drafts. The default Cart is a navigation preference. Each draft needs its own revision and confirmation must recheck purchases from other drafts.
- **No** allows one shared editable Cart. Keep the incoming selection private until the User chooses how to merge it. Deferring the decision must leave the account draft untouched.

Both options preserve the Guest's choices. Neither starts a purchase or modifies an existing subscription. This decision can be made independently of whether Cart supports Project references later.

## First User journey

A User with ThreeD Plus wants to add Building Standards while keeping Plus. From My Subscription, the User opens ThreeD Cart and sees the existing Plan, selects the optional Module and reviews the proposed change. Removing the selection before confirmation leaves the subscription untouched.

Using the current Test prices, the Cart shows the existing $20 monthly Plan, the $10 monthly addition and the proposed $30 recurring total. The existing Plan must not be purchased twice. Show any amount due today, credits and effective date separately when verified. If a quote is unavailable, preserve the Cart and explain what remains unavailable before confirmation.

The User can continue shopping or choose **Review Order** as the primary action. Only explicit confirmation may initiate a transaction. After verified payment or a confirmed subscription change, Billing determines access. An abandoned checkout or return URL cannot grant Building Standards access.

## Ownership and relationships

Follow the [Schema-First, Top-Down Module plan](app-module-architecture.md). Billing belongs to Account. Cart connects to Billing through Orders. Its items, orders and transaction records belong to that instance according to the relationships established in C1.

| Owner | Responsibility |
|---|---|
| User and existing authorization services | Identify the actor and verify ownership and permissions on every operation. |
| ThreeD Cart | Own shopping sessions, selections, quantities, order review, internal order identities, transaction history and recovery. |
| ThreeD Billing | Own Plans, eligible commercial offers, subscription changes and Module entitlements. |
| Selling Module | Own product identity, availability, applicable rules and fulfillment. Design retains control of Projects and Design edits. Building Standards retains research and guidance. |
| Commerce adapter | Translate provider-neutral requests and verified responses. Keep provider identifiers in integration references and credentials outside Cart records. |

## Commerce API

Cart core services depend on a ThreeD contract. Keep provider SDK imports, external status values and webhook formats inside adapters. Stripe can handle payment authentication, payment processing, invoices and recurring transactions. Other providers may be added independently.

The contract should support a quote, an explicit checkout request, a status lookup and verified transaction events. Each adapter should declare supported operations. When a provider is missing or does not support an operation, preserve the User's selections and disable only the unavailable action.

Recheck ownership, prices and eligibility on the server before confirmation. Ask the User to review changed terms. Correlate retries and duplicate provider events with the original ThreeD order so they cannot cause a second purchase or duplicate fulfillment.

## Schema discussion

These are candidate names from the planning discussion. No table, migration or provider configuration is approved by this document.

| Candidate | Question to resolve |
|---|---|
| `cart` | Guest or signed-in User ownership. Define the editable Cart limit, Guest retention, transfer and recovery. |
| `cart_items` | How does an item reference its owning Module's offer and distinguish a new purchase from a change to an existing subscription? |
| `cart_orders`, `cart_order_items` | When does a reviewed selection become an immutable order, and which prices and terms must be retained? |
| `cart_transactions` | How do attempts, failures, cancellations, refunds and retries relate to one order? |
| `cart_providers`, `cart_provider_references` | Which provider details need storage, and how are external IDs isolated by provider, account and environment? |

Subscription status must never delete Cart records, order history, transaction references, research, Projects or Designs. Separate authorized deletion workflows remain independent of subscription management.

## Milestones

The acceptance criteria below apply to future delivery. The planning documents describe how to evaluate each phase. They do not record runtime results.

| Phase | Deliverable | Acceptance criterion |
|---|---|---|
| **C1 — Ownership and Schema** | Identify owners, stable ThreeD IDs, cardinalities and references to existing records. | Trace the Plus example from User to Cart, Billing offer and existing subscription without a Stripe ID as an internal key. |
| C2 — Lifecycle | Define Cart, order and transaction states and transitions. | Distinguish editing, abandonment, pending payment, confirmation, failure and recovery. |
| C3 — Experience | Plan entry points, Cart, order review and confirmation using ThreeD styles. | Users can inspect and change a selection without leaving ThreeD or initiating a payment. |
| C4 — Commerce API | Define a provider-neutral contract and verify a simulated adapter before connecting Stripe. | Cart works without credentials. A provider can be replaced without changing Cart ownership or item identities. |
| C5 — Billing integration | Resume P8.5 through the Cart for existing subscribers. | Adding or removing Building Standards preserves the Base Plan and all saved research. Billing alone determines access. |
| C6 — Validation | Exercise permission failures, price changes, duplicate events, cancellation, recovery and environment isolation. | Demonstrate one intended purchase and one fulfillment, with no unauthorized changes or subscription-triggered deletions. |

## Starting point and scope

**Review C1.** Compare the Guest merge and existing Plus examples. Settle the remaining ownership decisions before proposing physical Schema or manual SQL.

Preserve [P8.4 Test Checkout](billing-module-entitlements.md#p84--test-checkout) and the existing Stripe integration throughout planning. The signed-in payment and webhook delivery checks remain open. Use localhost:4444 exclusively for Test. No release version has been assigned.

Models, digital assets, materials, plants, supplies and professional services are future examples for evaluating the design. They are outside the first purchase journey.
