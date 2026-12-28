# v0.50.x — ThreeD App visual refinements

The v0.50.x visual review is complete. Milestones track individual reviews. See [v0.50.9](../releases/v0.50.9.md) for verification and acceptance.

## What to improve

Make it easier to see where a page starts, which actions belong to it and where the workspace ends. Check alignment, spacing, contrast and legibility on real screens before deciding what needs to change. Preserve usable workspace area, especially on small screens.

One review covers one visible detail in one component. Compare the same screen before and after. Marty can accept it, request a revision or keep the original. Wait for that decision before extending the treatment to another component. Record accepted examples and exceptions alongside the relevant styling guidance.

## Review sequence

| Milestone | Surface | Review |
| --- | --- | --- |
| v0.50.0 | Baseline | Capture the existing Headers, Sub-Headers, Footers and Side Panels. Mark the alignment edges, heights and spacing. Identify one demonstrated problem or leave the surface alone. |
| v0.50.1 | App Header | Review the compact 40px sticky Header alongside the 48px baseline. Check the shared Scene height and configurable Header name. |
| v0.50.2 | Header actions | Keep the active Surface Mode green without an underline. Use muted dividers between modes, Plans + Pricing and Account. Keep the hamburger menu hidden. Check theme switching inside the Account menu. Check the icon-only layout below 420px, focus and long display names. |
| v0.50.3 | Dashboard Sub-Headers | Choose one page title and its adjacent actions. Compare their left edge with the content below and inspect wrapping at narrow widths. |
| v0.50.4 | Admin Sub-Headers | Use /admin/threed/harvests as the standalone reference. Review one agreed list against its title, count, toolbar and pagination. Check embedded callers separately. |
| v0.50.5 | Public Footer | Review copyright and link alignment on / and /plans. Preserve link order, wrapping and touch targets. Check every other PublicFooter caller. |
| v0.50.6 | Workspace Footers | Review Dashboard, Scene and Admin individually. Check short pages, long pages and fixed workspaces. Place the shared menu below the Scene canvas. |
| v0.50.7 | Admin Side Panel | Inspect selected, focused, hover and collapsed states. Preserve labels, order, permissions and saved sidebar preferences. |
| v0.50.8 | Design Side Panels | Review one docked panel on /dashboard/scene. Retain docking, resize behavior, overlay positions, viewport space and Scene input. |
| v0.50.9 | Review and documentation | Compare accepted screens with the baseline, revisit exceptions and update the applicable guides with actual App captures. List outstanding issues separately. |

## Source and styling references

- [AppHeader](../../src/components/layout/AppHeader.tsx) is shared by /, /plans and the [Dashboard layout](../../src/app/dashboard/layout.tsx). [AdminHeader](../../src/components/admin/layout/AdminHeader.tsx) uses the same component. Check all four hosts for any shared change.
- Follow [ThreeD Styles](../../.agents/skills/threed-styles/SKILL.md) and [existing App CSS](../../src/app/globals.css). Preserve My Account, Sign In and Sign Out, saved user text and sentence case for explanatory copy. Use existing theme tokens and React components.
- For Admin, identify the route, reference and checks before editing. Follow the [Admin Page Blueprint](../agents/skills/apply-threed-admin-page-blueprint/SKILL.md), [route inventory](admin-page-blueprint-audit.md) and [AdminWorkspaceHeader](../../src/components/admin/layout/AdminWorkspaceHeader.tsx). Keep the page inset owned by [AdminLayout](../../src/components/admin/layout/AdminLayout.tsx).
- Inspect [PublicFooter](../../src/components/layout/PublicFooter.tsx), the Dashboard layout and [AdminFooter](../../src/components/admin/layout/AdminFooter.tsx) independently. Trace each Side Panel to its owner before editing, starting with [AdminSidebar](../../src/components/admin/layout/AdminSidebar.tsx) and [SceneWorkspace](../../src/app/dashboard/scene/SceneWorkspace.tsx).

## Review each change

1. Name the route, component, callers, observed problem and visible acceptance criterion. Establish which Blueprint applies. Use the same browser, zoom, content, scroll position and menu state for comparison.
2. Capture a full page and a detail before editing. Start at 1440px desktop and 375px mobile in light and dark themes. Check 320px, 200% zoom and widths immediately around any affected breakpoint. Use authorized sessions for private screens and protect personal data.
3. Make the smallest HTML, JSX or CSS adjustment that addresses the observation. Preserve semantic landmarks, heading order, accessible names, keyboard order and behavior. Keep navigation, state, persistence, billing and renderer logic outside this work.
4. Check keyboard focus, touch targets, contrast, clipping, unintended scrolling, sticky elements and open menus. Check related hosts and run the [applicable validation](../agents/VALIDATION.md). Compare with the baseline and state what remains unverified.
5. Present matched captures and the measured change for review. Record the decision before moving on. Use the [Learn Art requirement](../developers/LEARN_ART_IMAGE_REQUIREMENT.md) for documentation images.

## v0.50.6 — Workspace Footer review

Use one shared Footer across the App. Removing "Built by" must preserve the full navigation menu. Check the configured brand, copyright, Plans + Pricing, ThreeD, Multimedia, Traffic and Learn in the same order everywhere. Keep GitHub in ThreeD resources on Learn.

- Check 44px link targets and wrapping in both themes.
- Keep the menu below the full-height Scene and outside printed proposals.
- Check the final row in fixed and scrolling Admin workspaces with the sidebar open and collapsed.

## Accepted visual choices

- **Header** stays 40px high. Preserve the configurable brand, green active icon and label, keyboard focus and Account menu theme switch. Sign In and Sign Up highlight Admin without changing access. See [Super Admin controls](../users/ADMIN_GUIDE.md#customize-the-header-and-page-titles).
- **Footer** uses the same five destinations across the App. The active Footer link keeps its underline. GitHub belongs in ThreeD resources on Learn.
- **Home** pairs the labeled concept with a real Project 20 screenshot. Keep the draggable comparison, user-initiated video and separate First Project walkthrough.
- **Sub-Headers** align the Traffic title with the first filter and group the Projects count, search, filters and actions in one wrapping toolbar. See [Traffic](../users/DASHBOARD_GUIDE.md#filter-the-traffic-map) and [Admin Projects](../users/ADMIN_GUIDE.md#find-your-workspace).
- **Side Panels** use a green marker for the current Admin destination and a quiet divider below the expanded [Project Assets heading](../users/THREED_CONTROLS.md#find-project-assets-in-design). Preserve the existing panel size, keyboard focus and dock behavior.

See the [final comparisons and verification limits](../releases/v0.50.9.md#v050x-visual-review) for the baseline, accepted changes and outstanding independent checks.
