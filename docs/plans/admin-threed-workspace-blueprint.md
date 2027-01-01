# Admin ThreeD workspace blueprint

On Building Standards Setup, pair each link with its dated automated result. Keep browser confirmations scoped to the reviewed authority or reference. Filter restrictions across both links independently of saved directory status.

Keep the GovInfo dialog focused on the citation and import. Group issuer and identifiers in a compact card and explain the next step before the primary action.

For step-by-step guidance and Learn Guides, put the next action first in reading and keyboard order among competing actions. Use the solid green success style for that step. Label optional research separately and give it less visual weight. In GovInfo Explorer, the import path is Preview → Review Import → confirm → Import Draft. Find Related Documents is optional.

GovInfo preview supports explicit RIN discovery, publication comparisons and a return to the original cursor page. Discovery is read-only.

Building Standards uses the Harvests fixed workspace pattern under its own Super Admin section at `/admin/building-standards`. Setup is the read-only landing page with guide previews, a directory comparison and source review steps. Show directory readiness, conflicts or completion above the guides based on the saved comparison. Separate database comparison controls from the dated website access filter. Preserve visible focus, announced result counts, destination hosts and text labels in both themes. The seven catalog pages share a Setup link, catalog guidance, search, sorting, page selection, opt-in bulk edits and record dialogs. Keep the primary field and ID visible together before actions. Display review status beside the primary field for Editions, Provisions, Adoptions and Regulatory History. Show the source, verb and affected Edition together for each relationship. Contain horizontal scrolling inside the table. The catalog has no manual ranking column.

GovInfo Explorer is a search and draft import workspace with the shared header and Setup link. Use explicit phrase submission and cursor-based Previous and Next controls. The remote result set has no editable rows, bulk actions, manual ranking or arbitrary page numbers.

**Admin presentation layout.** Use Projects as the visual reference for the shared Admin shell. Place the desktop brand and breadcrumb trail together in the 40 px Header. Use right chevrons between the App name, Admin and each destination, with no sidebar divider in the Header. Use the App Settings icon and name, 14 px semibold branding and 12 px navigation. Use sidebar hierarchy for breadcrumb parents, including Projects > Walkthroughs. Keep the current destination visible as space contracts. Retain Surface Modes, Plans + Pricing and account actions. On phones provide a sidebar trigger and collapse surface labels before they crowd the current page.

**Project editor.** Use [ProjectEditor](../../src/components/admin/projects/ProjectEditor.tsx) for Add and Edit. Keep the compact Projects header and four tabs. Show the saved number and status on Edit. Setup presents identity, units, access, Module switches and a 16:9 Featured Image preview. Keep image prompts in Admin. Modules and Assets manages assignments and links to dedicated catalogs. Management groups collaboration, history, copies and private organization. Separate Delete Project from routine actions. Advanced groups workspace, Weather, calibration, appearance and metadata under disclosures.

Keep a single Project draft and action bar across the four tabs. Mark tabs with pending edits. Create Project or Save Changes applies all edited Project fields together, including calibration, Weather, Module assignments and private organization. Reveal the affected tab, disclosure and field for validation. A failed or conflicting save retains the draft. Reset Changes restores the baseline. Reload Project confirms before replacing pending changes.

Keep independent actions explicit. Asset edits and global Module status changes affect their own records. Invitations, comments, reviews, recovery, duplication and confirmed deletion act on saved Projects. These actions must never silently save or reset the Project draft.

In Assigned Assets, explain beside the controls that adding or removing an asset updates the Module immediately and Reset Changes cannot reverse it.

Link directly to Overview at `/admin` in both sidebar states. Reserve Dashboard for the front-end. Use the Projects toolbar scale, compact totals, Recent Projects with Updated sorting, named Module counts and setup review links.

Use a 208 px desktop sidebar and a 40 px collapsed rail. Keep the phone drawer at 256 px. Keep the desktop brand and breadcrumb positions fixed when collapsing the sidebar. Pin the navigation toggle below the scrollable menu so it stays reachable after App Settings. Align top-level sidebar icons with the Header icon. Use compact rows with a consistent indent for each level and retain larger touch targets on phones.

Keep the Admin Footer to one 32 px row with configured branding, copyright when space permits, Documentation linking to Learn and the package version. Leave public and Dashboard footer navigation independent.

When sections save independently, show the scope of each pending edit and identify confirmed sections if a later save fails. Preserve unconfirmed drafts and never automatically repeat a write after a lost response.

App Settings uses the shared green success variant for Save Changes and Save Meta Tags. The shared action lists pending sections so a successful icon save remains distinguishable from unrelated drafts.

In Models, Characters and Terrains, the list row offers a Duplicate icon beside Edit. The saved record’s editor also offers a labeled Duplicate action in the workspace header.

The standalone Model, Character and Terrain edit routes share the [saved-record duplication action](../releases/v0.38.1.md). It operates on one owner-scoped record and leaves the current editor open.

Terrain generation warns before replacing the base with a preview-only grid. Add, Edit and Save Current Terrain As share the revision limit of 129 samples per axis. The editor retains the draft and the API rejects oversized revisions before opening a transaction.

On Edit Terrain, the compact **New Terrain** header action opens a dialog with separate **Save Existing Terrain** and **Open in a New Tab** actions. The former uses the current revision and the editor’s Save guards. The latter opens the Add Terrain route and preserves the original tab.

In the Terrain editor, **Straight** groups end shape, overall width, inward edge blend, perimeter behavior and endpoint elevations below the height map. The width slider has a local range selector up to 2,000 m. **Fit width** and **Cover width** use the nearer edge and both sides respectively. Both keep the rectangle’s end bars fixed. Drag the gold handles to extend the run beyond the perimeter. **Shape** edits 3–16 corners across and beyond the height map. The width control scales their offsets across the run. The dialog frames the complete drawing and marks overhangs in amber. **Use shape** returns to the preview. **Follow grade** carries the slope to the boundary and **Pin to 0 m** fixes the affected rim at zero. **Apply elevation** updates one editable path. **Save Changes** stores the end shape, complete outline and perimeter choice with the drawing in the Terrain revision. Older drawings keep their previous behavior until edited.

The Terrain editor keeps the last valid elevation palette with each Undo and Redo entry. Switching **Elevation colors** off renders the Surface color. Switching it on restores the retained palette. Loading another Terrain resets this local history. Only the active definition goes into a saved revision.

The Admin Blueprint started with the Models workspace in v0.19.12. The [original ThreeD rollout](v0.19.13.md) established the shared presentation. The current plan extends those conventions across the four Top Modules page by page.

The Scenarios list and Edit Scenario workspace use the same named copy dialog. A Scenario copy keeps the saved Project, ThreeD module, Simulation order and groups, guide settings, and Album associations. Project owners can also duplicate the selected saved Scenario from the Scene overlay. The Simulation editor and Scenario sequence editor expose Target Handoff for shared-ball runs. The Scenario setting follows the saved setup when copied.

## Character animation mappings

The Models catalog opens the Animations tab of the Edit Model workspace at `/admin/threed/models/[id]?tab=animations`. Details, Files and Animations share the owner-checked parent and guarded tab navigation. The mapping list scrolls beside the rig preview on wide screens. **Save to Model** writes a shared default for one action. **Characters → Animations & Preview** links to that Model and uses **Save to Character** for individual overrides. Both show mapping priority, loaded clip results and preset inclusion per action. The controlled and autonomous checks share Scene clip preparation. Draft and resolved previews use the existing isolated rig and per-action Save. See [Inspect and copy Character animation mappings](../users/ADMIN_GUIDE.md#inspect-and-copy-character-animation-mappings).

## Current page audit

[Advanced → Scene Appearance](project-configuration-authority.md#scene-setup-and-admin-synchronization) shares the Canvas, Lighting and Camera grouping with Scene Setup on both Add Project and Edit Project. Link to the Scene for controls that require it. Exclude Scene-only values from the Admin draft and Save payload.

Admin Scene Appearance and Dashboard Scene Setup render the same [SceneAppearanceFields](../../src/components/project/SceneAppearanceFields.tsx). Change shared labels, controls, order and responsive layout there. The Admin form supplies draft values and saved sources. The Dashboard supplies live controls and resets through [SceneAppearanceControls](../../src/components/map/panels/SceneAppearanceControls.tsx). Keep permission checks, unit conversions and Save behavior with their existing owners. Other Project overlays use the same opt-in `project-setup-*` styles in [globals.css](../../src/app/globals.css).

The **Architectural lighting** controls in Lighting follow this same boundary. Dashboard previews and saves the four values in the existing Project view snapshot. Admin leaves them out of its form and Project patch. Selecting an image preset keeps these values inactive.

| Shared UI | Host responsibilities |
| --- | --- |
| [Project Details and Access](../../src/components/project/ProjectIdentityFields.tsx) | Admin passes units and Active. Setup also shows Module switches and a separate image preview. Dashboard passes the template picker and its input limits. Save As uses only the name field. |
| [Terrain Level Colors](../../src/components/threed/terrains/TerrainLevelColors.tsx) | Admin supplies editable colors, thresholds and retained drafts. Scene supplies the selected revision for a read-only palette. |
| [Terrain Summary](../../src/components/threed/terrains/TerrainSummary.tsx) | Admin Terrains supplies its draft and grade overlay. Admin Scene Appearance reads the saved assignment on demand. Scene Setup and the Terrain DetailsCard distinguish the Project draft from the saved revision. Project Terrain compares revisions before explicit use. |
| [Asset Library](../../src/components/threed/shared/AssetLibrary.tsx) | Supply only authorized entries. The Project Module owns assignments. Scene owns inspection, copying and placement. |
| [Plant summary](../../src/components/threed/plants/PlantSummary.tsx) | Share botanical details, linked previews, Bed options and timing. Admin quantity belongs to one record. Placement creates separate Plantings. |
| [Simulation Results](../../src/components/threed/simulations/SimulationResults.tsx) | Dashboard reports the current run. Admin presents captured Actions, outcomes and Sensor observations from the saved definition. |
| [Architectural appearance](../../src/components/threed/design/DesignAppearanceFields.tsx) | Admin inspects the saved Project. Dashboard supplies the editing callback and owns Undo and Save. |
| [List controls](../../src/components/threed/shared/ListToolbar.tsx) and [form controls](../../src/components/threed/shared/FormControls.tsx) | Callers own query state, permission checks, validation, confirmed mutations and draft recovery. |
| [Current Weather Location](../../src/components/project/ProjectWeatherLocationPanel.tsx) | Both surfaces display the resolved location. Admin owns coordinate drafts. Dashboard owns observation requests and limits actions to authorized users. |

The November 20 [Admin page audit and Blueprint recommendations](admin-page-blueprint-audit.md) maps all 48 ThreeD routes and the 40 peer-Module and shared Admin routes. Use the [ThreeD route inventory](admin-page-blueprint-audit.md#threed-route-inventory) to find examples of ranked lists, parent-scoped editors, relationship pickers, specialized authoring tools and read-only reports. The [follow-up table](admin-page-blueprint-audit.md#first-follow-ups-to-verify) pairs each observed gap with a concrete verification case.

Plant detail and the catalog now share the Edit Plant dialog. Use this example when an editor should preserve the detail URL, discard a canceled field draft and display the confirmed saved record. [Plant workflow](../users/ADMIN_GUIDE.md#edit-a-plant-from-its-detail-page)

## Rollout across Top Modules

The v0.35.5 checkpoint adds saved ordering, accessible reordering, and scoped Bulk Edit to the reference set. Use the [agent skill](../agents/skills/apply-threed-admin-page-blueprint/SKILL.md) for each authorized adoption. Track version-specific validation in the [release record](../releases/v0.35.5.md), and use the [Admin Guide](../users/ADMIN_GUIDE.md#sort-and-edit-threed-records) for the current User workflow.

| Top Module | Current reference and adoption guidance |
| --- | --- |
| ThreeD | Tasks, Assembly Groups, Terrains, Watering Schedules, Watering History, and Harvests are the v0.35.5 list references. The current audit also covers Models, Characters, Scenarios, Simulations, captured Results, Project-scoped and device-facing workflows. |
| Multimedia | Album and Track lists and editors provide parent-scoped ordering references. Preserve the established rank fields, in-place dialogs, players and test controls. |
| Traffic | CHP, Caltrans, CalFire and Bay Area 511 pages combine feed-specific filters with editable records. Verify source ownership, editability and whether filters apply before or after paging. |
| Learn | Guides and Categories provide publishing and hierarchy references. Preserve ownership, visibility, revisions and multi-category assignments. |

For each route, record its canonical entity, owner and visibility rules, supported list actions, mutable fields, and embedded callers. Review differences against the shared UI before adding missing controls. Reuse `RankedRecordsList` and `RecordMutationDialog` when their contracts match. Preserve module-specific CRUD and history, and seek approval for any new saved field. Verify read-only routes for list and navigation parity where applicable. Record each completed route and its evidence in the relevant release.

The sections below preserve the original ThreeD rollout and its references. Their exclusions and prior read-only descriptions reflect those checkpoints.

## Reference implementation

Billing and Plans follow the standalone Harvests header. The Admin layout supplies the outer inset. The numeric count, expanding search, filters, green Add button and outlined Refresh button share the header. Page size sits beside First, Previous, Next and Last on the range row.

[AdminListControls](../../src/components/admin/shared/AdminListControls.tsx) supplies compact action styling for Designs, Plans, Simulation Results and Scenarios. Use it with the small Button size for 28 px desktop controls and 12 px labels. Scenarios and Simulation Results share the page controls for 25, 50 or 100 records. Each list owns its query state, reset rules and navigation guards. The Designs filter row uses the workspace gap without a second frame.

Billing uses the shared workspace header and compact row actions at `/admin/billing` and `/admin/billing/plans`. Paid Accounts support page selection. Plans use a sticky sortable table with one Stripe Product per row. Search and sorting apply to the full catalog for the selected environment and status before pagination. Expand a Plan to manage its recurring Prices. Both levels provide labeled icon buttons for eligible actions.

The Super Admin Users list keeps **Add User** at the far right of the toolbar when available and omits **Refresh**. It shows read-only **Signup Authentication** and **Email Verification** badges with help at each column heading. See [Manage Users as a Super Admin](../users/ADMIN_GUIDE.md#manage-users-as-a-super-admin) for how the list interprets the saved evidence.

Session roles and server-side Super Admin checks use the current account's active status, deletion status and saved email verification. Users mutations protect the last eligible Super Admin when changing a role or email or deleting an account.

**Projects → Project Invitations** uses the shared workspace header, with recipient-scoped Received Invitations and owner-scoped Sent Invitations. **Manage Invitations** opens the selected Project’s **Share Project** editor in Admin. Recipients can reopen accepted Contributor and Editor invitations while their grant is active. Owners can review requests after acceptance, cancellation or expiry. Actions open the canonical Project Scene or Support View. [Project invitation workflow](../users/ADMIN_GUIDE.md#accept-project-invitations)

### Accepted Simulation reference — October 15, 2026

The Developer accepted the v0.26.4 Simulation list, editor and Results workflow as a reference for Admin pages, API routes, CRUD forms and front-end UX, and authorized applying its conventions where they fit. This extends the existing Models/Characters blueprint; it does not replace module-specific contracts or introduce a generic CRUD framework.

- `src/components/admin/threed/simulations/SimulationsList.tsx`: searchable server-paged inventory, Project/availability filters, Refresh/Reset, readable status, scoped navigation and page-local bulk selection.
- `src/components/admin/threed/simulations/SimulationEditor.tsx` and `SimulationDefinitionEditor.tsx`: typed draft validation, contextual disabled-Save explanation, guarded navigation and reference refresh that preserves the draft.
- The Kick ball Action has a Project-scoped Goal Sensor and an optional Towards or Away From direction. The same saved Action runs from the Scene and from a Scenario.
- The Soccer Scenario editor’s Goal Tracking card binds an existing Project Sensor Group, can create or rename groups through the Project’s existing controls, and checks the two explicit Goal Sensor observations saved on each kicking Simulation. Geometry is edited in the Project Scene. Both Scene and Admin link incomplete assignments to Edit Simulation.
- `src/components/admin/threed/simulations/SimulationResultsList.tsx` and `SimulationResultDetail.tsx`: read-only history with filters, retained snapshots, explicit unfinished states and bounded report export.
- `src/app/api/threed/simulations/route.ts` and `simulation-results/route.ts`: existing authenticated owner scope, bounded query parsing, reference checks and Simulation-specific revision/idempotency rules. Keep authorization on the server; route/filter IDs are navigation context, never access authority.

Use `AdminWorkspaceHeader`/`AdminWorkspaceLink`, shared `Button`, `Input`, `Table`, `Badge`, accessible help and the existing `admin-editor-panel`/`admin-editor-actions` classes. Keep labels beside navigation icons, text alongside status colors, green enabled Save actions, honest loading/error/empty states and retry controls. Validate route query values before initializing filters; retain unavailable choices visibly instead of silently changing a saved binding. Apply filters to the whole supported result set before pagination, cancel/ignore stale responses, and clear page selection when its scope changes.

Respect the resource's meaning. A Scenario is a plan, a Simulation defines Actions, and Results are captured history. Do not add generic edit/delete actions to read-only history, reuse a Simulation revision field on unrelated tables, make Scenarios a Simulation prerequisite, or change runtime/preview ownership as a styling task. Embedded editors retain their host's sizing and navigation guards. Roll out to reviewed pages incrementally and document the pages actually changed; this reference is not a claim that every Admin page has the same implementation.

See [v0.26.4 scope and checks](v0.26.4.md). Developer acceptance is separate from agent offline checks and authenticated CRUD/browser verification.

### Original Model reference

- `src/components/admin/threed/models/ThreeDModelsCRUD.tsx`: compact workspace controls, pagination, selection, records panel and sticky table headings.
- `src/components/admin/layout/AdminWorkspaceHeader.tsx`: common title/action layout.
- `src/components/admin/layout/AdminLayout.tsx`: viewport-constrained workspace enabled for individually reviewed standalone routes. Embedded Project components retain natural sizing.
- `src/app/api/threed/models/route.ts`: owner-scoped pagination, shared count filters and server sorting.
- `src/libraries/services/threed/models/model-list-query.ts`: bounded query parsing.

## Required presentation and behavior

Before changing table order or styling, compare the headers and corresponding row cells on Admin pages that display similar records. Plants and Beds put the configured record icon directly to the left of the name and the Inactive badge after it when applicable. Harvests keeps its linked Plant in a separate column. Plantings follows both patterns. [Plants table](../../src/components/admin/threed/plants/ThreeDPlantsCRUD.tsx) · [Beds table](../../src/components/admin/threed/beds/ThreeDBedsCRUD.tsx) · [Harvests table](../../src/components/admin/threed/harvests/ThreeDHarvestsCRUD.tsx)

For the specialized parent Model Details/File editor hosts, the [October 4 workspace continuation](model-file-editor-workspace.md) uses compact stationary navigation/footer, responsive owned scroll regions and an opt-in origin-centered three-quarter preview. Keep the parent's draft/save and editable appearance workflows separate from individual File settings; camera Reset retains loaded geometry. Do not apply preview-only centering to Project runtimes or reviewed capture/export coordinates.

1. Keep App navigation, workspace controls and pagination stationary. Let records scroll independently, with visible column headings and horizontal scrolling when necessary. Keep the sidebar's own navigation scroll area usable.
2. Place the compact title, total badge, search, create/import actions and related-module links at the top. Keep reusable controls consistent without forcing Model-specific actions onto unrelated modules. Omit the **Multimedia Albums** button from standalone ThreeD Admin page headers. Keep existing Album assignments accessible from the record editor, as in **Edit Planting**. [Plantings workspace](../../src/components/admin/threed/plantings/ThreeDPlantingsCRUD.tsx)
3. Put result range, `|`, selected count, Delete selected and Clear selection on the pagination row. Use compact button text, page-size selection and First/Previous/Page N of M/Next/Last controls. Permit wrapping on narrow screens.
4. Search and sort the complete authorized result set on the server before pagination. Use the same filters for rows and total count, stable ID tie-breakers, bounded inputs, and module-appropriate columns. Show pending/error/empty states honestly; cancel or ignore stale requests.
5. Scope bulk selection to the current page and clear it when paging/filtering/sorting changes. Preserve confirmation and module-specific deletion restrictions. Refresh totals after mutation and recover from an emptied final page.
6. Use text status colors consistently: green Active/success, yellow Pending/uncertain result, orange Needs Attention, red Maintenance/failure and gray Dormant/Retired. Use a green check or gray X for boolean Active when that field exists.
7. Preserve accessible labels for icon actions, keyboard-operable sorting and scroll panels, focus handling, and readable dark/light states. Do not use color as the only status signal.
8. Keep module-specific fields, relationships, permissions and validation. Models' primary-file links, Texture substitution and importer geometry checks are not generic requirements for all pages.

### Bulk Edit on ThreeD Admin pages

Provide **Bulk Edit** next to the selection count on each standalone catalog of editable records. The [Admin Guide field table](../users/ADMIN_GUIDE.md#sort-and-edit-threed-records) covers the 20 catalog routes and both Waterings views. Use the shared [catalog control](../../src/components/admin/threed/CatalogBulkEditButton.tsx) and [field definitions](../../src/libraries/services/threed/bulk-edit/fields.ts) for common metadata. The rules below describe that shared workflow. Waterings and Harvests have specialized editors with timestamp checks. Tasks, Assembly Groups and Terrains use their existing ID-based bulk selection and transaction rules.

- Freeze the selected IDs, parent scope and conflict stamps when the dialog opens. Offer editable records independently of delete eligibility. A referenced Texture can change its Active flag while keeping its deletion protection.
- Let the user opt into each field. Show the selection count and allow Cancel. Preserve distinct Category names with per-record inputs. Keep record identity, publication permissions, device credentials and physical commands in their existing workflows.
- Authenticate the request, validate its field allowlist, then lock the complete authorized selection in a deterministic order. Recheck timestamps, parent ownership and any domain revisions in the transaction. A missing, foreign, stale or invalid member aborts the whole save. Preserve unselected columns, report failure in the dialog and refresh the list after a confirmed success. [Shared endpoint](../../src/app/api/threed/bulk-edit/%5Bresource%5D/route.ts)
- Match controls to the route's purpose. Overview provides navigation, Designs lists Project summaries, and Simulation Results presents immutable runs. Detail and creation routes edit one record. Album assignments, Character animation mappings and composition editors keep their parent-scoped Save workflows. The [route inventory](admin-page-blueprint-audit.md#threed-route-inventory) identifies aliases and host relationships.

Verify multiple selected rows, a selection change across pages, explicit false and zero, an omitted field, a stale or foreign member, rollback, and save/reopen with a refreshed list. For Model Files include a mismatched parent. For Simulations include a stale definition revision and invalid activation. For Plantings include a drag reorder between opening Bulk Edit and saving a new rank.

### Drag-and-drop Sort Order

First identify what owns the order. Harvests saves an order for one owner's catalog. Model Categories moves siblings under one parent. The Project editor links to the catalog and manages assignments separately. Use the scope of the saved rank for both reads and writes. [Harvests](../../src/components/admin/threed/harvests/ThreeDHarvestsCRUD.tsx) · [Model Categories](../../src/components/admin/threed/models/category-tree-core.ts)

- On a standalone ranked table, place the grip inside the first data cell, before the icon and name. Put **Sort Order** immediately after that cell. Keep the selection checkbox first, the record icon beside its name, and related records in their own columns.
- Enable moves in the unfiltered **Sort Order** ascending view. **Reorder** clears the search and applicable filters, selects that sort and returns to the first page. Drag the grip onto the upper or lower half of a visible row to place the record before or after it. A focused grip supports **Arrow Up** and **Arrow Down** within the current page.
- Send the source ID, target ID and placement to the server. Use the same rank and tie-breakers as the list query. Resolve both rows in the authorized scope and save the move atomically across that scope, including records outside the visible page. Preserve the relative order of all other rows. [Harvests write](../../src/app/api/threed/harvests/manage/route.ts) · [Shared move helper](../../src/libraries/services/threed/list-sort-order.ts)
- Show where the drop will land and prevent a second move while saving. Announce the result and return keyboard focus to the moved record after refresh. Verify both input methods, canceled drags, page edges, missing or inaccessible records, and a failed save. Check each embedded host separately.

Use Plantings as the reference for adding manual ordering to a catalog linked from Manage Assets. Standalone Admin has a grip and rank column. Assigned Assets retains its own table and initial sort. [Plantings table](../../src/components/admin/threed/plantings/ThreeDPlantingsCRUD.tsx) · [Plantings reorder checks](../../src/libraries/scripts/validate-plantings-reorder-ui.cjs)

## Admin editor styling reference — October 4, 2026

Character Details is the form styling reference, alongside the existing Models table/workspace Blueprint. Use transparent rounded bordered form sections (`admin-editor-panel`), title-adjacent accessible help, and a stationary wrapping bottom-left Save then Cancel/Discard row (`admin-editor-actions`). Enabled Save controls use the shared shadcn Button `success` variant; disabled controls remain muted and retain their existing guards. Keep field/control surfaces, status colors and Canvas rendering separate from panel backgrounds.

These conventions are applied to Character Details, Model Details and standalone Model File settings, including Library image and resource panels. Other editors adopt them incrementally after reviewing their host; this does not impose viewport constraints globally. See the [scoped styling record](admin-editor-blueprint-polish.md). Preserve page-specific save, cancel/discard, history and busy behavior.

## Proposed incremental rollout

| Stage | Candidate pages | Acceptance focus |
|---|---|---|
| 1 | Model Categories, Model Textures, Model Files | Retain hierarchy, shared-file protections and Model-relative file workflows; adapt only relevant table controls |
| 2 | Plants, Beds, Plantings | Preserve reusable source versus Project-instance distinctions, relationships and existing deletion rules |
| 3 | Characters, Layers, FarmBots | Preserve separate Character runtimes, persistent Scene ownership, Layer safety and physical-operation gates |
| 4 | Waterings and Harvests | Preserve authenticated Project scope, units and module-specific history semantics |

Each stage starts with an implementation audit, a concrete field/action map and separate scoped development. First extract a shared component only when a second implementation proves that the contracts actually match. Do not combine repository restructuring with behavior changes. Embedded Project-admin components must retain their host's sizing and lifecycle unless explicitly adapted.

Tasks/Analytics are excluded from this rollout. Their App removal scope is still unresolved; nothing in this blueprint removes their routes or data. Registration and Settings remain deferred.

## Per-page verification

Use enough records to span several pages, including more than 200. Check older-record search, every sortable field in both directions, null values and ties, empty results, page-size changes, rapid search/navigation, mutation refresh, partial bulk-deletion failures, and selection reset. Verify long-table scrolling, sticky headings, sidebar behavior, horizontal overflow, narrow/short windows and dialogs. Inspect owner/private/public access as applicable. Record automated checks separately from live browser/database evidence; a successful Models-page test does not certify another module.

## Rollout checkpoint

The planned page sequence is implemented through Harvests in the [v0.19.15 release](v0.19.15-release.md). Models/Categories/Textures/Animations were addressed in earlier releases. Model Files remains a specialized editor. Waterings provides separate read-only Schedules and History views; unsupported mutation controls are intentionally absent. This closes the planned workspace UI implementation sequence, not every future Admin feature or specialized Overview/Marker-management page. Manual build and production deployment are User-confirmed; individual live regression cases are not separately certified.

## Main Model Files follow-up — October 2, 2026

The later [v0.22.13 main Model Files continuation](v0.22.13-model-files-admin-table.md) supersedes the historical specialized-only exception for `/admin/threed/model-files`: that main route is now a saved-File table, implemented and awaiting User browser verification. The subsequent [Details/Files continuation](v0.22.13-model-editor-pages.md#embedded-detailsfiles-continuation--october-2-2026) embeds the specialized resource workspace in Edit Model's shadcn/ui **Files** tab at `/admin/threed/models/[id]?tab=files`; only the old scoped Files index redirects. Keep its parent identity shared with **Details**, one active preview Canvas, guarded tab transitions, independent Files saves and a fresh owner record before enabling Details editing. Add/Edit File forms stay standalone. Add requires an explicit parent Model; main-table deletion, bulk selection and restoration are outside its scope. Apply the standard paging/search/layout pattern without importing generic mutation controls.

## Tasks follow-up (User-requested)

The User explicitly requested Tasks header and bulk functionality, superseding its earlier rollout exclusion for this work. Tasks retains its standalone scroll panel and embedded natural sizing. Added the compact range/selection/delete/clear row and First/Previous/Page/Next/Last controls, with server paging and search across the authorized result set. Removed the separate filter toolbar. Existing Task order remains status/created date with an ID tie-breaker; sortable column controls are not added in this step.

Bulk deletion uses the existing authenticated single-record DELETE route sequentially, confirms once, limits IDs to the selected page and reports partial failures. Selection resets on page/search/size changes and successful reload. Request sequencing ignores stale responses; empty final pages recover after deletion. Existing API access rules and Task form relationships are unchanged.

Validation: TypeScript and `node src/libraries/scripts/validate-threed-task-bulk.cjs` passed; the fixture exercises the actual bulk handler with mocked responses for cancellation, off-page exclusion and partial failures. No live SQL or browser validation performed. Review `/admin/threed/tasks`: search an older Task, change pages/page size, select/clear rows, and use disposable Tasks for confirmed deletion. Check short/narrow screens and embedded hosts. No build, commit or push performed; the User's package version edit is preserved.

Tasks refinement: Due Date now has its own column. Title, Type, Priority, Status and Due Date headers toggle server ordering before pagination; requests use an allowlist, fixed direction fragments, NULLS LAST and an ID tie-breaker. Existing callers without a sort retain the previous ordering. Selection resets when sorting changes. Priority and Status render colored text without capsule backgrounds. Selection and Actions are controls, not sortable data. TypeScript, the bulk handler fixture and diff checks passed; live SQL/date ordering and browser appearance remain manual review.

Tasks column order now follows the User request: Title, Due Date, Assigned To, Type, Priority, Status, Active, Actions (with page-selection checkbox first). Assigned To and Active use existing schema fields and server sorting; Active uses a green check/gray cross with accessible text. The Task interface now includes the existing nullable isActive field; no schema change. TypeScript and diff checks passed.

## Users Billing

The Stripe Customer action uses the saved owner on the selected row. It shows the current mode, supports retry and displays the confirmed Customer ID after creation. See the [Billing schema and setup](account-billing-schema.md#stripe-customers).

The [Paid Account management workflow](../users/ADMIN_GUIDE.md#set-up-billing-for-a-user) uses server-side search, sorting and paging, page-scoped selection, single-account owner changes and confirmed bulk deletion with stale-selection checks. The owner picker offers Users who have no Paid Account.

## Scene DetailsCard primary actions

Place the available Save / Move / Delete (or Remove) row immediately after the title and shared shortcuts, before Character Take/Release Control, instance fields, and module-specific features. Keep existing disabled states and module-owned edit/save behavior. This Scene DetailsCard rule applies to Models, Characters, Beds, FarmBots and Plantings.
