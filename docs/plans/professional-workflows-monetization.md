# ThreeD App v0.49.x — Professional Workflows & Monetization

Marty approved the roadmap on December 27, 2026. Start from [v0.48.9](../releases/v0.48.9.md), commit `95aac05d`. Marty selected [v0.49.9](../releases/v0.49.9.md) for the combined release. See that record for checks and rollout status.

## Outcome

A professional should be able to find a client's work, recover an earlier Design safely, reuse it and present a priced proposal with a clear decision history. Prioritize recoverability and visual history when choosing tradeoffs. Keep existing work accessible regardless of subscription status.

## Delivery and acceptance

| Milestone | Deliverable | Acceptance check |
| --- | --- | --- |
| v0.49.0 | Production stabilization and UX refinements | Check Main and Test parity. Exercise delayed, failed and recovered organization loads. Keep unknown archive state out of Resume and preserve access to existing work and drafts. |
| v0.49.1 | Client management and Project portfolios | Group and filter owned Projects by exact client, including unassigned work. Check similar names, paging, filters, archive and account changes. Keep client information private. |
| v0.49.2 | Branded proposals and quotations | Preview and print the same approved revision and chosen fields. Verify totals, branding, captions and pagination. Exclude unselected costs and supplier data. |
| v0.49.3 | Project templates and reusable Design assemblies | Reuse an owned source with fresh identities. Check dependencies, units, Undo, cancellation and preservation of the original. |
| v0.49.4 | Automated thumbnails and visual history | Associate a preview with the correct successful save. Preserve manual images. Check failed captures, hidden content, ownership changes and fallback behavior. |
| v0.49.5 | Recoverable Project versions and backup management | Inspect an earlier version and recover into a separate Project. Verify round trips, changed dependencies, export, conflict handling, retries and preservation of newer work. |
| v0.49.6 | Collaboration, comments and notifications | Keep editor grants separate from review access. Verify attribution, unread state, revision context, revoked access and privacy. No external sends without authorization. |
| v0.49.7 | Paid Account benefits and entitlements | Explain benefits using approved offer identities. Exercise trial, active, unavailable, legacy, cancellation and downgrade states with mocked Stripe. Preserve Test and Live separation and recovery access. |
| v0.49.8 | Privacy-conscious analytics and conversion | Extend [product metrics](product-metrics.md) with synthetic workflow and conversion checks. Verify deduplication and disabled collection. Obtain consent, retention and access decisions before enabling collection. |
| v0.49.9 | Documentation, Learn Guides and combined manual release | Capture real screens, check accessible instructions and viewer permissions, run desktop and mobile acceptance, then prepare one confirmed version for Marty's manual handoff. |

## Implementation boundaries

Marty approved local SQL for owner-only Project versions with optional generated previews linked to successful saves, plus collaborator comments and per-user read status. Preserve manual images. Recover into a separate Project. Keep comments separate from client reviews. Marty runs live migrations. External notifications remain out of scope.

Use [the established architecture](app-module-architecture.md). Start with owner-scoped Project organization, copies, Design snapshots, estimate revisions and client reviews. A Project copy, an estimate revision and a saved Scene view each preserve different information. Identify the recovery boundary explicitly before promising backup coverage.

Keep explicit Save Project, conflict stamps, pending drafts, existing assets, one persistent Scene and Project authorization intact. Obtain separate approval for schema or persistence expansion. Use isolated fixtures for database, storage, device and payment checks. Pricing and quota enforcement remain deferred. Never infer deployment, Test runtime parity or publication from source parity.
