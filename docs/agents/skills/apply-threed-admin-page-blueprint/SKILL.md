---
name: apply-threed-admin-page-blueprint
description: Apply or review the ThreeD Admin Page Blueprint for Admin lists, editors and CRUD workflows across Design, Multimedia, Traffic, Billing and Learn. Use for header and toolbar alignment, sortable tables, row actions, pagination, Bulk Edit and saved Sort Order.
---

# Apply ThreeD Admin Page Blueprint

For a page review, use the [route inventory](../../../plans/admin-page-blueprint-audit.md#threed-route-inventory) to locate the component and its other callers. The [review prompts](../../../plans/admin-page-blueprint-audit.md#what-the-agent-skill-should-ask) cover who may act on each record, how the page behaves in each host, and what the user sees after a partial or failed save. Recheck the cited source when a route changes.

## User Account Card menu

Use Title Case for action labels in the shared User Account Card menu, such as **My Account**, **Sign In**, and **Sign Out**. Apply the same labels wherever the shared header is rendered.

## Standalone list headers

For header work, open the [Harvests list](../../../../src/components/admin/threed/harvests/ThreeDHarvestsCRUD.tsx) in its `scrollRecords` configuration before editing. Use its rendered toolbar and pagination row as the reference, including when aligning two sibling pages. Use the [Terrains list](../../../../src/components/admin/threed/terrains/TerrainsList.tsx) when its workflow is the closer match.

- **Outer spacing.** The [Admin layout](../../../../src/components/admin/layout/AdminLayout.tsx) supplies the page inset. Start the workspace at that inset and use Harvests’ `gap-2` between rows. Reuse [AdminWorkspaceHeader](../../../../src/components/admin/layout/AdminWorkspaceHeader.tsx) for the title icon, typography, wrapping, bottom border and padding.
- **First row.** Follow the reference order: title and numeric count badge, expanding search field with inset magnifier, applicable filters or settings, green Add button, outlined Refresh button. Match the reference control classes, icon sizes and content-based button widths. In Billing, keep Stripe Environment immediately before Add. Preserve the page’s search, validation and refresh behavior.
- **Second row.** Put the result range and supported selection actions on the left. Group Per page, First, Previous, Page N of M, Next and Last on the right. Allow both groups to wrap. For a read-only list or embedded editor, retain the controls and sizing appropriate to that host.
- **Acceptance.** Render the changed page and the named reference with the App stylesheet at the same desktop width and a narrow width. Compare the title inset, header height, gaps, search and button sizes, action order, pagination placement and overflow. Exercise the controls you moved. Use fixture records where needed. If a rendered comparison is unavailable, report which visual checks remain open.

## Implementation and verification

1. Read [AGENTS.md](../../../../AGENTS.md), [CONTEXT.md](../../../../CONTEXT.md), and the [Blueprint and rollout plan](../../../plans/admin-threed-workspace-blueprint.md). Inspect the current diff. Start with the canonical route, then trace the record, schema, authorization, list query, writes, and any embedded or public callers.
2. Map the supported actions for the requested page. Use Tasks for sorting and selection, Assembly Groups and Terrains for saved rank and Active, and Waterings and Harvests for CRUD dialogs and scoped bulk updates. Use the common Admin header, controls, help tooltips, status states, and editor styles. Omit the **Multimedia Albums** button from standalone ThreeD Admin page headers. When using `AdminWorkspaceHeader`, set `showModuleAlbums` to false for the standalone host and verify that any existing record-level Album editor is still reachable. Keep existing navigation, typed drafts, and the behavior of embedded callers.
3. Sort and filter the authorized result set before paging. Use stable tie-breakers and keep totals aligned with results. Clear page selection when its scope changes. For manual ordering, follow the [drag-and-drop Sort Order Blueprint](../../../plans/admin-threed-workspace-blueprint.md#drag-and-drop-sort-order). Identify who owns the rank and which hosts can move records. Compare the grip, record icon, name and rank cells with a working peer table. Use one scoped transaction for pointer and keyboard moves, including when the user moves rows on a later page.
4. Apply the [ThreeD Bulk Edit Blueprint](../../../plans/admin-threed-workspace-blueprint.md#bulk-edit-on-threed-admin-pages) on standalone editable catalogs. Check the page’s field table and both edit and delete eligibility. Freeze page-local IDs, parent scope and conflict stamps when the dialog opens. Validate opted-in fields and domain rules on the server, save the complete authorized batch in one transaction, and refresh on success. Preserve existing parent-scoped editors and read-only reports. Confirm deletions and retain module-specific status, visibility, provenance, units, revisions, and history. Get explicit approval before expanding schema or persistence.
5. Test search and sorting across page boundaries, selection reset, drag and keyboard reorder where supported, save/reopen, mixed access, and failed mutations. Use the [validation ladder](../../VALIDATION.md) and mocked persistence. Record Developer acceptance, local verification, database migration status, and production status separately. Update the [Admin Guide](../../../users/ADMIN_GUIDE.md), rollout plan, and matching release record when the user-visible workflow changes.
