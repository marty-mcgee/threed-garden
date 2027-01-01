# Admin Guide

## Building Standards

Open **Admin → Building Standards → Setup** to read the three introductory drafts and compare the proposed 16 authorities with saved records. The directory review is complete for organization links only. Resolve conflicts before running the [operator import](../releases/unreleased.md#building-standards-catalog). When all 16 entries match, no further import is needed. Setup never imports records.

| Setup indicator | What it means | What to do |
|---|---|---|
| Missing | No saved key, name or website matched the proposal. | Check for alternate names before adding anything. |
| Conflict | A partial or ambiguous match needs attention. | Compare the saved record with the proposal and preserve existing citations. |
| Matches | The saved key, name and URL agree with the proposal. | Verify the actual reference and its scope separately. |
| Automated check denied · Dec 30 | The December 30 automated request to the organization website returned HTTP 403. | Inspect both links manually. A reference page can respond even when the main website blocks automated access. |

The ASHRAE and ASTM cards show manual authority verification alongside the earlier automated access results. The free ANSI/AISC 360-22 PDF requires a free AISC account according to manual verification. Keep the document link only. An account is unnecessary for the directory import. **ASHRAE Public Review Drafts** opens proposals for comment. Use the separate Standard 90.1 reference for published material and check adoption independently.

Expand **Automated check** on an authority card for the December 30, 2026 HTTP results. A historical 403 describes an automated request and does not invalidate a directory match. Combine a saved directory filter with **Automated check denied · Dec 30**. For example, **Missing** with the checkbox selected shows proposed entries that need both a directory check and a manual website check. **Clear Filters** restores all records when the combination is empty. **Refresh** reloads the database comparison. It does not repeat external checks.

**Website** opens the proposed organization address. **Reference** opens the supporting document or publication page. Both show the destination host and open in a new tab. An HTTP 200 response alone establishes neither publisher identity nor permission to reuse content. Record review evidence separately using the [source review checklist](../plans/building-standards-url-review.md).

Only verified active Super Admins may manage official URLs. Open **Building Standards → Authorities** and filter the United States directory by area. Official links open the organization's website. Federal accessibility is one topic alongside housing, hazards and energy. Arizona's legislative source requires separate checks for local adoption. These groupings help locate sources and establish no Design requirements.

### GovInfo Explorer

Open **Admin → Building Standards → GovInfo Explorer** or use the Setup header link. Only active, verified Super Admins can use Federal Register search and draft import.

1. Choose an example or enter a short public phrase. Selecting an example fills the field. **Search** sends the phrase to GovInfo. Omit personal details, addresses and private Project data.
2. Browse ten matches at a time, newest first. **Previous** and **Next** use the last submitted phrase. A match can mention a subject without regulating it.
3. Choose **Preview** to request the document metadata. Check the issuing agency, document class, publication date and identifier. **Open on GovInfo** opens the publisher’s detail page in a new tab.

Missing or ambiguous metadata can prevent a preview even when a document exists. If the shared demo key reaches its request limit, wait before retrying. Search results do not change catalog records, apply rules to Designs or establish effective dates.

4. For an eligible rule, choose **Review Import** to inspect the proposed draft. **Find Related Documents** is optional research. Neither action saves a record.

#### Find related documents and review dates

When a preview has a single supported Regulation Identifier Number (RIN), choose **Find Related Documents**. GovInfo searches for that phrase. The starting document may appear alongside earlier and later publications. Use **Back to Results** to restore the previous search page. For missing or multiple identifiers, try a citation or title search.

Title flags highlight possible amendments, corrections, status changes and date changes. Read the official documents to confirm scope and timing. A matching phrase can miss relevant documents or include unrelated material. The displayed chronology uses publication dates.

The preview groups the issuer, issue and RIN together. Use **Open on GovInfo** to check the source before review.

#### Review and import a federal rule

Only single-agency documents classified as **RULE** with a matching federal issuer are eligible. The initial directory covers HUD, FEMA, DOE and DOJ. Notices, proposed rules and unmatched issuer names stay preview-only. Verify the substance yourself. A matching issuer alone cannot establish relevance.

1. Open the official document and compare the title, identifier, agency and publication date with the preview.
2. Select **Review Import**. Check the proposed Standard key, Edition label and source URL. Use **Back** to cancel without writing.
3. Confirm the source and relevance, then choose **Import Draft**. The App rechecks GovInfo and the saved authority. If the source changed, reopen the preview. If the record already exists, inspect it in Standards and Editions.
4. Record the two returned IDs. Select **Open Editions** and search for the Federal Register document number. The new Edition is a link-only draft. Publication remains a separate editorial decision.

The import creates a Standard record and a draft Edition together. It does not copy document text, infer legal dates, create an adoption, or change a Project. After a lost connection, check the catalog before retrying.

### Manage the seven catalogs

Use **Setup** in any catalog header to return to the directory review. Each record shows its ID beneath its name. Use **View** to inspect a full URL or a long field. On narrower screens, scroll the table horizontally to reach additional columns.

| Catalog | What belongs here | Check before saving |
|---|---|---|
| Jurisdictions | A geographic area with a unique key, name and kind | Leave the parent empty for a root area. A parent cannot be its own descendant. |
| Authorities | The organization, stable key and official HTTPS website | Verify the issuer and destination. The area filter uses recognized directory keys. Use the unfiltered list to find other organizations. |
| Standards | A publication title, key, kind and issuing authority | Select the publisher. Record the version separately in Editions. |
| Editions | An edition label, revision, source URL, rights and optional publication date | Resolve unknown rights before review. Publication date and legal effective date are separate. |
| Provisions | An edition, section locator, heading and source URL | Use a unique locator within the edition. Leave the summary empty for link-only editions. |
| Adoptions | The jurisdiction, adopting authority, edition and legal instrument | Any selected provision must belong to the edition. Verify effective, mandatory and end dates against the instrument. |
| Regulatory History | A documented change from one Edition to another | Check the direction and cite the official HTTPS document and page or section. |

**Regulatory History.** Choose **Add**. Select the relationship type, then the source Edition making the change and the target Edition it affects. For a postponement, the postponing instrument is the source. Leave the effective date empty if unconfirmed. Save the draft, check both Editions and publish each before reviewing the relationship. Only the effective date supports Bulk Edit. A GovInfo match alone cannot establish a relationship.

**Review and publication.** Start with the edition. Use **Review** after checking the source, scope and rights. **Reopen** returns a reviewed entry to draft. **Publish** locks its content. Review dependent provisions next, then adoptions. Before withdrawing or superseding an entry, resolve reviewed and published dependents first. These actions maintain the reference catalog and do not change Designs.

**Bulk Edit.** Select editable rows on one page and check only the fields to change. A blank optional field clears its value when checked. Confirm the listed IDs before saving. If a record changed elsewhere, preserve your intended edits, refresh and compare the new values before retrying.

The Header shows the current page and links to its parents when space allows. Use **Collapse menu** at the bottom of the sidebar and the same arrow to expand it. The desktop logo stays in place. On phones, use the panel button beside the App icon to open navigation and **Close menu** at the bottom to dismiss it. Select **Documentation** (or **Docs**) in the Footer to open Learn. The adjacent version comes from the App package.

## Project Walkthroughs

Open **Admin > Projects > Walkthroughs** at `/admin/projects/walkthroughs` or **Dashboard > Scene > Tools > Project Tour > Walkthrough Library > Custom Walkthroughs**. Choose **My walkthroughs** for private instructions. **Project** uses the open Project in Dashboard or the number you open in Admin. Collaborators can read the owner's guides. Only the Project owner can change them. **Installation** is available to signed-in Users. Super Admins manage it from either surface.

After the installation seed runs, select **Installation** to find editable copies of the eight starter templates. Changes to these copies leave the built-in walkthroughs and saved learner progress intact.

The Admin inventory follows **Projects**. Search by ID, title or objective. Sort by **ID** or **Walkthrough** and use **Previous** and **Next** below the table. Select a title to preview the instructions. Choose the pencil to edit. **Setup** holds the title and learning objective. **Steps and Hints** holds the ordered controls and instructions. Switching tabs keeps your draft. **All Walkthroughs** exits without saving.

Choose **Add Walkthrough** and start blank or copy one of the eight guides. Give the walkthrough a title and objective. For each step, choose a control and describe what to do and what to expect. **Save Changes** saves the definition independently of Save Project. Select a title to read it or follow the hints inside the Scene. Use **Edit** to revise it. Select multiple rows on one page to change their objective together or confirm deletion. If another editor changed a record, keep a copy of your draft before cancelling and refreshing.

## Customize the Header and Page Titles

After installation, sign in as an active Super Admin and open **Admin → Settings → HTML & SEO: Meta Tags → Header and Page Titles**.

1. Set **App Header Name** to change the shared brand link and its accessible name wherever the link appears.
   Under **App Header Icon**, select an icon and choose **Transparent**, **Rounded Square** or **Circle**. Use the color pickers or enter six-digit hex colors for the light and dark themes. Check both previews for contrast. **Reset App Icon** restores the transparent green Carrot without changing the Header name or page titles. These settings apply to everyone who sees the brand link. Surface Modes and browser favicons keep their own icons.
2. Select a **Page**. Set **HTML Title** for the browser tab, **Page Heading (H1)** for the visible heading, or both. The title replaces the entire tab title on that page. For a common prefix on automatically named pages, use **Add Meta Tag** and choose **title**.
3. Select **Enable App-wide overrides**, review any existing overrides this will also enable, then choose **Save Meta Tags**. Reload the target page. Use only public plain text, including for Admin labels.
4. To remove one override, clear its field. **Reset This Page** clears the selected title and heading together. Save and reload to restore the defaults. **Discard** abandons unsaved edits. **Clear Meta Tags** clears the separate metadata rows while preserving Header and page text.

The selector lists static routes with an existing heading. Some headings only appear in specific states, such as the Dashboard welcome panel. Project, Scene and record-specific names retain their own rules.

To generate a Featured Image, open the Project Scene as its owner and follow [Capture a Featured Image](DASHBOARD_GUIDE.md#capture-a-featured-image). The App assigns the public Vercel Blob URL automatically. Reload an already open editor after saving your pending edits to see the new URL.

**Projects > Add Project** and **Projects > Edit** share four tabs and one action bar. Move between tabs freely. An amber dot marks each tab with pending edits. **Create Project** or **Save Changes** applies all Project fields together.

- **Setup** holds the name, description, measurement units, visibility, activity and Project Module switches. Choose **Edit Featured Image** to enter an App image path or HTTPS URL. Leave the field to preview it. Clear it to remove the image when you save.
- **Modules and Assets** shows the Modules you selected. On a saved Project you can add a named Module or remove an assignment. Use **Undo** before saving to cancel that change. Removing an assignment keeps the Module and its assets.
- **Management** keeps your private details under **Organize**. On a saved, active Project, use **Manage sharing**, **Client reviews** or **Project comments** for collaboration. Open **Project history** to recover a version or **Project actions** for copies and templates. These actions use saved data. Save pending edits first to include them in a copy. If you recover a version or use a template with edits pending, the editor keeps your draft open and offers a link to the new Project. Save or reset changes before deleting.
- **Advanced** groups Workspace Preferences, Weather Settings, Project Coordinate Calibration, Scene Appearance and Search and Social Sharing. To calibrate, match Point A and Point B to two distinct spots on the plan using local X/Z and GPS coordinates. Review the preview before saving. Calibration updates marker GPS coordinates and preserves local positions.

Under **Modules and Assets**, expand a Module. **Assigned Assets** links records to the Module. **Manage Assets** opens the relevant Admin catalogs in new tabs. Return to **Assigned Assets** to refresh the list. Asset links and global Module status changes take effect immediately. **Reset Changes** cannot undo them. Deactivating a Module affects every Project that uses it. Only active Modules appear after reload.

In **Projects → Edit → Advanced → Scene Appearance**, expand Architectural appearance to inspect saved finishes by Level and object. Open Design to edit them in Dashboard. For Plants and Plantings, expand the linked Model image or preview maturity. Admin saves quantity on a single Planting. In Simulation Results, the Action order and Sensor readings come from the captured run. A missing report means the outcome is unknown.

In **Admin → Projects**, search by name, description or ID and filter by activity or visibility. Each row shows active ThreeD, Multimedia and Traffic assignments. Use its actions to edit, duplicate the saved Project, open its Scene or confirm deletion. To include unsaved Scene edits in a copy, use **Save As: New Version** in the Scene.

**Project Details and Access** uses the same Project Name, multiline Description and Public Project switch as Dashboard creation from a template. Admin also lets you edit Featured Image, Project Modules and Active. The Public Project switch controls visibility. A copy created with Save As starts private.

In **Modules and Assets > Assigned Assets**, adding or removing an asset updates the Module immediately. **Reset Changes** discards pending Project edits only. On the Dashboard, search filters the Projects already loaded. Use **Load More Projects** to check the next page with the same filters.

For an existing Project, **Advanced → Weather Settings → Current Weather Location** shows the same source and coordinates as Dashboard Weather. The summary shows four decimal places. The editable fields keep the full values. After saving a location override, reload Weather in the Dashboard to see the change. **Update Weather** requests an observation separately.

In **Admin > ThreeD > Terrains**, choose up to **129 columns and 129 rows** in **Generate Terrain** to save a revision or copy. Larger grids up to 257 per axis are preview only. Generating again replaces the base heights. Review the warning before replacing a base you want to keep.

In **Admin > ThreeD > Terrains**, select a color swatch for Preview background, Surface color, Water or any elevation band. The ThreeD Color Picker offers a spectrum, hex entry, saved colors and **Colors in this Terrain**. Sea Level, Shore width and band thresholds display up to four decimal places. Color edits preserve the full precision of existing elevations. **Apply color** updates the draft and supports Undo and Redo. **Cancel** discards the pending choice. **Save Changes** creates a revision.

Under **Colors and thresholds**, **Sea Level (m)** appears above **Water** and sets the reference height for all six bands. Add a threshold to Sea Level to find where that band begins. If Snow starts below the lowest point, the entire Terrain can appear white.

Turn **Elevation colors** off to compare the Terrain with its **Surface color**. Turn it back on to restore the same Sea Level, thresholds, swatches and individual switches. Undo and Redo retain those settings in the open editor. **Save Changes** with Elevation colors on to keep the palette after reopening. Saving while off creates a revision with Surface color only.

New map imports without a saved palette use the standard Shore, Beach, Shrub, Forest, Stone and Snow colors. When an aligned Terrain still has all six original green import colors, Admin previews the standard colors as one edit. **Undo** restores the stored greens. **Save Changes** keeps the preview in a new revision. A custom band color prevents this automatic preview. Sea Level, Water, thresholds and switches stay unchanged.

From **Edit Terrain**, choose **New Terrain** to review the current Terrain. **Save Existing Terrain** saves pending changes as a revision and keeps the dialog open. **Open in a New Tab** opens **Add Terrain** independently, leaving your current draft in this tab. You can open the new tab without saving. **Cancel** or **Esc** returns to the editor.

To set up a new base, open **Generate Terrain** beside **Placement** in the editor header. Enter the landscape and grid settings, then choose **Generate**. Review the **Destructive Edit** warning. **Cancel** or **Esc** discards the form. **Replace base** replaces the draft’s base heights, including imported grades, and replays brush strokes and drawings. Use **Undo** to restore the previous surface or **Save Changes** to keep the result.

To shape the current Terrain, select **Raise**, **Lower**, **Straight**, **Shape** or **Freeform**. **Brush radius** controls Raise, Lower and Freeform. **Height per click** appears for Raise and Lower. The generator’s **Smoothing radius** applies only when replacing the base.

To grade an area, choose **Straight** and drag from the start of the slope to the end. **Rectangle** is the default for a new grade. Drag the gold **Start** and **End** handles to place the two end bars. The grade stops at those bars, even when you change the width. Older drawings open as **Rounded**, with caps extending half the width past the endpoints. To remove the caps, select the drawing under **Terrain drawings** and choose **Rectangle**.

Enter **Area width** or adjust the slider. Use **Max** to choose a finer or wider slider range up to 2,000 m. Changing the range leaves the drawing untouched. **Edge blend** works inside the selected width. For example, a 70 m rectangle with a 5 m blend on each side has a 60 m center at full grade. **Wide slope** suggests a starting width.

Choose **Fit width** to keep the rectangle inside the nearer Terrain edge. Choose **Cover width** to reach both sides, including when the line is angled or off center. Both actions convert rounded ends to a rectangle and keep Start and End fixed. If a corner lies beyond an end bar, drag the gold handle past the perimeter, then choose **Cover width** again. Dashed guides mark the part outside the Terrain. Choose **Apply elevation** to keep the edit in your draft.

For a custom Shape, **Area width** stretches all corners sideways around the gold line. The width setting is twice the distance from the line to the farthest corner. Use **Edit shape** to change one side independently.

For an irregular footprint, choose **Shape** beside **Straight**. Click 3 to 16 corners in order on the height map. The last corner connects to the first automatically. Use **+** to insert a bend, then drag its numbered corner to shape a recess around a building. Arrow keys move a focused corner by 0.1 m, or 1 m with Shift. **Remove corner**, **Undo** and **Redraw** work inside the dialog. Crossing edges must be corrected before **Use shape**.

Choose a slope arrow to run from one side of the outline to the other. To work with an existing line, select it under **Terrain drawings**, then choose **Outline**. **Keep endpoints** holds both gold bars fixed while you move corners between them. Choosing an arrow instead resets the bars to the outline’s limits in that direction. **Use shape** previews the new footprint. **Edit shape** reopens its corners.

You can draw past the white Terrain border. **More room** zooms out and **Fit view** frames the Terrain and the complete outline. Amber shows the part outside the Terrain. Only the overlap changes height. The saved drawing retains all its corners and the Terrain keeps its size and placement. If **Keep endpoints** stops a corner at a gold bar, choose a direction arrow to move that limit with the outline.

Set **Start elevation** and **End elevation** to different heights for a gradual slope or the same height for a level area. Under **Perimeter**, **Follow grade** lets the edge rise above or drop below zero. The slope runs between the two gold bars. When the end bar is outside, the elevation at the white border is the slope’s value where it crosses. **Pin to 0 m** holds the affected edge at zero. New grades follow the slope. For older drawings, choose **Follow grade** before applying to change the original zero-height edge.

**Show area** previews the footprint on the 2D height map and 3D surface. The 3D view uses white lines for the blend and cyan for the limit. Rectangles and custom outlines keep the transition inside the drawn boundary. On coarse grids, very narrow details may contain no editable samples.

While reshaping an existing grade, the preview temporarily hides its previous footprint. Turn off **Show area** to compare with the applied surface. Choose **Apply elevation** to update the surface in one undoable edit. The preview clears so you can inspect the result. **Save Changes** keeps the applied drawing in a new revision.

In **Admin > ThreeD > Terrains**, choose **Placement** beside **All Terrains** in the editor header. The panel contains Center X, Center Z, Rotation and Scale. Close it with **Esc** or the **×** button. Changes applied to the draft remain available when you reopen the panel.

To import a map, open the Terrain assigned to your Project. In **Placement**, enter the Project ID and choose **Import saved map**. The Project must use the open revision. The **2D height map** shows the full footprint and its dimensions in metres. A single stroke can cross the former grid boundary anywhere on the imported rectangle. **Base width** and **Base length** under **Generate Terrain** describe the original height samples. Use the **?** buttons for placement, map details and copying.

Review **Colors and thresholds**. A Terrain without Level Colors starts with six bands based on its elevations. Choose **Placement > Save Current Terrain As…** to open **New Terrain name**. Enter a different name and select **Save copy** to create a separate Terrain at revision 1. **Cancel** closes the dialog without saving. The original Terrain and Project assignments stay unchanged.

Open **2D height map** to inspect a Terrain draft. **Footprint** includes placement scale and the saved perimeter. **Base grid** shows the original dimensions before scaling. The center and rotation describe the footprint. Hover, tap or use the arrow keys to read elevations in metres. Hold **Shift** for larger steps or press **Home** to return to the center. The map uses height shading. The swatches below it show the Terrain palette.

As the Project owner, open **Admin → Projects → Edit → Advanced → Scene Appearance** and expand **Assigned Terrain** under **Ground**. If the saved Scene view is unavailable, look below the Scene fields. **Reload Terrain** reads the saved assignment without resetting other Project edits. Saving changes to the Terrain creates a revision and leaves each Project on its selected revision.

In the [Project Terrain comparison](THREED_CONTROLS.md#compare-terrain-revisions), review the saved and proposed revisions, select **Use in Project**, then **Save Project**. Projects with an explicit legacy map fit retain that footprint until they switch to a Terrain with Admin placement. Ground Map changes do not move an Admin-aligned Terrain. To use another alignment, import it in Admin and assign the new copy. **Interior view** remains in Scene Setup and Admin under Advanced → Scene Appearance.

To compare the Project’s lighting preference with the colors in Admin Terrains, see [Review Scene Appearance](#review-scene-appearance).

New Projects start with **Simulations Panel** off in **Scene Appearance**. Enable it under **Advanced → Scene Appearance** to open the overlay automatically, or open it in the Scene from **Tools → Simulations**.

In Models, Characters and Terrains, the list row offers a Duplicate icon beside Edit. The saved record’s editor also offers a labeled Duplicate action in the workspace header.

In Model Textures, choose **Duplicate** beside Rename and enter a name. Uploaded Textures get their own file and retain their Album associations. Legacy or external files must first be uploaded to the Texture library. This action requires the [Texture duplication migration](../releases/sql/threed-texture-duplication.sql).

In a Project you can edit, open **Add > Models** and select a public Library Model to find **Duplicate Model**. In **Add > Characters** and the New Project Tour, public Character templates offer **Duplicate**. Name the copy, choose **Create Copy**, then choose **Place Copy** to position it in the Scene. The copy belongs to the signed-in User. Public Character templates come from visible, active Characters whose publisher also owns the linked public Library Model. The Character copy uses that Model and its animation mappings.

In a standalone Model, Character or Terrain editor, choose **Duplicate saved Model**, **Duplicate saved Character** or **Duplicate saved Terrain**. Give the copy a name, choose **Create copy**, then open its editor in a new tab. Save any edits you want included before duplicating. A Terrain copy begins at revision 1 using its latest saved surface.

Use Admin at `/admin` to manage your Projects and reusable content. Users can sign in at `/auth/sign-in` or register at `/auth/sign-up`. New accounts start with the **User** role, including public signups and accounts created by a Super Admin through **Add User**. Managing Users and global Module appearance requires an active, non-deleted **Super Admin** account with a verified email.

## Find your workspace

A green bar marks the current destination in the Admin sidebar. When the sidebar is collapsed, the bar marks its section icon. Choose that icon to expand the section. The keyboard focus ring follows Tab independently of the green bar.

In **Projects ? All Projects**, the badge beside **Projects** counts matching records across pages. Search by name, description or ID and filter by activity and visibility. **Reset filters** restores the full list. The summary below the toolbar always describes the full inventory available to you. Use **Previous** and **Next** below the table to page through matches.

See [App navigation](DASHBOARD_GUIDE.md#navigate-the-app) for the shared Account menu and Footer.

In **Admin → ThreeD → Characters**, choose **Animations & Preview** on a Character’s row. Use **Preview any animation** to try an active clip from your library, or choose **T-Pose** to inspect the Character at rest. Previewing a clip leaves the Character’s saved Action assignments intact.

### Inspect and copy Character animation mappings

Open **Edit Model → Animations** to review the shared defaults. The **Animation defaults** clapperboard in the Models list and **Model defaults** in the Character editor both open this tab directly. Save each action with **Save to Model**. When leaving the tab with unsaved choices, stay to review them or discard them to continue. The preview shows the Model rig with its shared defaults. To inspect a particular Character, open **Characters → Animations & Preview**. This preview includes that Character's overrides. **Save to Character** edits only that Character.

Under **Action mappings**, choose **Controlled Character** for Run + Kick Simulations or **Autonomous Character** for Garden actions. The editor checks the linked Model and shows the source and the clip selected for each action. Expand **Rules for Run** to see the name matches, fallback order and compatible-rig substitution. Use **Substitutions** to find actions using an alternative clip. **Preview animation** plays the resolved clip or the Library selection you are editing. Preview checks motion only. Verify foot contact in the Scene.

The first saved mapping wins. The app checks the Character, then its Model. **Disabled** stops playback. With neither mapping, the app checks the clips and rules available for that rig. Choose a Library clip and save it to the intended Character or Model. Saving the first option in the list clears the local mapping and reveals the inherited or automatic choice. Reload the Scene after saving.

**Animation Mapping Presets** lists the saved mappings to copy, including inherited Model mappings and Disabled. App rules run separately on each destination. To include the motion from an automatic action, assign a compatible Library clip to the action and save it before creating the preset. On the destination, review which actions will be applied or skipped. Preview the result on that rig.

![Admin navigation leads to record management and eligible asset assignments for the Project workspace.](../../public/learn/illustrations/admin-navigation.svg)

*Conceptual illustration: Manage records in Admin; place and inspect assigned content in the Project.*

| Sidebar section | What you manage |
| --- | --- |
| Users | Accounts through **All Users** and **Add User**, available to Super Admins. |
| Projects | **All Projects** and **Add Project**; Project details, configuration, Modules and assigned assets. |
| ThreeD | Models and their Files, Categories, Textures and Animations; Designs, Characters, garden records, Scenarios, Simulations, Layers and FarmBots. |
| Traffic | CHP, Caltrans, CalFire and Bay Area 511 records. |
| Multimedia | Albums, Tracks, Lyrics, Speech, Media and Links. Media can be saved without an Album. |
| Learn | Super Admins manage shared Markdown guides through **All Guides** and **Add Guide**. **Learn ThreeD** opens published guides at `/learn`. |
| Settings | **App Settings** for global Module appearance and personal workspace preferences. |

Expand a section or subgroup to see its pages. Expansion choices are remembered for your account in this browser. The current page has a tinted background and outline; creation links such as **Add User**, **Add Project**, **Add Model**, **Add Simulation** and **Add Speech** retain ordinary sidebar styling.

Creation buttons on Admin pages are green. Read the button label before acting: existing Save buttons can also be green. Module icons and colors follow saved App Settings; utility icons such as the creation Plus remain distinct. Use search, filters and paging where offered to find records, and follow linked relationship badges to their related Admin records.

## Sort and edit ThreeD records

Use **Bulk Edit** in a standalone ThreeD Admin catalog to change several records together. The table below lists the fields each catalog supports. On the Watering Schedules page, choose **Schedules** for planned watering or **History** for recorded outcomes.

1. Select a sortable column heading to change the view. Select it again to reverse the direction.
2. On lists with saved **Sort Order**, clear search and other filters and use **Sort Order** ascending. Use **Reorder** where available to return to that view. Drag a row by its grip, or focus the grip and press **Up Arrow** or **Down Arrow** to move it.
3. Select the records on the current page, open **Bulk Edit**, choose the fields to change, then save. Fields set to **Keep current** retain their individual values. **Cancel** discards the draft. If the editor reports that a selected record has changed or become unavailable, close the dialog, refresh, and select the records again.
4. Use the row's **Edit** action for record details. Review any deletion confirmation carefully. Linked records can prevent deletion. A **?** beside a heading opens help for that section.

| List | Bulk Edit fields |
| --- | --- |
| Plants | Active, Status, Plant Type. |
| Plantings | Sort Order, Active, Status, Growth Stage. Giving several Plantings the same rank orders them by Planting ID within that rank. |
| Beds | Active and Status. |
| FarmBots | Active in the inventory. Connection settings and device actions have their own controls. |
| Layers | Active and Visible. |
| Models | Status. Use the Model editor to activate a Model or change its geometry. |
| Model Categories, Model Textures, Animations | Active. |
| Model Files | Load Order for the selected attachments. |
| Characters | Active and Status. |
| Scenarios and Simulations | Active and Description. To clear a description, enable **Change Description** and leave it blank. An active Simulation needs a valid Action. |
| Animation Slots | Enabled. |
| Animation Categories | Enter a distinct name for each Category you want to rename. |
| Tasks | Sort Order, Task Type, Assigned To, Due Date, Priority, Status, and Active. Task Type groups Tasks. Public Task remains a separate visibility setting. |
| Assembly Groups and Terrains | Sort Order and Active. Saved compositions and Terrain revisions have their own editors. |
| Watering Schedules | Sort Order and supported timing, amount, weather, notes, and Active settings. |
| Watering Schedule History | Sort Order, execution date, duration, volume, status, skip reason, and error message. |
| Harvests | Sort Order, quantity, unit, weight, harvest date, notes, and Active. |

### Edit a Plant from its detail page

Choose **Edit** on the Plant detail page to open the same editor used in the Plants list. **Save Changes** shows the saved values on that Plant’s detail page. **Cancel** discards the Plant field changes and returns to the same detail. If a save fails, the editor keeps your entries for retry. Related Album assignments have their own Save.

### Name a Planting

Open **Admin → ThreeD → Plantings**. In **Add Planting** or a row’s **Edit** dialog, enter an optional **Title/Name**, such as “Spring basil, north bed”. The **Title/Name** cell follows the selection checkbox and shows the Plantings icon to the left of the name. Inactive Plantings have an **Inactive** badge after the name. Search by name or select the column heading to sort. A dash means the Planting has no saved name. The **Plant** column opens the linked Plant, and **Planting ID** shows the Planting’s existing identifier.

### Reorder Plantings

Open **Admin → ThreeD → Plantings**. Drag the grip beside a Planting’s name onto the upper half of another row to place it before that Planting, or onto the lower half to place it after. With a keyboard, focus the grip and press **Arrow Up** or **Arrow Down**. Each move saves automatically. The **Sort Order** column shows the saved rank.

Choose **Reorder** after searching or sorting by another heading to return to the first page in saved order. Both Plantings must be visible on the same page for a move. A larger page size can bring them together. The order belongs to your standalone Plantings list. The order in Assigned Assets is independent.

## Manage Learn guides

For shared learning content, open **Learn > All Guides**. **Import Starter Guides** adds the fourteen existing ThreeD Learn guides as editable records, skipping any matching slugs already present. **Add Guide** starts an unpublished draft. Edit the Markdown, review its preview, then Save; a guide appears publicly only when Active, Published and Public are enabled. If a slug is already in use, choose a different slug and save again. If another editor saved a newer revision, reload the current Guide and reconcile your draft. The [Learn setup and authoring guide](../developers/THREED_LEARN.md) covers the database prerequisite and full workflow.

## Create and configure a Project

1. Choose **Projects > Add Project** at `/admin/projects/new`.
2. Enter **Project Name** in **Setup**. A new Project starts private and active with ThreeD Module on. You can include Multimedia or Traffic, or turn off all three switches for an empty Project.
3. Optionally set a collection, client, status or tags in **Management > Organize**. Choose **Create Project** once. The editor opens the saved Project with its number and selected Modules.
4. Under **Modules and Assets**, open the Module and choose **Assigned Assets** to link specific records. An asset being Active does not assign it to your Project. Where available, **Edit** opens the assigned record in a new tab.
5. Use **Open Project Scene** to work in the Dashboard. Choose **Save ThreeD Project** in the Project menu, or the toolbar Save icon, to retain its content and workspace, then reopen it to check your work.

**Reset Changes** restores the last loaded or confirmed Project values across all tabs. **Reload Project** reads the latest saved Project and asks before discarding edits. If a save fails, your draft stays open. If a response is lost, check **All Projects** in a separate tab before retrying. If someone changed your organization details, compare them with your draft under **Management > Organize** before choosing which to keep.

**ThreeD > Designs** at `/admin/threed/designs` summarizes architecture in your Projects. Drawing walls, floors, roofs and openings takes place in the Project Scene's Design workspace and uses Project Save. It does not create a separate reusable Model. Continue with the [Dashboard guide](DASHBOARD_GUIDE.md) for Scene editing.

### Review Scene Appearance

In **Projects → Add Project** or **Edit Project**, open **Advanced → Scene Appearance**. In the Dashboard, use **Scene → Scene Setup** for the same controls and additional live settings. In either editor, drag the sun sliders or enter exact angles in the number fields.

| Section | Shared settings | Dashboard options |
| --- | --- | --- |
| Canvas | Environment preset | Show or hide the graphics backend label |
| Lighting | Sun Direction and Sun Elevation | Adjust light levels, Sun shadows, Architectural lighting and Terrain lighting |
| Camera | Camera Mode, Auto-Rotate and Orientation Gizmo | Adjust Field of view and frame the Scene |
| Ground | Ground Size and Ground Height in Scene units, Extra Ground Plane | Enter the same dimensions in feet or metres when the manual plane is active |
| Interior view | Choose a view after saving a 3D Scene | Preview the building with roofs visible or hidden |
| Scene Visibility | Grid, Simulations Panel, Transparent Design Objects and available layers | Preview visibility changes in the Scene |

Badges on **Canvas**, **Lighting** and **Camera** show where the values came from. **Default** uses the App’s starting value. **Project Setup** applies before a 3D view is saved. **Saved view** comes from the Project’s saved workspace. **Unsaved** marks a change in the form. Check individual fields for exceptions.

To compare a change across both editors, choose **Save Project** in the Dashboard and reopen **Edit Project → Advanced → Scene Appearance** in Admin. For changes made in Admin, choose **Save Changes** and reopen the Project Scene. Unsaved edits stay in the editor where you made them.

In [Dashboard Scene Setup](THREED_CONTROLS.md#environment-lighting-and-camera), expand **Lighting → Architectural lighting** to adjust sky fill, accent strength and direction, and surface relief. These settings apply to **ThreeD Default**. Choose **Save Project** to keep your changes.

**ThreeD Default** uses a plain background with sun and ambient light. Switching from an image preset keeps your light levels. If both lights are off, save the preset change, choose **Open Project Scene** and use [Scene Setup → Lighting](THREED_CONTROLS.md#environment-lighting-and-camera) to raise either light or **Reset lighting**. Choose **Save Project** to keep the result. **Inactive** means a value is retained but currently has no effect.

**Camera Mode** applies when controlling a Character. Expand **Saved position and target** for X, Y and Z in Scene units. **Terrain lighting** applies when a Terrain is assigned. Admin Terrains owns its Level Colors. Save pending work before using **Reload Project** to see changes from another tab.

### Accept Project invitations

Open **Projects → Invitations** at `/admin/projects/invitations`. **Received Invitations** shows the sender of each invitation to your verified email. Choose **Accept Invitation** to open the shared Project or its read-only Support View. Accepted Contributor and Editor invitations stay in **Received Invitations** while you have a Project grant, with an **Open Project** link. **Sent Invitations** shows invitation history for Projects you own, including accepted, expired and cancelled requests. Choose **Manage Invitations** to open the Project’s **Share Project** page in Admin and copy or cancel a pending invitation, or manage existing access. Dashboard and Scene shortcuts open these Admin pages. Earlier Dashboard links redirect there.

## Prepare Models, Files and Materials

![Geometry and supporting files, Materials, loaded Model preview, Library thumbnail and Top View image have separate jobs.](../../public/learn/illustrations/model-files.svg)

*Conceptual illustration: Inspect the actual loaded Model as well as its saved files and images.*

1. Open **ThreeD > Models > All Models** at `/admin/threed/models`. Search/filter existing Models or choose **Add Model**. Use **Bulk Import Models** when importing a bundle or several supported Models together.
2. Review the Model's **Details** and preview. A reusable Model and its placed Project instances are separate; creating a Model does not place it in a Project.
3. Open the Model's **Files** view, or **ThreeD > Models > Files**, to inspect saved geometry and attachments. **Required files** identifies missing dependencies. Upload the requested files with their correct names/relative paths, then review the preview again.
4. In **Materials**, choose a material and channel, preview the Texture, and save the assignment to that material or all supported materials. Uploading or registering a Texture alone does not assign it.

Details drafts and Files/appearance operations save separately. A primary file uploaded in Details remains staged until **Create Model** or **Save Changes** succeeds; wait for that confirmation before leaving. Files attachment and Material assignment operations have their own save feedback. A readiness message does not establish that every texture rendered correctly.

**Linked Texture and embedded resources** lets you inspect supported saved GLB/GLTF images, download originals, or explicitly register selected images as reusable Textures. **Attach saved thumbnail**, when offered, adds an attachment reference for an existing saved thumbnail. See [Model administration](../developers/THREED_MODEL_ADMIN.md#model-editor-layout) and [embedded image inspection](../developers/THREED_MODEL_ADMIN.md#embedded-image-inspection-and-reuse) for details and limits.

**Library Preview Image** is the catalog thumbnail; **Top View Image** represents the Model in the plan. On a saved Model, **Export Top View Image** captures a transparent footprint. In Details, using the image fills the form; choose **Save Changes** to select it for the Model. The Top View upload attaches its File immediately, while selecting that image for the plan still follows the Details save.

For generated geometry, open **ThreeD > Models > Model Builder**. Adjust the Cottage dimensions in inches, choose **Generate Preview**, then download the metre-based GLB/manifest or capture a PNG. **Save as New Model** creates a private, inactive Model with managed PBR textures. Review and activate it before placing it through a Project's Model Library. See the [Builder workflow and limitations](../developers/THREED_MODEL_BUILDER.md#builder-workflow).

## Manage Users as a Super Admin

![Super Admin account management includes creation, explicit profile or role saves, and protected soft deletion.](../../public/learn/illustrations/manage-users.svg)

*Conceptual illustration: Account management retains ownership boundaries and deletion protections.*

Open **Users > All Users** at `/admin/users`. Search by name/email or filter by role and **Current Users**, **Deleted Users** or **All Users**.

**Email Verification** shows whether the current email address has a saved verification timestamp. **Signup Authentication** uses that timestamp as evidence of Turnstile because the current verified signup flow requires the challenge before sending a code. A **No** in either column means the corresponding evidence is missing. Earlier Turnstile-only signups and Super Admin-created accounts have no such evidence. An email change clears the timestamp. The app keeps temporary rate-limit and replay counters, and saves no permanent history of signup attempts.

When registration is open, **Add User** appears at the far right of the Users toolbar. During a registration pause, you can still edit existing accounts.

1. Choose **Add User** to open `/admin/users/new`.
2. Enter **Name**, **Email** and **Initial password**. The password needs at least eight characters and at most 72 UTF-8 bytes.
3. Choose **Create User**. The new User is an Admin of their own content; save first before changing their role. Share the initial credentials securely. No invitation email is sent, and your own session stays signed in.
4. Use **Edit** to change name, email or role, then **Save Changes**. **Discard** restores saved values. Promotion to **Super Admin** requires an active account with a verified email. Role changes are audited. An edit that would remove the last eligible Super Admin is blocked.

To remove account access, save or discard pending edits, choose **Delete User**, type the saved email exactly, and choose **Confirm Delete User**. This retains the User record and blocks sign-in/session access. You cannot delete yourself, the last eligible Super Admin, or a User who owns content.

Choose **Deleted Users** in the account filter to inspect retained accounts. Their fields are read-only and their email addresses remain reserved. There is no Restore, invitation or password-reset workflow here. Installation prerequisites belong to the [developer account-management guide](../developers/SUPER_ADMIN_BOOTSTRAP.md#users-crud-and-deletion).

### Set up billing for a User

Open **Admin → Billing → Billing** while signed in as an active Super Admin. Each User can own at most one Paid Account. The owner picker lists Users who have no Paid Account.

1. Choose **Add Paid Account**, search for the User by name or email, select the owner and choose **Create Paid Account**. The confirmation shows the new account ID.
2. Search the header by account ID, owner name or email. Press Enter or click the magnifier to apply the search. **Per page** sits beside the pagination buttons. Choose the owner's name to inspect their User record. Open the row’s **Actions** menu (⋯) and choose **Edit Paid Account** to select a different owner and save.
3. Reassign one account at a time. The account keeps its ID, and its previous owner becomes eligible again. If another admin assigns the chosen User first, select a different owner.
4. Choose **Delete Paid Account** or **Delete selected**, review the IDs and owners, then choose **Confirm Delete**. This removes those Paid Accounts. Their Users, Projects and usage history are retained.

The signed-in User can review their Project and Simulation usage under **Billing Reports** from the **My Account** page.

Under **Billing settings**, **Stripe Environment** shows **Live** in green or **Test** in orange. Turn the switch on for Live and off for Test. This setting applies to all Paid Accounts. Switching modes shows the Customer links for the selected environment.

Apply the [Stripe Customer environment migration](../developers/sql/billing-stripe-customers-environment-scope.sql) with the app update. Configure one Stripe account per Test or Live mode and keep the webhook secret and API key for that mode on the same account. **Create Stripe Customer** uses the saved owner's name and email. Check the **Test** or **Live** label above the column before choosing the action. A successful link displays the `cus_…` ID. If the request is interrupted, use **Retry Stripe Customer** on the same Paid Account. Reassigning or deleting a Paid Account removes its local links across Stripe environments. The original Customer and their financial history stay in Stripe. [Server setup](../plans/account-billing-schema.md#stripe-customers)

### Manage subscription Plans

Apply the [Billing Plans Stripe ID migration](../developers/sql/billing-plans-stripe-ids.sql) after the [Billing Plans table migration](../developers/sql/billing-plans.sql). Apply the [Billing Plans environment migration](../developers/sql/billing-plans-environment-scope.sql) last. Set the Stripe account in the environment configuration. Billing Plans stores the Test or Live mode and approved product and price IDs. In **Manage Prices**, choose **Publish Price** for each intended recurring price in the selected Stripe environment. **Unpublish Price** removes it from Plans + Pricing and blocks new checkouts or plan changes to it. Existing subscriptions continue.

1. Open **Admin → Billing → Plans** as an active Super Admin. Use the header to search or filter by **Active** or **Archived**. **Stripe Environment** opens Billing settings. **Refresh** reloads the current catalog.
2. Choose **Add Plan**, enter a name, USD amount and monthly or yearly interval, then save. Stripe creates the Product and its default recurring Price together.
3. Click **Plan name**, **Stripe Product ID**, **Default price**, or **Prices** to sort the whole filtered list. Click the same heading again to reverse the order. **Prices** sorts by the number of recurring rates, including archived rates. **Default price** groups fixed rates by currency and sorts by amount within each currency.
4. Use the pencil to edit a Plan or the plus in its **Actions** column to add a recurring Price. Expand the chevron beside the Plan name to see its rates and Stripe Price IDs. The star beside an active alternative Price makes it the default for new subscriptions. Existing subscriptions keep their current Price.
5. Use the archive icon on a Price row to retire that rate, or on a Plan row to retire the whole Product. Open **Archived** to restore a Plan. Hover over an icon to see its action and target.

## Add and display Lyrics

![An eligible public Album contains ordered Tracks; independent active Lyrics use their saved assignments and ownership.](../../public/learn/illustrations/multimedia-lyrics.svg)

*Conceptual illustration: Albums, Tracks and Lyrics retain their own relationships and visibility rules.*

1. Open **Multimedia > Lyrics** at `/admin/multimedia/lyrics` and choose **Add Lyrics**.
2. Enter a **Title** and plain-text **Lyrics**. Text may be empty while drafting. Set **Sort Order** and **Active** as needed.
3. Optionally select owned **Projects**, **Albums** and **Tracks**. Search and check records to assign them; uncheck or remove a selected chip to detach them. Lyrics can stand alone, and assigning a Track does not require assigning its Album too.
4. Choose **Save Changes**. The list's Albums, Tracks and Projects badges show assignments and link to their Admin records. Use **Edit** to revise the text or assignments.

The **Lyrics** tab on an Admin Track player shows active Lyrics directly assigned to that Track. The Dashboard Album player and Home featured player show eligible active Lyrics assigned to the Album or its active Tracks, with duplicate records shown once. Public display requires a Public, Published Album and Lyrics owned by the same User. Project-only assignments do not publish Lyrics. The older Track Lyrics field remains separate; it does not synchronize with these records. See the [Lyrics workflow](../developers/MULTIMEDIA_LYRICS.md).

## Adjust App Settings

If a Header save loses its response, App Settings checks the saved values once. Leave the tab open if the save remains unconfirmed. Copy your edits before reloading when another revision differs. If one section saves and another fails, **Save Changes** retries only pending sections. Header, metadata and Module appearance apply App-wide. Workspace preferences follow your account. Scene appearance stays in this browser.

The green **Save Changes** button saves pending sections. If **Unsaved changes** remains, check the section names and any error beside the actions. A saved Header icon can coexist with pending edits elsewhere. Enable App-wide overrides to display the saved icon, then reload the page.

Open **Settings > App Settings** at `/admin/settings`. Super Admins can change shared Module icons/colors through **Save Module appearance**. Personal **Appearance**, **Module Navigation** and **Dashboard Menu Links** use **Save Changes**. Scene appearance and Model PNG defaults belong to this browser. See [App Settings: global and personal](SETTINGS.md) for save, reset and conflict handling.

## FarmBot connection setup

Open **ThreeD > FarmBots**, then choose **FarmBot Connection** or **MQTT Activity** from an owned FarmBot record. The selected section expands beneath that record; opening one closes the other.

1. Generate and store a credential with the FarmBot account login workflow, or store a current FarmBot JWT directly.
2. Select **Test** and confirm REST authentication, the FarmBot REST device ID and the MQTT broker identity.
3. Select **Discover** under **Configured peripherals** and explicitly assign the correct peripheral to Water.
4. Select **Validate** to confirm the stored Water assignment still matches FarmBot.
5. Review the broker metadata and select **Readiness** to check eligibility for the read-only MQTT worker.
6. Open **MQTT Activity**, select **Start read-only**, and inspect connected state, recent status/message times and X/Y/Z position. Select **Stop** when the session is no longer needed.

Stored credentials are encrypted and never displayed again. The current integration observes allowlisted status; it does not send movement, Water, pin or other physical commands. Connection readiness does not authorize device control. See [FarmBot integration](../developers/FARMBOT_INTEGRATION.md) for deployment prerequisites and boundaries.

Earlier prototype instructions and their historical scope are preserved in the [user-guide archive](../releases/history/2026-10-27/README.md).

### Aim a Kick ball Action

On a goal or field Model in the Project Scene, configure a Physics Sensor to count movable-ball entries. Save the Model's settings. In **Admin > ThreeD > Simulations**, edit **Kick ball (foot contact)**, reload the Project choices, and select the **Goal Sensor**. Choose **Towards** or **Away From** under **Kick direction**, then save the Simulation.

Run the Simulation on its own or in a Scenario. The Character approaches the ball, and foot contact sends the ball in the selected direction relative to the live Sensor. Check the Scene's **Physics Sensors** counter to see whether the ball enters the goal. With **Use approach direction**, the kick follows the Character's approach.

### Assign two Goal Sensors to each Character

In **Admin → ThreeD → Scenarios → Edit Scenario**, set the Setup Type to **Soccer** and choose the Field Model. In **Goal Tracking**, select a Sensor Group, create one, or rename the selected group. Saving a group updates the Project immediately. Select **Save Changes** to keep the group with this Scenario.

Use **Place Goal Sensors in Scene** to open the Project in another tab. Add one movable-ball entry counter at each goal through **Scenarios → Field and Goal Tracking**, then select **Refresh Goal Setup** in Admin. The card lists the eligible sensors from the Scenario’s ThreeD module and shows each saved kicking Simulation’s observations.

Under **Simulation Goal Observations**, open a Character’s **Edit Simulation** link. In **Target Sensors**, add an observation for the Scenario’s Sensor Group. Use **Select both goal counters** when the group has exactly two eligible counters. For a larger group, clear **All Sensors in this group** and select exactly two Goal Sensors. Save the Simulation and select **Refresh Goal Setup** in Admin. Newly added Simulations appear in the check after you save the Scenario. In the Scene, use **Watch Live Counts** to monitor the group while testing.

### Run Simulations together in a Scenario

In **Admin → ThreeD → Scenarios**, focus or select the **?** beside the title for a reminder about the order in which saved Simulations run. Scenarios and Simulation Results both let you show 25, 50 or 100 records per page.

In the Scenario editor, select **Run with previous Simulation** on a row to join the group above it. Each group runs in order, and the next group starts after all its members finish. Simultaneous execution in the 3D Scene supports Run to target and Kick ball with a different Character per Simulation. Multiple Characters can target the same ball, whose live position changes as kicks land.

In a Kick Simulation, set **Target Handoff** to **At Target Contact** to let the next Character kick as soon as the physics engine confirms the first hit and the next Character has reached striking range. Choose **After Kick Animation** to wait through the current Character’s follow-through. The Scenario’s **Target Handoff** setting overrides its members, or you can choose **Use Simulation Settings**. The setting also appears when drafting a Scenario in the Scene. In a Scenario with up to six distinct Characters running to and kicking the same target, **At Target Contact** starts the next group’s approach as soon as the preceding group has made contact, while the kicking Characters finish their animations.

Use **Duplicate saved Scenario** from the Admin Scenarios list, the Edit Scenario header, or beside the saved Scenario's name in the Project overlay. Enter a name and select **Create copy**. The new record uses the original Project, ThreeD module, guide, and ordered Simulation groups. From the Project overlay, select **Open copy in Scene** or **Edit copy in Admin**. Edit the copy to change which members run together.
