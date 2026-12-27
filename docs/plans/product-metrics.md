# Product measurement for ThreeD App

The [v0.48.x roadmap](user-experience-paid-accounts.md) uses synthetic accounts to test these proposed definitions. Collection is disabled. The [cohort calculation](../../src/libraries/services/dashboard/product-metrics.ts) has no App callers, transport, database or tracking identifiers.

## Observation rules

Each input timeline represents one newly registered account with no previous subscription. Use elapsed whole minutes from registration. Day 0 begins at registration. Include the start and exclude the end of each window. Compare cohorts of the same age. A missing denominator produces a null fraction. Each account counts once per metric, including across retries and multiple Projects. The calculation sorts by occurrence time, so input order does not represent receipt order.

Unless specified otherwise, use the first 30 days and include only accounts observed for the full 30 days. Exclude guest browsing, staff support sessions and Test billing from any future production cohort. Do not infer account creation from the first visit to a page.

| Metric | Eligible accounts | Qualifying observation |
| --- | --- | --- |
| First Project | All | First successful creation of an owned Project through the creation flow. Exclude Save As, opening shared work and failed requests. |
| First save | Project creators | First explicit, successful Save Project after creation on owned work. Exclude automatic initialization, pending saves, conflicts and component-only changes. |
| First meaningful Design | Project creators | First committed user edit adding or modifying Design geometry after creation. Exclude previews, opening a template, camera motion and cancelled edits. Report the median elapsed minutes from first creation among qualifying designers alongside the completion fraction. |
| First estimate | Project creators | First application of a reviewed selection to a valid estimate draft after creation. Opening Generate Estimate or cancelling review does not qualify. |
| Seven-day return | Accounts observed for eight full days | At least one new authenticated App session starting during hours 168–192. Count a new session after sign-in or 30 minutes of inactivity. Ignore reloads and token refreshes. |
| Checkout started | All | First successful handoff to a new subscription checkout before or in the same minute as the first confirmed subscription. Exclude portal visits and failed session creation. |
| Subscription confirmed | All | First verified active or trialing subscription associated with the account and billing environment. |
| Paid conversion | All | A confirmed subscription with verified payment for that subscription by day 30. Exclude unverified returns, failed payments and trial access alone. |
| Upgrade abandonment | First checkout starts in the first 29 days | No verified subscription in the first 24 hours after that start. A retry does not restart the clock. Later confirmation can still qualify for conversion. This measures a timeout, not customer intent. |
| Cancellation reasons | Accounts with confirmed subscription cancellation during the window | Count the first effective cancellation only. Allow cost, missing feature, no longer needed or other. Count no response as declined. Exclude scheduling, portal exits and free text. |

The producer would need to validate ownership, deduplicate accounts and correlate billing events **before** reducing them to anonymous timelines. For example, the existing [billing service](../../src/libraries/services/billing/checkout.ts) checks receipt and customer scope. A checkout redirect alone cannot supply payment evidence. If evidence arrives late, recompute the affected cohort with the original occurrence times. The synthetic reducer cannot validate identities or match payments itself.

## Professional workflows

The [v0.49.x roadmap](professional-workflows-monetization.md) adds six synthetic outcomes. Count a confirmed private Project created from a saved template, a committed assembly merge, a proposal approval for the owner, a committed Project version, a confirmed recovery into a separate Project or a posted collaborator comment. Exclude previews, cancellations, failed saves, read receipts and pending requests.

For each workflow, adoption uses accounts observed for 30 days. Subsequent checkout uses adopters whose first checkout started strictly after their first qualifying action and no later than their first confirmed subscription. Same-minute ordering is unknown and excluded from subsequent starts. Paid conversion uses these subsequent starts and requires a confirmed subscription followed by verified payment. All events must occur before day 30. Repeated actions and retries count once per account per workflow. One account can appear in multiple workflows. These associations do not establish why someone subscribed.

## Privacy and activation

- Keep collection off pending explicit decisions on consent, withdrawal, deletion, retention, reporting access and minimum cohort sizes. No real account data is needed to run the checks.
- A proposed future boundary would limit access to aggregate reports for designated operators, discard event inputs after the observation and correction period and suppress small cohorts. Agree on the duration and threshold before any persistence work.
- Allow only elapsed minutes, event categories and optional fixed cancellation choices in observations. Exclude identity, Project content, names, supplier data, prices, payment details, device data, URLs and free-form input. Do not log rejected payloads.
- Run `npm run validate -- product-metrics` for the synthetic checks. The default disabled path returns before reading input. Synthetic counts establish calculation behavior only.
