# v0.48.0 workspace audit

Source review against v0.47.5 at 66813994. These are reproducible tasks and design risks. No first-time user timings have been collected.

| User and route | Observation and priority | Before and after check |
| --- | --- | --- |
| Guest, / then /dashboard | Medium. Explore a Demo opens a Project, while creation requires sign-in. Public access can be mistaken for editing permission. | Open the demo, check the read-only explanation and verify guest actions cannot save or expose quotes. |
| New owner, /auth/sign-in then /dashboard | High. DashboardWelcome recommends ThreeD Starter before learning the user's purpose. | Start from Create Project, choose a home or garden task, make the first edit, save and reopen it. Time the journey through the first successful save. |
| Owner, /dashboard/scene | High. ProjectSceneToolbar shows Save and Save As as adjacent icons. The save explanation depends on hover or focus. | Change a wall. In Simple, find Save by visible text. Save once, reopen and verify geometry. Switch back to Advanced and check Save As and Undo remain available. |
| Returning contractor, /dashboard/scene | High. ProjectAssetsPanel exposes Materials & Estimates only in categories that show Architecture. | Choose a different category. In Professional, open the same estimate directly. Close and switch modes without changing the category, selection, quote or history. |
| Invited collaborator, /dashboard/scene | High. Users with Project access may lack owner actions. | Repeat the contractor task under a grant. Check the estimate shortcut requires the same owner access as Project Assets. Verify shared specifications exclude private prices. |
| Contractor, estimate dialog | Medium. Revision comparison requires captured revisions. Report branding and budget inputs are temporary. | Capture two revisions, compare, export, close and verify the saved revision reopens. Record whether the user understood temporary fields. |
| Owner, /dashboard/account, /plans and /dashboard/pricing | High. My Account leads to Stripe offers while the pricing guide proposes separate names and quotas. | Compare the three pages for one account. Require one consistent set of applicable offers, terms and current subscription status before enabling upgrades. |

## First change and acceptance

Keep Advanced as the current arrangement. Let Simple reduce secondary actions and label Save. Let Professional expose a direct estimate action. The selector must remain reachable at narrow widths, independent of subscription. Reuse the existing Scene, history, save callback and estimate dialog. Keep active overlays dismissible. Switching is local to the open workspace and must not write to Project data or alter authorization.

Use the [full roadmap](user-experience-paid-accounts.md) for subsequent work. Verify browser layout and keyboard input independently of the source review. Signed-in task timing and full Project round trips require separate observation.
