# ThreeD App — Ecommerce

**Separate commerce proposal outside the current [ThreeD App Instance hierarchy](app-module-architecture.md)**

Ecommerce remains a separate proposal. Users cannot create or own Ecommerce instances. Billing belongs to Account.

ThreeD Ecommerce is a separate ThreeD App Module. **Billing is tied to Cart.** A User can discover an offer through Ecommerce, place it in ThreeD Cart and review the purchase there. ThreeD Billing handles the financial operation for the confirmed Cart Order and returns the result to that Order.

The separate Module and the Cart–Billing relationship are established decisions. The storefront scope, record names, cardinalities and service operations below are proposed for review. The [current Schema exports](../../src/libraries/schema/index.ts) contain Billing. Cart and Ecommerce remain in planning.

## First purchase journey

A Plus subscriber sees Building Standards in Ecommerce. The listing describes the Module and shows eligible pricing supplied by Billing. The User chooses **Add to Cart**. Cart recognizes an existing Plus subscription and prepares one Module addition. With the current Test examples, the review shows $20 monthly for Plus, $10 for Building Standards and $30 as the proposed monthly total. Billing supplies the amount due today and effective date separately.

Only the User's confirmation of the reviewed Order authorizes submission. Billing associates its operation with the Order and affected Order Item. The User can return to Cart to check the result even if the listing later disappears. Building Standards continues to check Billing access and research ownership.

## Module boundaries

| Authority | Owns | Boundary |
|---|---|---|
| Ecommerce | Storefronts, listings, collections, display order and publication | Resolves approved seller offers and passes a selection to Cart. Publishing a listing cannot create a charge. |
| Cart | Guest and User Carts, selections, reviewed Orders, immutable Order Items and attempt history | Presents the review, collects confirmation and tracks Billing outcomes. |
| Billing | Commercial Plans, subscription offers, quotes, payment reconciliation, subscriptions and entitlements | Resolves the Cart owner's Billing Account and the confirmed Order before financial execution. |
| Selling Module | Product identity, visibility and fulfillment rules | Exposes only approved public information. Billing is the seller for the first subscription journey. |
| Provider adapter | External API translation, verification and reference mapping | Stripe is an example. No external Product, Price, session or customer ID becomes a ThreeD identity. |

## Schema-first relationships

~~~mermaid
erDiagram
    ECOMMERCE ||--o{ STOREFRONT : manages
    STOREFRONT ||--o{ LISTING : publishes
    LISTING ||--o{ LISTING_OFFER : presents
    SELLER_OFFER ||--o{ LISTING_OFFER : supplies
    LISTING_OFFER o|--o{ CART_ITEM : originates
    CART ||--o{ CART_ITEM : contains
    CART ||--o{ CART_ORDER : originates
    CART_ORDER ||--|{ ORDER_ITEM : freezes
    CART_ORDER ||--o{ TRANSACTION_ATTEMPT : tracks
    TRANSACTION_ATTEMPT ||--o| BILLING_OPERATION : requests
    BILLING_ACCOUNT ||--o{ BILLING_OPERATION : owns
~~~

**Storefront.** A Storefront is proposed content managed within the App Instance's Ecommerce Module. Listings and collections belong to it. A listing can present several approved offers, such as monthly and annual terms. One offer may appear in several listings. Publishing permissions are administrative responsibilities and confer no ownership of the Module.

**Cart selection.** A Cart Item always references a typed ThreeD seller offer. Its originating listing is optional so My Account and Plans can also send selections directly to Cart. The Cart owner is independent of the Storefront publisher. Removing a listing cannot remove selections or invalidate purchased rights.

**Cart and Billing.** A draft does not require a Billing Account. Each purchase attempt for a confirmed Order requests at most one Billing operation. The operation must resolve to exactly one Order through that attempt, one verified Billing Account and the applicable Order Items. The authenticated Order owner must match the Billing Account owner in the same environment. A retry of the same request uses the same attempt identity. A genuinely new attempt requires definitive resolution of the previous one.

**Subscription continuity.** A new purchase can produce one Base subscription with optional items. A later Cart Order may change that same subscription. Keep the originating Order and subsequent changes traceable. Recurring renewals reference the existing Billing subscription and its purchase history without creating a new shopping Cart on each renewal.

## Provider-independent service boundaries

| Step | Request and result |
|---|---|
| Browse | Ecommerce returns published listings and seller-approved information. Missing provider connectivity must not erase catalog content. |
| Select | Cart resolves the seller offer, checks eligibility and saves the selection. Guests can save and later merge at sign-in. No provider account is required. |
| Review | Cart asks Billing for verified terms using the owner, offer revisions, quantities and any existing subscription target. Changed terms require renewed review. |
| Confirm | Cart freezes the selection and sends Billing the Order ID, affected item IDs, attempt ID, quote and authorized intent. Billing verifies these against server records before dispatch. |
| Reconcile | Billing verifies the result and returns the operation outcome to Cart. Only Billing determines subscription access. A redirect or a listing cannot prove payment. |

If an offer disappears, mark the draft item unavailable and preserve it for correction. If payment status is uncertain, show the original Order and check its attempt. If payment succeeded but fulfillment is delayed, retry fulfillment alone. Subscription status never deletes Storefront, Cart, Billing, research or Design history.

## Delivery milestones

| Phase | Decision or deliverable | Acceptance example |
|---|---|---|
| E1 | App Instance activation and administrative publication | Verify that a User purchase cannot enable Ecommerce, create a User-owned Storefront or grant publishing rights. |
| E2 | Seller catalog and typed offer references | Show monthly and annual terms without copying provider IDs into Ecommerce identities. |
| E3 | Storefront navigation and product detail | Browse and inspect Building Standards with no Cart mutation until selection. |
| E4 | Cart handoff | The same offer selected from Ecommerce and Plans resolves consistently. Repeated selection cannot duplicate a quantity-one Module. |
| E5 | Cart–Billing reconciliation | Trace a confirmed Order to the Billing operation and back. Reject mismatched owners, duplicate fulfillment and cross-environment references. |
| E6 | Recovery and verification | Test Guest merge, unpublished offers, stale quotes, provider outage, cancellation and delayed fulfillment. Preserve the Order after a listing is retired. |

## Next decision

Review storefront availability separately from the App Instance hierarchy. Preserve the relationship between Cart Orders and Account Billing.

See the [Cart master plan](threed-cart.md), [Cart ownership](threed-cart-ownership.md), [lifecycle](threed-cart-lifecycle.md) and [Billing plan](billing-module-entitlements.md). Existing Checkout remains in place. This plan authorizes no migration, provider operation or live change.
