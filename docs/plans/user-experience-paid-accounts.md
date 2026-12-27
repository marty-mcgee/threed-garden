# ThreeD App v0.48.x — User Experience & Paid Accounts

Marty approved this direction on December 26, 2026. The baseline is v0.47.5, commit `66813994`. The ten versions below are development milestones for one combined production release. Keep the package version unchanged during development. Track release evidence in the [release records](../releases/README.md).

On December 27, 2026 Marty approved local migrations for private Project organization and revocable signed-in client reviews. Paid Account comparisons remain informational. Enforcement and quota-dependent behavior are deferred until commercial terms are approved.

## Product outcome

Help a first-time user create, change and save a useful Project within five minutes. Help a returning professional reopen it, price the work, present options, collect feedback and reuse the result. Start with landscape contractors, home designers, remodelers and professional garden planners. Keep garden automation, Characters and Simulations discoverable.

Free users should be able to complete a real task before deciding to subscribe. Test whether people will pay for more capacity, faster repeat work and client deliverables. Keep workspace complexity independent of payment. A professional can choose Simple, and a new user can explore advanced controls.

## Delivery order and acceptance

### v0.48.0 — UX audit and workspace simplification

The [workspace audit](workspace-ux-audit.md) records the first findings and checks.

Walk through first visit, sign-in, Project creation, first edit, Save Project, reopen, estimate, presentation and account management. Compare a new owner, returning owner, invited collaborator and guest. Record the route, task, observed friction, severity and reproducible before/after check. Label source observations separately from browser observations. Prioritize data loss and blocked tasks before reducing clicks.

Introduce Simple, Advanced and Professional workspace options. Group secondary controls behind relevant actions. Preserve the established navigation, view order, selection, draft, Undo history and active Scene when switching. Verify keyboard focus, touch targets, narrow widths and both themes. Users must always be able to recover hidden tools and return to their previous work.

### v0.48.1 — Purpose-based onboarding

Offer Home Design, Garden Planning, Construction Estimate, Interactive Experience, FarmBot Installation and Start from Scratch. Each entry should explain the first action, offer relevant sample content and lead into the existing Project creation flow. Make the tour skippable and replayable. FarmBot planning is materials-only.

Verify each path opens the expected workspace. Time an unassisted first edit and save, then reopen the Project and confirm the edit. Record actual timing and failure points against the five-minute target.

### v0.48.2 — Dashboard and Project management

Lead with Resume and Recent Projects. Add meaningful thumbnails, last edit, status, favorites, search, filters, folders or collections, tags, client context and collaborator indicators. Show costs and storage only where authorized. Support templates, duplication, archive, restore and recoverable history.

Verify an owner can find, duplicate and recover work without overwriting the original. Verify invited users and guests cannot see restricted fields, thumbnails or actions. Distinguish Project recovery from estimate revisions.

### v0.48.3 — Unified plans and Paid Account capabilities

See the [subscription and access review](account-billing-schema.md#subscription-and-access-review) for the current customer paths, status checks and unresolved enforcement decisions.

Reconcile the [proposed pricing guide](../../src/app/dashboard/pricing/plans.ts) and the [subscription page](../../src/app/plans/page.tsx). The guide proposes Explorer, Creator and Studio. The subscription page recognizes ThreeD Plus, Pro and Ultra. Use one customer-facing comparison and one mapping from approved offers to capabilities. Keep Stripe as the source of checkout amounts, currencies and billing intervals. Handle archived prices and unknown offers explicitly.

Define who owns each resource, how usage is counted, when access changes and which actions remain available. Cover free, trial, active, past-due, canceled, expired, legacy and unavailable subscription states. Test the matrix with mocked Stripe responses before enforcement. A missing response must never silently downgrade an account or grant paid access.

### v0.48.4 — My Account and subscription management

Connect My Account, Plans and Billing Reports. Show current plan, status, renewal or end date, usage by Project, remaining capacity, storage cleanup and notifications. Reuse existing checkout and Customer Portal paths for eligible plan changes, invoices, payment methods and cancellation. Explain unavailable actions. Show the timing and effect of a change before confirmation.

Verify success, cancellation, retry, failed payment and delayed confirmation. A return from checkout alone cannot establish payment. Preserve existing subscriptions and separate Test and Live identities.

### v0.48.5 — Contextual upgrades and resource limits

Offer an upgrade at a relevant action such as creating another Project, adding storage, inviting an editor, capturing a revision or branding a report. Show current usage, benefit, price, billing period and a way to continue or manage usage. Preserve unsaved edits across dismissal and checkout.

After policy approval, enforce limits at the owning service. Exercise just below, at and above each boundary, concurrent requests, duplicate retries and downgrades. Preserve existing content, access to recovery and export, and a path to reduce usage. Never delete data to enforce a quota.

### v0.48.6 — Command palette and contextual Learn

Offer Ctrl+K, a platform-appropriate shortcut and a visible touch control. Search permitted commands, Projects, assets and Learn Guides. Support keyboard navigation, Escape and focus restoration. Respect text entry, modal dialogs and active Design operations.

Connect relevant DetailsCard and estimate actions to contextual help, examples and optional onboarding checklists. Verify results follow ownership and visibility changes. The [five estimate walkthroughs](../users/materials-estimates/README.md) have private Learn records. Only surface records readable by the current viewer.

### v0.48.7 — Client Presentation Mode

Build a read-only walkthrough with saved viewpoints, before/after designs, material alternatives, optional cost comparisons, branding and presentation-specific visibility. Let the owner preview exactly what a client can see, grant limited access and revoke it.

Support proposal review, requested changes, approval and a final estimate tied to a particular revision. Verify changes after approval require a new review. Check direct URLs, expired and revoked access, and exclusion of private costs, suppliers, metadata and editor controls.

### v0.48.8 — Product analytics and conversion measurement

The [measurement definitions and privacy review](product-metrics.md) describe the synthetic cohort checks and the decisions required before collection.

Define first Project creation, first successful save, time to first meaningful Design, first estimate, seven-day return, paid conversion, upgrade abandonment and optional cancellation reasons. Specify each denominator, observation window and retry rules before collection. Distinguish checkout starts from confirmed subscriptions.

Test event counts with synthetic sessions and a disabled-collection path. Exclude Project content, names, material prices, supplier records, payment details and free-form input. Review consent, retention and access before enabling collection. Do not claim improvements until measurements exist.

### v0.48.9 — Documentation, Learn Guides and combined release preparation

Update the account and Project walkthroughs, onboarding, plan comparison, upgrade and downgrade guidance, client review instructions and troubleshooting. Capture actual App screens with captions and accessible alternatives. Verify approved saved Guides in the reader and test guest visibility. Keep publication separate.

Recheck the end-to-end journey on desktop and mobile with representative access levels. Record outstanding evidence and regressions. After all milestones are ready, prepare one manual release handoff using the confirmed version and repository release workflow.

## Proposed offers for evaluation

These USD amounts and allowances are hypotheses. Confirm them against approved offers, operating costs, existing customer commitments and observed usage before exposing prices or enforcing limits.

| Capability | Free | ThreeD Plus | ThreeD Pro | ThreeD Ultra |
| --- | ---: | ---: | ---: | ---: |
| Monthly / annual | $0 / $0 | $12 / $120 | $29 / $290 | $79 / $790 |
| Owned Projects | 2 | 20 | 100 | 500 |
| Storage | 500 MB | 10 GB | 50 GB | 250 GB |
| Estimate revisions | 2 | 10 | 50 | 200 |
| Material Library | Limited | Included | Included | Included |
| Professional PDFs | — | Included | Included | Included |
| Custom branding | — | — | Included | Included |
| Collaboration and advanced Simulations | — | Limited | Included | Included |
| Organization management and priority support | — | — | — | Included |

Keep 2D and 3D Design, garden planning and basic estimates available across tiers. Define the meaning of limited access, revision scope, storage units, shared-resource counting and legacy access before rollout. Verify an organization model before selling team administration.

## Implementation boundaries

- Follow the [App architecture](app-module-architecture.md) and [Billing contracts](account-billing-schema.md). Design maps to the existing threed domain. Billing is a peer Top Module. The [current schema](../../src/libraries/schema/billing/index.ts) permits at most one Paid Account per owning User. Do not infer team ownership or paid capabilities from a customer record.
- Preserve Project authorization, explicit Save/load, existing Stripe behavior and the distinction between subscription access and Project grants. A purchase cannot confer access to another owner's data.
- Obtain explicit approval for schema or persistence expansion. Use mocked payment, storage, analytics and device boundaries. No live billing changes, publication, device commands, Git writes or deployment are authorized by this plan.
- For each milestone, record acceptance criteria before edits, run focused checks and fresh TypeScript as applicable, review the diff and distinguish offline checks from signed-in, Developer and production evidence. Follow [validation guidance](../agents/VALIDATION.md) and the applicable Admin, Learn and release skills.

## First action

Start the v0.48.0 audit with a homeowner creating and saving a first Design and a contractor reopening a Project to prepare a client estimate. Compare what each sees when opening My Account and Plans. Use the results to select the first workspace simplification.
