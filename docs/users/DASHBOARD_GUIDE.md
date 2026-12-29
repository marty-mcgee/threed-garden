# Dashboard Guide

Dashboard helps you find available Projects and open their workspaces. **Learn ThreeD** at `/learn` offers guided tasks; [Getting Started](GETTING_STARTED.md) covers your first Project.

Select a Project image or name to open it. Use **Filters** for additional search controls and recent shortcuts. Guides and App Shortcuts appear beside Projects on desktop and below them on narrow screens.

Every Project card has the same preview size. A folder marks a missing or unavailable image. Owners can update **Featured Image** in **Admin > Projects > Edit > Setup > Edit Featured Image**.

For a Project you own, open **Admin > Projects > Edit > Management** to manage organization, reviews, comments, version history, copies and templates.

### Capture a Featured Image

1. Open a Project you own and choose **Design View**. Arrange the toolbar, sidebar, Scene, plan and visible overlays. A wide workspace makes the best use of the 16:9 frame.
2. Choose **Tools > Capture Featured Image**. The App creates a 1280 by 720 preview locally without screen sharing. Narrow or extra-wide views use a softened background to preserve the full visible workspace. Check the preview for missing images and private details. Cancel to keep the existing image.
3. Choose **Save Featured Image** to upload the preview and update the Dashboard card. Use **Save Project** separately for Scene edits.

Anyone with the uploaded image URL can see it, including when the Project is private. Replacing an image does not revoke its previous URL.

## Navigate the App

Use **Dashboard**, **Admin** or **Learn** in the Header to switch workspaces. The active mode turns green. On screens narrower than 420px, the same controls show icons only. Sign In and Sign Up highlight Admin. Access still depends on your account.

Open the Account menu at the far right to switch themes, view Plans or sign in. When signed in, choose **My Account** or **Sign Out** here.

![Mobile Header with the guest Account menu open, showing Plans, Use Light Theme and Sign In](screenshots/account-menu-mobile.png)

The Footer links to **Plans + Pricing**, **ThreeD**, **Multimedia**, **Traffic** and **Learn**. The current destination has an underline. In a Scene, scroll below the workspace to reach it. For the source repository, open **Learn ? ThreeD resources ? View source on GitHub**.

![Mobile Footer with Plans and ThreeD above Multimedia, Traffic and Learn](screenshots/footer-links-mobile.png)

## Filter the Traffic map

Open **Traffic** in the Footer. Use the eye buttons below **Traffic Dashboard** to show or hide individual sources. Tab moves between sources. Press Enter or Space to toggle the focused source. The numbers reflect the loaded reports and can change.

![Traffic Dashboard with separate visibility buttons for CHP Incidents, CHP Historical, Caltrans, CalFire and Bay Area 511](screenshots/traffic-filter-toolbar.png)

## My Account and plans

Open **My Account** to see your saved work and subscription status. **Plans and Subscription** opens the current offers. The older Dashboard pricing address also opens this comparison. When a previous price is no longer offered, check the subscription summary for your current plan.

Use **Manage Billing in Stripe** when available to review the options enabled for your customer account. Check the effective date and amount before confirming changes. **Billing Reports** shows App usage. A temporary status error leaves your saved work available. If checkout is interrupted, check your status before retrying.

If a price is outside the signup catalog, check your existing terms before switching. That price may no longer be available if you change back. **Review Plan Change** opens Stripe for eligible subscriptions. Review the effective date, credits and amount due before confirming. **Review Billing Options** opens My Account when a direct change is unavailable.

If confirmation is pending or checkout status is temporarily unavailable, choose **Recheck checkout status** on the return page. This keeps your billing interval and checks the same session without starting another checkout. A completed checkout and an active subscription can appear at different times. Check **My Account** before trying another purchase.

**Suggested workflows** are examples. When confirmed benefits are available, compare the current plan or trial with the paid offer. An unspecified limit is unknown. Switching plans leaves access to saved Projects and recovery available.

### Reuse a saved Project or Design assembly

On a Project you own, choose **Management > Project actions > Use as template**, enter a new name and select **Create private Project**. The App copies the latest saved content. Save your edits first if you want them included. Check the copied location, description and estimate before sharing. The original Project and its collaborators stay unchanged. If the response is lost, use **Retry creation** without closing the editor.

To reuse part of a Design, select a native object or use **Select Objects** for several. Leave placed Models out of the selection. Choose **Export assembly** and review the counts. A wall or roof includes its openings. Selecting just an opening includes its host without the other openings.

In the destination Design, choose **Import JSON**, select the assembly file and keep **Merge architectural content**. The assembly keeps its coordinates in metres and adds new Levels and object IDs. Check placement, use **Undo** if needed and choose **Save Project** to keep changes.

### Inspect and recover a Project version

Open **Management > Project history** on a Project you own. Each complete **Save Project** records a version. The newest six appear first. Use **Older versions** and **Newer versions** to move through history. The outline uses visible walls, surfaces, roofs and stairs from the saved Design. Hidden Levels stay out of the outline. A version can still be recovered when no preview is available.

Choose **Inspect version** to check object counts and whether the version includes an estimate or Terrain. **Export Design JSON** downloads the editable architecture, including hidden Levels. This file excludes the rest of the Project. Keep it private.

Choose **Recover as new Project**, give the copy a name and confirm. The original and later saves remain in place. The copy uses the selected Design, workspace, placements, Groups, Terrain and estimate with current Project settings, assignments and linked assets. Check these dependencies before sharing. If the source has changed, reopen history and inspect it again. Missing assets or changed units may prevent recovery. If the response was lost, retry without closing the editor.

### Discuss a Project

![Blank Project comment editor showing who can read comments and the Post comment button](../../public/learn/workflows/project-comment-audience.png)

*Dashboard on localhost with Test, December 28, 2026, v0.51.x development build. Project comments are excluded from client reviews.*

Open **Project comments** in Management as an owner or use the comments icon on a shared Dashboard card. Owners, contributors and editors can see the discussion. A public link or a client review invitation does not grant access. Keep private client details out of comments.

Check the version shown above the text box, then choose **Post comment**. Comments made before the first version are labeled **Project discussion**. If a new version arrives while you type, review your draft before selecting **Use latest version for draft**. A comment stays attached to the version you posted it against.

The unread count covers other people's comments. **Mark displayed read** updates your own status for the current page only. Choose **Older comments** for earlier pages. Closing the discussion keeps your draft until you leave the page.

### Organize your Projects

Open **Admin > Projects > Edit > Management** on a Project you own. Under **Organize**, choose a favorite, collection, client, status or up to 12 comma-separated tags. Choose **Save Changes** to save these with your other Project edits. These details stay private to your account. They do not change the Scene or grant access.

Search by client, collection, status or tag as well as Project name. The organization filter includes **Favorites**, **Archived**, statuses and collections. Choose **Load More Projects** for older work.

Choose **All clients** to open the client portfolio filter. Select an exact client name or **Unassigned** to see only your own matching Projects. Counts include archived Projects among the cards you have loaded. Choose **Archived** to see those separately. Use **Clear Filters** to return to the active list. If organization data is unavailable, **Retry organization** restores Resume after a successful lookup.

If another tab saves first, compare the saved details with your draft in Admin. **Discard draft and use saved** loads the newer organization details without writing. **Keep editing my draft** lets you incorporate changes before choosing **Save Changes**.

Check **Archived** and save to remove a Project from Active Projects and Resume. Existing permissions, links and files stay intact. To restore it, choose **Archived**, clear the checkbox, save and choose **Clear Filters**. If organization is unavailable, retry before relying on the active list.

Open **Client reviews** in Management to check responses or revoke a link, even after removing a revision from the estimate. See [Share a saved proposal](materials-estimates/README.md#share-a-saved-proposal).

### Recover work from a Project copy

Choose **Project copies** on a Project you own. **Copied from** shows its source when available. **Direct copies** lists the active copies made from this Project, newest first. Choose **View related copies** to follow another branch.

Use **Open Project** to inspect a version. To continue from that version without changing it, choose **Save As in Scene**, wait for the workspace to load, review the new name and choose **Create and open copy**. Cancel to leave the source open. The link alone creates nothing.

Each copy can be edited independently. This history follows Save As relationships. It cannot undo edits already saved over the same Project. Estimate revisions preserve estimate details separately and cannot restore a Scene.

### Review storage

**My Account** shows the combined recorded size of your Model Files. An incomplete total means some Files lack a usable size. A temporary lookup failure shows an unavailable message. Neither case gives a reliable remaining capacity. The account summary keeps storage and subscription status separate so you can still review one when the other is unavailable.

Open **My Account → Review storage** to see recorded Model File sizes by type. **Review largest Model Files** lists up to ten Files with positive recorded sizes on Models you own. Follow a File link to review it. Check the Model's dependencies before making changes. Removing a placement leaves the underlying File in place.

Under **Billing Reports → Projects**, each owned File counts once per Project with a direct Model assignment to an active ThreeD Module. Two Projects that use the same Model can each show its size. The account total counts the File once and includes unassigned Files. Missing or negative sizes appear as unknown. These figures describe recorded File sizes and do not establish billable usage or remaining capacity.

## Open or create a Project

If names match, compare the Project number on the recent link with the number on the full card. **Owned by you** and **Shared with you** distinguish your own Projects from shared work.

At `/dashboard`, use **Create Project** to start from a template, or open an existing Project. **Filters > Recent Projects** shows up to three Projects you own in order of last update. When a Project has no recorded update, Dashboard uses its creation date and labels it **Created**. Choose **Resume** to open the first Project. **Clear Filters** restores the shortcuts. Shared and public Projects keep their creation-date order.

During Project creation, expand **Project usage and plans** to compare offers in a separate tab. The count includes Projects you own and excludes shared work owned by others. Use **Review owned Projects** or **Review storage** to check usage. Keep the creation tab open while reviewing plans or completing checkout. Return to it to finish your draft. Closing or refreshing the creation tab can discard unsaved fields.

Your Project cards show the last recorded update when available. Choose **My Projects with direct collaborators** to filter loaded Projects by active contributor or editor grants made specifically for that Project. Pending invitations, Support Views, blocked accounts and account-wide permissions are excluded. Use **Clear Filters** to return to the full list.

**What would you like to do?** suggests a template and first step. Home Design, Construction Estimate and FarmBot Installation open in Design. Garden Planning and Interactive Experience open in 3D. Start from Scratch selects a Blank Project. You can choose a different template before creating. No sample geometry or device commands are added by these choices.

Choose **Use sample name and description** while both fields are empty to try a brief you can edit. For example, Construction Estimate suggests a 12 m² studio floor. Review the text and visibility before creating the Project. Changing your starting point leaves any entered text in place.

In your own Project, open **Search workspace → First Project checklist**. Check each step manually and choose **Return to Project** to continue working. Reopen the checklist to resume or choose **Restart checklist** to practice again. Changing the checklist topic clears the checkmarks. They are temporary and do not confirm a successful save.

The ThreeD workspace is `/dashboard/scene`. Use **Select Project** when no Project is open, or the current Project name to open its menu. That menu includes **Choose Project**, **New Project**, **Save ThreeD Project**, **Project Assets**, **Project Tour** and **Project Settings & Admin**.

Sign in and create your own Project to edit and save. Other people's public Projects are for authorized exploration. Private records and assets retain their ownership checks.

## Find your way around

![Design combines Scene and editable plan; 3D shows the Scene; 2D shows a map; Combined shows Scene and map.](../../public/learn/illustrations/view-modes.svg)

*Conceptual illustration: Design contains the editable plan. The 2D surface is the geographic map.*

| Control | Purpose |
| --- | --- |
| **3D, Design, 2D, Combined** | Switch views of the same Project. Design includes the editable architectural plan; 2D is the geographic Map. |
| **Assets** | Open Project Assets to select instances already in this Project. |
| **Add** | Place Shapes, Models, Characters, FarmBots, Beds or Plantings using their available workflows. In 2D-only mode, use **Add Model** for Map placement. |
| **Tools → Project Tour** | Review initial Project guidance. |
| **Tools → Scenarios / Simulations** | Open plan guidance or supported Action runs. |
| **Scene** | Adjust Scene presentation, Ground Map, camera and Layers. |
| **Weather** | View the Project's Weather overlay. |
| **Save** | Save the complete supported ThreeD Project snapshot. |

Open **Scene > Scene Setup** to see the ground surface and its dimensions. For procedural ground, choose **Manual** to enter a side length and elevation in Project units. Drag the Scene Setup title or focus it and use the arrow keys to move the panel. Use **Save Project** at the bottom to retain the settings and panel position. The same panel contains Ground Map, Lighting and Environment Model. **Choose Environment Model** opens the Model Library.

Hover or focus an icon to read its tooltip. An active placement or repositioning operation appears in the header. Use its X button to cancel the operation.

Modules must be enabled for the Project, and assets must meet their module's activity, assignment and access requirements. An Active Library record does not appear in every Project automatically.

<a id="threed-design-beta"></a>

## Draw and edit in Design

![Connected walls become a finished floor and an open 3D room with a window.](../../public/learn/illustrations/draw-room.svg)

*Conceptual illustration: Draw architecture in Design and inspect the same room in the Scene.*

1. Open your Project and choose **Design**. Project Assets and Design Properties occupy the left side; the Scene is above the plan on the right. Drag the horizontal divider to resize the rows.
2. Use the tools at the **upper-right inside the 2D canvas**. **Wall** places connected wall segments; **Floor** completes a polygon after at least three corners. Finish Floor, Enter or the first corner finishes it; Escape cancels the draft.
3. Place **Door** or **Window** on a wall with enough space. **Roof** supports Flat, Shed and Gable forms; **Skylight** and **Roof Cutout** place supported openings on a host roof.
4. Right-click an architectural object in either canvas and choose **Open DetailsCard**, or select it under **Project Assets → Architecture**. Edit its supported fields in the card. In Design, you can also select it and edit its fields in **Design Properties**.
5. Choose **Design settings → Project measurement units**. Imperial uses inch inputs and foot rulers; Metric uses centimetre inputs and metre rulers. Rotation uses degrees. Changing units does not resize objects.
6. Use **Undo** or **Redo** to review an edit, then **Save ThreeD Project**.

Named levels control architectural elevation and visibility. Position, dimensions, rotation and flips appear only where supported; invalid host/opening changes are rejected together. Architecture remains part of the Project, with no separate Design Save.

With Wall selected, drag from the start to the endpoint or click the two endpoints. With Select active, drag blank plan space to pan. Pan, Alt-drag and middle-drag also work over objects; wheel zoom follows the pointer. **Fit Plan**, **Zoom to Selection** and **Reset View** help recover your view. See [ThreeD controls](THREED_CONTROLS.md#2d-design-tools-and-navigation) for shortcuts.

## Place and inspect Models

![One reusable House Model supplies two Project instances with independent placements.](../../public/learn/illustrations/add-model.svg)

*Conceptual illustration: The Library holds reusable Models; Project Assets holds placed instances.*

Choose **Add → Models** to open the **ThreeD Model Library**. Filter by collection, readiness or name. **Inspect** opens a preview; **Place** adds an instance to the Project. Follow its placement controls, or use **Place at Coordinates** when available.

Use **Project Assets** to select an existing instance. Its **DetailsCard** offers the supported placement, object/environment, collision, Sensor and Model information controls. Help icons explain each section. Native architectural objects use **Design Properties** instead.

**No collection** and **No thumbnail** describe Library metadata, not missing Scene objects. **Ready** means required setup records are present; actual file loading and the preview still determine whether geometry and materials display. OBJ materials can use solid colors from an MTL file without image Texture assignments.

Manage reusable Model Files, required dependencies, Materials and preview images in Admin. Model **Top View Image** provides the plan representation; a Library thumbnail serves a different purpose. See the [Admin guide](ADMIN_GUIDE.md) and [Model administration details](../developers/THREED_MODEL_ADMIN.md#model-editor-layout).

## Save and reopen

![Make a change, save the Project, wait for confirmation, then reopen and inspect the change.](../../public/learn/illustrations/save-reopen.svg)

*Conceptual illustration: Explicit Save and reopen make a useful first verification.*

Choose **Save ThreeD Project** in the Project menu or the Save icon at the right of the toolbar. A green ring and yellow dot indicate unsaved workspace changes. Wait for **ThreeD Project saved** before leaving.

Save retains supported Scene content, architecture and workspace preferences together. If the blue notice says there are newer edits, save again to include them. Choose **Cancel** in the leave prompt to stay in the Scene. Finish a pending save before switching Projects.

If confirmation is missing, keep the current tab open. Reconnect if needed and open the saved Project in another tab to compare it with the draft. If your session expired, sign in with the same account in another tab. If a newer revision exists, preserve your changes before reloading. The App does not automatically repeat the write.

If saving fails, keep the page open and read the error before retrying. Reopen the same Project and inspect your change: a saved architectural object should remain editable. Architectural Export JSON can preserve that part of your work, but is not a complete Project backup.

## Import or export architectural content

![Architectural JSON passes through import review with Merge or Replace architecture choices before Project Save.](../../public/learn/illustrations/design-json.svg)

*Conceptual illustration: Review the import scope. Architectural JSON is not a complete Project backup.*

**Export JSON** downloads supported editable architecture. **Import JSON** opens a dialog that validates the file before changing the Project:

1. Select the Design JSON or supported legacy plan.
2. Choose **Merge architectural content** or **Replace architectural content only**.
3. Review converted counts, validation messages and any omitted content. If shown, acknowledge **Import supported architecture only**.
4. Select **Import**, inspect the result and **Save ThreeD Project**.

Merge adds architecture with fresh IDs; replacement changes architecture only and retains unrelated Models and Scene content. Cancel and invalid files leave existing content unchanged. Import is undoable.

A legacy plan import does not restore catalog Models, their assets or every old drawing feature. Review its omission list rather than assuming a full conversion. See [Design storage and import details](../developers/THREED_DESIGNS.md) and [architecture capability boundaries](../plans/design-architecture-capabilities.md).

## Characters, Scenarios and Simulations

Movable Characters expose **Take Control** and **Release Control** in their DetailsCard. Use the [Character controls](THREED_CONTROLS.md#characters) guide for movement, compatible Animation assignments and supported target interactions.

Use **Tools → Scenarios → Open Scenario** to display plan guidance. To run supported Actions and collect Results, open **Tools → Simulations**, choose a saved definition, and use **Run Simulation**. A Simulation can run without a Scenario.

The current Scene runner supports Run to target ball and Kick ball with one Character and one ball. Owner runs save Results; public visitor runs remain local. **Retry result save** saves the same attempt without rerunning Actions. Read the [Scenario guide](../help/threed-scenarios.md) and [Simulation guide](../help/threed-simulations.md) before preparing a run.

## Ground Maps and FarmBots

Use **Environment → Ground Map · Edit settings** to upload and align a flat reference image, then Save Project. It does not generate terrain or buildings. [Ground Map instructions](THREED_GROUND_MAPS.md) explain image limits, alignment and attribution.

An assigned FarmBot's DetailsCard can display **Live FarmBot State**, including connection state, observation times and device position when available. FarmBot target actions animate a Character only. These views do not operate physical equipment or publish commands.

## Other Dashboard modules

**Multimedia** at `/dashboard/multimedia` combines eligible public Albums, Tracks and playback. Available Media, Links and Lyrics follow their saved relationships and visibility. Manage your records in **Admin → Multimedia**.

**Traffic** at `/dashboard/traffic` combines a map and list. Source controls show or hide provider records. Selecting a list record focuses its marker; selecting a marker reveals its list record. Providers load independently, so one unavailable source does not hide the others.

## When something is missing

- **Recent Projects disappeared.** Open **Filters**, clear the filters and confirm you are signed in to the account that owns the Project. Search covers loaded Projects. Choose **Load More Projects** if needed.
- **A previous layout is missing.** Visit **Project copies** and check the source and direct copies. An estimate revision cannot restore geometry.
- **A plan change is unavailable.** Open My Account to check payment status and billing options. Before switching to a lower-priced plan, check the effective date, the next invoice and whether you could return to your previous rate.
- **A preview shows unexpected details.** Close the preview, check material names and the contents of each image, then open a new preview. The full PDF includes report details independently of preview choices.

- **An object:** clear Project Assets search, check its module/assignment and activity, then inspect Layers. For architecture, check the active level and use Locate or Fit Plan.
- **A Model's appearance:** inspect loading errors and Required files in Admin; placing another copy does not repair a missing dependency.
- **A Character Action:** check the active Action Slot, assignment, compatible rig and loaded clip; Take Control does not assign animations.
- **A Simulation:** save an active supported definition with valid Project participants, then Refresh Simulations.
- **Permission to save:** confirm you are signed in and own the Project.

Release history and verification evidence belong in [release records](../releases/README.md). The previous Dashboard guide is preserved in [documentation history](../releases/history/2026-10-27/README.md).
