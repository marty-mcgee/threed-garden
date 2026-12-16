# Admin Guide

In **Admin → Projects**, search by name, description or ID and filter by activity or visibility. Each row shows active ThreeD, Multimedia and Traffic assignments. Use its actions to edit, duplicate the saved Project, open its Scene or confirm deletion. To include unsaved Scene edits in a copy, use **Save As: New Version** in the Scene.

New Projects start with **Simulations Panel** off in **Scene Appearance**. Enable it in Setup to open the overlay automatically, or open it in the Scene from **Tools → Simulations**.

In Models, Characters and Terrains, the list row offers a Duplicate icon beside Edit. The saved record’s editor also offers a labeled Duplicate action in the workspace header.

In Model Textures, choose **Duplicate** beside Rename and enter a name. Uploaded Textures get their own file and retain their Album associations. Legacy or external files must first be uploaded to the Texture library. This action requires the [Texture duplication migration](../releases/sql/threed-texture-duplication.sql).

In a Project you can edit, open **Add > Models** and select a public Library Model to find **Duplicate Model**. In **Add > Characters** and the New Project Tour, public Character templates offer **Duplicate**. Name the copy, choose **Create Copy**, then choose **Place Copy** to position it in the Scene. The copy belongs to the signed-in User. Public Character templates come from visible, active Characters whose publisher also owns the linked public Library Model. The Character copy uses that Model and its animation mappings.

In a standalone Model, Character or Terrain editor, choose **Duplicate saved Model**, **Duplicate saved Character** or **Duplicate saved Terrain**. Give the copy a name, choose **Create copy**, then open its editor in a new tab. Save any edits you want included before duplicating. A Terrain copy begins at revision 1 using its latest saved surface.

Use Admin at `/admin` to manage your Projects and reusable content. Users can sign in at `/auth/sign-in` or register at `/auth/sign-up`. New accounts start with the **User** role, including public signups and accounts created by a Super Admin through **Add User**. Managing Users and global Module appearance requires an active, non-deleted **Super Admin** account with a verified email.

## Find your workspace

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

Choose **Reorder** after searching or sorting by another heading to return to the first page in saved order. Both Plantings must be visible on the same page for a move. A larger page size can bring them together. The order belongs to your standalone Plantings list. Project Setup keeps its Planting ID view.

## Manage Learn guides

For shared learning content, open **Learn > All Guides**. **Import Starter Guides** adds the fourteen existing ThreeD Learn guides as editable records, skipping any matching slugs already present. **Add Guide** starts an unpublished draft. Edit the Markdown, review its preview, then Save; a guide appears publicly only when Active, Published and Public are enabled. If a slug is already in use, choose a different slug and save again. If another editor saved a newer revision, reload the current Guide and reconcile your draft. The [Learn setup and authoring guide](../developers/THREED_LEARN.md) covers the database prerequisite and full workflow.

## Create and configure a Project

1. Choose **Projects > Add Project** at `/admin/projects/new`.
2. In **Setup**, enter **Project Name**, optionally add a Description and featured image, and review Public, Active and measurement units. In the same form, choose workspace and camera modes, appearance, lighting, ground settings and layers. You can also enter two coordinate calibration points and set Project meta tags. Under **Project Modules**, switch on ThreeD Module, Multimedia Module, or Traffic Module, then choose **Create Project**. The selected Modules are created and linked as part of the save. ThreeD Module is on by default. Turn all three switches off to start with an empty Project.
3. On the saved Project, open **Modules and assets** to review the installed Modules or add more.
4. Use **Manage Assigned Assets** to choose the specific assets for that Module. An asset being Active does not assign it to your Project.
5. Use **Open Project Scene** to work in the Dashboard. Choose **Save ThreeD Project** in the Project menu, or the toolbar Save icon, to retain its content and workspace, then reopen it to check your work.

Existing Project **Setup** changes use **Save Changes**; **Reset changes** restores the loaded values. **Reload configuration** reads the saved configuration and asks before discarding a changed draft. Module/asset controls have their own explicit operations; review their results before leaving.

**ThreeD > Designs** at `/admin/threed/designs` summarizes architecture in your Projects. Drawing walls, floors, roofs and openings takes place in the Project Scene's Design workspace and uses Project Save. It does not create a separate reusable Model. Continue with the [Dashboard guide](DASHBOARD_GUIDE.md) for Scene editing.

### Accept Project invitations

Open **Projects → Project Invitations** at `/admin/projects/invitations`. **Received Invitations** shows the sender of each invitation to your verified email. Choose **Accept Invitation** to open the shared Project or its read-only Support View. Accepted Contributor and Editor invitations stay in **Received Invitations** while you have a Project grant, with an **Open Project** link. **Sent Invitations** shows invitation history for Projects you own, including accepted, expired and cancelled requests. Choose **Manage Invitations** to open the Project’s **Share Project** page in Admin and copy or cancel a pending invitation, or manage existing access. Dashboard and Scene shortcuts open these Admin pages. Earlier Dashboard links redirect there.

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

**Add User** becomes available for account creation when registration reopens. You can continue to edit existing accounts during the pause.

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

In the Scenario editor, select **Run with previous Simulation** on a row to join the group above it. Each group runs in order, and the next group starts after all its members finish. Simultaneous execution in the 3D Scene supports Run to target and Kick ball with a different Character per Simulation. Multiple Characters can target the same ball, whose live position changes as kicks land.

In a Kick Simulation, set **Target Handoff** to **At Target Contact** to let the next Character kick as soon as the physics engine confirms the first hit and the next Character has reached striking range. Choose **After Kick Animation** to wait through the current Character’s follow-through. The Scenario’s **Target Handoff** setting overrides its members, or you can choose **Use Simulation Settings**. The setting also appears when drafting a Scenario in the Scene. In a Scenario with up to six distinct Characters running to and kicking the same target, **At Target Contact** starts the next group’s approach as soon as the preceding group has made contact, while the kicking Characters finish their animations.

Use **Duplicate saved Scenario** from the Admin Scenarios list, the Edit Scenario header, or beside the saved Scenario's name in the Project overlay. Enter a name and select **Create copy**. The new record uses the original Project, ThreeD module, guide, and ordered Simulation groups. From the Project overlay, select **Open copy in Scene** or **Edit copy in Admin**. Edit the copy to change which members run together.
