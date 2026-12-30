# ThreeD Controls

Open `/dashboard/scene`, choose a Project, and select a ThreeD marker to open its **DetailsCard**. Sign in and own the Project to edit and save its content. For a first session, start with [Getting Started](GETTING_STARTED.md).

**Select a Project** supports search, asset filters and paging. Under **Add**, switch between grid and list in the asset libraries. Personal identifies your records. Public Library identifies shared records. A public Character from another account needs a copy before placement. For Plants, expand **Browse Plants**, compare the linked Model and preview maturity. Placement uses spacing in inches and creates a separate Planting at each position.

Select a Planting to review its Bed, position, harvest dates and local Plant Growth Scenario in the DetailsCard. Preview days run from sowing. Other Simulation panels show the ordered Actions, progress and reported Sensor readings. Admin retains the saved Results. Growth previews stay local.

For Walls, Roofs and indoor Floors, use **Appearance → Side finishes** to compare sides. Select paint, a built-in material or an available texture and inspect the sample. The Scene shows the lighting and shadows. Undo restores a draft edit. Save Project keeps the changes.

In the Design toolbar, choose **Show Dimensions** beside the object Labels toggle to display measurements in Project units. The top and left dimension lines mark spans between visible Wall endpoints and Floor corners. An outer line gives the total when there are intermediate points. When a Wall and an outer line measure the same span, the visible outer line takes priority. If either dimension is already visible, the plan omits the repeated Floor size. Equal lengths at different positions can still appear. Door and Window labels stay with their dimensions. The plan hides labels that cannot fit clear of other labels or controls. Zoom in or pan to make more room. Use Fit Plan to bring the drawing back into the grid. In Design, a new Wall or Floor outside the camera view brings the visible architecture into view. For an existing room, choose **Tools → Project Tour → Home Design → Frame Design** to see it from above. This moves the camera and leaves the room in place. Imperial spans round to whole inches. Metric spans of at least one metre show up to two decimal places. Shorter spans show whole centimetres. Use the numeric fields in Design Properties to check exact values.

![The ruler button beside Labels in the Design toolbar with the Show Dimensions tooltip visible.](screenshots/design-show-dimensions.png)

*Show Dimensions in the public Inglenook Project on localhost during v0.53.x development. On a phone, swipe the toolbar sideways to reach the ruler.*

### Draw a connected room

Open **Tools > Project Tour > Walkthrough Library**. Choose **Home Design** for the first room, then **Connected Rooms** to extend it. New Home Design Projects start in the first guide. Choose a numbered hint to locate its control. On a phone, expand the Tour again after locating a tool. **Hide Pointers** keeps the instructions visible. **Next Step** moves through instructions. Check the boxes for visual checks you made yourself. The Library also recognizes existing work. Use **Save ThreeD Project** to keep the selected guide, steps, confirmations, open state and pointer visibility. The 3D Scene guide follows actual Scene readiness.

**Custom Walkthroughs** opens the [shared editor](ADMIN_GUIDE.md#project-walkthroughs). Custom guides use ordered hints and start at the first step when reopened.

![Walkthrough Library showing all eight learning objectives and progress for a sample Project.](screenshots/project-tour-library.png)

![Home Design Step 1 with numbered hints for Design Mode, Project Measurement Units and Wall.](screenshots/connected-rooms-project-tour.png)

*Captured on localhost with a sample Project and simulated sign-in.*

1. Open **Design settings** and choose **Project Measurement Units**. Metric editing fields use centimetres. Changing units leaves the geometry in place. The default six-inch grid can land near a target length. For example, 13 ft by 10 ft displays as 3.96 m by 3.05 m.
2. Choose **Wall** with **Connect Wall Endpoints** enabled. Tap the four corners in order and return to the first corner. Each completed Wall starts the next segment. Switch to **Select** or press Escape to stop drawing. Completed Walls stay in place.
3. To create a precise rectangle, select a Wall under **Project Assets → Architecture**. Check the Corner X and Z fields in DetailsCard. Moving a shared corner moves both adjoining Walls. Changing Length alone resizes a Wall about its midpoint. Use Undo and Redo to review a correction.
4. For a 4 m by 3 m example, use two X coordinates 400 cm apart and two Z coordinates 300 cm apart. Match both ends of each opposite Wall to those coordinates. The centerline rectangle covers 12 square metres. Usable interior space depends on Wall thickness.
5. Choose **Floor** with **Connect Floor Corners** enabled. Trace the four existing corners and tap the first corner again to finish. For a Floor you want to edit independently, turn off **Connect Floor Corners** before tracing.
6. Choose **Door** and tap near the center of a short Wall. Choose **Window** and tap a long Wall away from corners. If placement fails, switch to **Select**, then retry on a clear span. Inspect the openings in **3D View** and return to **ThreeD Design View**.
7. Use **Save ThreeD Project** and wait for confirmation. Reopen the same Project number from Dashboard. Check all four Walls, one Floor, the Door and the Window under **Project Assets → Architecture**.

### Add a second room

Start with the saved 4 m by 3 m room. Use the short Wall opposite the Door as the partition. Keep the existing Wall in place.

1. Choose **Wall** with **Connect Wall Endpoints** on. Start at one end of the partition. Draw 2 m outward, 3 m parallel to the partition, then return to its other endpoint. Choose **Select** to stop. You should have seven Walls in total.
2. Turn on **Show Dimensions**. If the depths differ slightly, check both outside corners in **Project Assets → Architecture**. For a vertical partition, set both new X coordinates 200 cm beyond it and match each Z coordinate to the corresponding existing corner. For a horizontal partition, reverse X and Z.
3. Choose **Floor** with **Connect Floor Corners** on. Trace the four corners of the new room and close the outline. Select each Floor separately. The two traced areas should be 12 and 6 square metres.
4. Choose **Door** and tap near the middle of the partition. Inspect the passage from each room in **3D View**. Moving a shared corner affects both Floors and all three adjoining Walls. Use **Undo** to reverse a test move.
5. Choose **Save ThreeD Project**. Wait for confirmation, reopen the same Project number and check for seven Walls, two Floors, two Doors and one Window.

[![Phone view of adjoining 2 m and 4 m rooms with one shared 3 m depth and a doorway through the partition.](screenshots/design-connected-rooms.png)](screenshots/design-connected-rooms.png)

*ThreeD Design and 3D views captured with an isolated sample Project. Select the image for full size.*

To match one Design object's finish to another, select the object and click the **Color** swatch under **Appearance** in Design Properties or its DetailsCard. Choose a swatch under **Colors in this Design**, or create a shade with the spectrum, sliders, or six-digit hex field. **Current** and **New** preview the change. **Apply color** updates the selected object in one Undo step. **Save Project** keeps the finish.

**Save color** adds a favorite for your account across Projects in this browser. Choose a saved swatch to reuse it, or select it and click **Remove saved color** to remove it from the palette. You can save a swatch and then **Cancel** to keep the object's original color. Appearance also offers saved Textures, 3D Scene transparency, and **Reset appearance** to restore the native material. Cutouts have a 2D appearance and remain holes in 3D.

In the 3D Scene, Walls start with horizontal siding, Roofs with staggered shingles, Decks with wood planks, and Patios with paving stones. The planks and rows of stones run parallel to the first edge you draw. **Color** tints the finish. To use another finish, select it under **Appearance → Texture**. Select **Default** there to restore the built-in pattern and keep the object's chosen color and transparency.

In the Scene menu, **Show Design Transparency** enables the transparency slider for the 3D Scene. **Save Project** keeps both the switch and the percentage. Clear **Scene Default** in Appearance to enter an object transparency from 0 to 100. Check it again to inherit the Scene setting. An explicit object transparency takes precedence over the Scene percentage, including 0% (opaque). An explicit object color takes precedence over its type color. Reset appearance restores the defaults.

If the Scene shows **Project Unavailable**, check the Project link. If you were invited to a private Project, sign in with the invited email and open [Project Invitations](/admin/projects/invitations). Temporary Support opens from its own Support View link.

## Find Project Assets in Design

Open **Design** and look for **Project Assets** beside the workspace. On narrow screens, scroll below the canvas. The divider separates the heading from the search and category controls. Search by name or type, or expand a category to inspect placed items. Use the chevron beside the heading to collapse or reopen the panel.

![Docked Project Assets in Inglenook Home Design showing the heading, search field, category selector and asset groups](screenshots/design-project-assets.png)

*Project 20 in Design view, December 28, 2026. Available groups and counts vary by Project.*

## Dashboard workspace header

![Design combines Scene and editable plan; 3D shows the Scene; 2D shows a map; Combined shows Scene and map.](../../public/learn/illustrations/view-modes.svg)

*Conceptual illustration: Design contains the editable plan. The 2D surface is the geographic map.*

- Select the Project name to view status, save the complete Project, change Projects, or open its Admin page.
- Use the view buttons in their displayed order: **Design, 3D, 2D, Combined**. Design contains the editable architectural plan; 2D is the geographic Map.
- In **Tools → Project Tour**, start with **Flat Grass**, **Flat Soil**, or a **Terrain**. **Flat Garden** is 24 m square and level. **Gentle Meadow** is 32 m square with low relief. Use **Browse Environment Models** for imported maps. The next step opens the Model Library with **All Models** selected. Choose **Starter Objects** in the **Model Category** dropdown for a lightweight first Model. This category shows ready, public Library Models assigned to an active **Starter Objects** Model Category owned by a verified Super Admin. Use [Model Categories](/admin/threed/model-categories) to manage the category (slug `starter-objects`) and the Model editor to assign Models. The approved starter Model is **Synty: Prop Watering Can 01**. To place a full-size building, select **All Models** under **Model Category**.
- The Project Tour frames the full Model you just placed once the Scene has loaded it. Use **Frame Placed Model** during **Add a Character** to return to that view. In **Review Your Scene**, use **Frame Scene** to bring the starter ground and placed assets into view, then select **Save Project**. The Review card shows Save progress and any error. Taking control of the Character is optional. In Design view, **Fit Plan** and **Zoom to Selection** include placed Characters. **Watch Project Walkthroughs** opens the Inglenook and Soccer demos in a new tab.
- Open **Scene → Scene Setup** for **Scene Appearance**. The panel starts with the same sections as [Admin Advanced → Scene Appearance](ADMIN_GUIDE.md#review-scene-appearance). Scroll past **Scene Visibility** for Terrain colors, Grass materials, Measurements, Ground Map and Environment Model.
- Open a Project with `&view=2d` in its Scene URL to use the map without starting the 3D renderer. Once you switch to a 3D-capable view, ThreeD retains the renderer for later view switches in that Project.
- **ThreeD Default** starts with a blue sky, a wooded horizon and reflections in default Design window glass. For a solid backdrop, turn off **Scene → Natural sky (session only)**. **Environment lighting on materials** adjusts the reflection strength. The distant trees are part of a panorama and cannot be selected. Switching Projects or reloading turns Natural sky back on. Reduced Graphics and other environments suspend it.
- Turn on **Scene > Reduced Graphics** to lower the Canvas pixel ratio to 0.75 and turn off sun shadows. The App remembers this on the current browser when storage is available. To use it from the first frame of a Project, add `&graphics=low` to its Scene URL. Use `&graphics=standard` for a standard-quality comparison.
- Turn on **Scene > Show Graphics Usage** to see tracked renderer memory, texture and geometry counts, and Canvas buffer dimensions. The readout samples the Scene once a second. Browser, driver, CPU, Physics, and other tabs also use memory beyond what the renderer tracks.
- Inspect a Library Model using its saved thumbnail and details. Choose **Open 3D Preview** to load the interactive Model and **Close 3D Preview** to release its temporary rendering resources.
- In 3D, Design or Combined mode, select **Add** to choose Shapes, Models, Characters, FarmBots, Beds or Plantings. In the Model Library, choose a **Model Category** or **All Models**, then search by name. Each Model shows whether it is ready to place. Project Assets lists instances already placed in the Project. **Inspect** previews a reusable Model; **Place** adds another instance.
- In 2D-only mode, **Add Model** retains the Map-supported Model placement workflow.
- While a marker is awaiting placement or a Model is awaiting repositioning, the header shows the active operation. Select its X button to cancel that complete Scene operation.
- In **Create a Project from a Template**, fill in **Project Name**, add an optional **Description** and choose a template. **Public Project** starts off. You can edit these details later in **Admin → Projects → Setup**.
- The yellow dot on Save indicates pending edits. Loading the initial map and camera views or running automatic rotation alone should leave it off. Use **Save ThreeD Project** in the toolbar or Project menu to save edits to the open Project. To keep a separate version, choose **Save As: New Version** in the Project Title menu, enter a name, then choose **Create and open copy**. The new private Project includes the current Scene and Design edits. Later saves go to the open copy. If the connection breaks during creation, reopen **Save As: New Version** in the same Scene session and choose **Retry same copy**.
- Open **Weather** to see the **Current Weather Location** and the source of its coordinates. Editors can follow **Weather Settings** to change the location in Admin. **Reload** reads stored observations. **Update Weather** requests an observation for the current location.
- In **Project Assets**, use **Asset Categories** below Search to filter the list. A new Project opens in **Design** with **Project Assets** and the **Project Tour** visible. **All Asset Categories** shows each section heading, with its contents collapsed by default. Expand a section to see its assets. **Save Project** remembers your section choices. Choose **Starter Objects** to open the Model Library with the starter selection. **Scene > Scene Visibility** controls what is drawn in the Scene. Use Levels for storeys and ThreeD Groups for named selections.
- Use **Tools → Scenarios** for plan guidance and **Tools → Simulations** for supported Action runs.

When a nested Physics Sensor is selected in Project Assets, its focused inspector presents the parent asset, **Place it in the Scene** controls, detection and group settings, then precise geometry fields. **Save Sensor** appears after a changed form value; **Remove sensor** is an optional action at the bottom. See [Physics Sensors and Sensor Groups](../developers/THREED_PHYSICS_SENSORS.md) for the full workflow.

The toolbar separates Project guidance from live Scene presentation: **Project Tour** owns setup/Help and **Scene** owns Scene presentation. The **DetailsCard** remains responsible for the selected marker's actions and editing. See [ThreeD Ground Maps](THREED_GROUND_MAPS.md) for image-ground setup and alignment.

The **Polygon Farm Demo FBX** starts at its calibrated scale when placed from the Model Library. To correct an earlier placement, select the farm environment from **Project Assets**, open **Project Placement** in its DetailsCard, choose **Use Calibrated Scale**, then **Save Model**. If you placed other objects while the farm was oversized, use their move controls to set their positions on the corrected ground.

Select a placed Model and click the **Duplicate Model** icon in its DetailsCard. The Project saves a separate placement named with `(Copy)` beside the original. The copy uses the same Library Model and retains the saved placement settings, including scale, rotation, offsets, transform lock, visibility, and physics. Its sensors retain their Sensor Group assignments and start with their own counts. Use **Save Model** to apply any edits you want to include before duplicating.

On a placed Character's **DetailsCard**, use the small **Duplicate Character** icon and name the copy. **Create copy** saves a separate Character using the original's catalog settings. **Place Copy** also brings across the saved Project placement settings, including scale, facing, tint, visibility, and Character Physics. Click an available spawn location in the Scene.

## Compare Terrain revisions

In **Scene Setup → Colors**, choose **Terrain details** to open the Terrain **DetailsCard**. Project owners can check the latest revision and choose **Compare or change Terrain**. A newer revision in Admin leaves your saved Project on its current revision.

1. In **Project Terrain**, choose a **Saved Terrain** and **Revision**, or select **Preview latest**. Compare **Saved in Project** with **Preview**. On a narrow screen, scroll between the two summaries. **Close** or **Esc** leaves the Scene unchanged.
2. Compare the placed **Footprint** with the original **Base grid**. Hover over the map, tap it or focus it and use the arrow keys to read elevations. Hold **Shift** for larger steps or press **Home** to return to the center. Map shading shows relative height. **Terrain Level Colors** shows the actual palette.
3. Choose **Use in Project** to add the Terrain asset to the selected ThreeD Module if needed and preview the placement in the Scene. **Project draft** identifies the proposed revision and shows which revision is still saved.
4. Choose **Save Project** to keep the placement and revision. To keep a different revision, select it explicitly before saving.

**Manage in Admin Terrains** opens the editor for placement, Level Colors and thresholds. When you return, the picker checks for new revisions and keeps your selection.

## Terrain colors and lighting

Open **Scene → Scene Setup** in Design, 3D or Combined view. With a Terrain assigned, go to **Lighting → Terrain lighting** and choose how the Terrain appears in 3D. Select **Save Project** to keep your choice.

- **Scene lighting** is the default. Sunlight, ambient light, the environment and shadows all affect the Terrain.
  With ThreeD Default at standard quality, lit Terrain uses fine surface variation and soft transitions between land colors. With Natural sky on, only a narrow strip along the distant perimeter blends into the backdrop. Low Design walls, floors, decks and stairs can shade the Terrain beneath them. Sun shadow strength controls this contact shading too. Hide Designs or enable Design transparency to remove it. These effects leave Terrain heights and placement unchanged.
- **Saved colors** removes lighting and shadows from the Terrain alone. The Terrain retains its saved display settings, including saturation, water depth coloring and height display. Models and buildings stay lit.

Below **Scene Visibility**, **Colors** shows the assigned Terrain’s name, revision and enabled swatches, or indicates that the height map is active. The swatches follow the same order as **Admin → ThreeD → Terrains → Colors and thresholds**. To use a revised palette, select the saved Terrain revision for the Project and save the Project.

The Design Plan traces the saved elevation bands. The 2D Map and the Map in Combined view show the same contours with transparency so the underlying map stays readable. Both views are independent of 3D lighting.

### Environment, Lighting and Camera

Open **Scene Setup** to preview changes in **Scene Appearance**. The panel uses the compact spacing of Design Properties. On narrow screens, controls stack below their labels. Drag the header or focus it and use the arrow keys to move the panel. **Save Project** stays visible while you scroll. Save and reopen **Setup** in Admin to review your changes there.

Under **Canvas**, choose an **Environment preset** and check **Graphics backend label** to show the active renderer. **Reset canvas** selects **ThreeD Default** and hides the label. New Projects start with this plain charcoal background, sun and ambient light. Changing the preset keeps your camera position and light settings.

Each reset applies to its own section. Choose **Save Project** to keep the changes when you reopen the Project. **Reduced Graphics** stays with this browser.

Under **Lighting**, try **Daylight** for a high sun or **Late afternoon** for warm side light and long shadows. Each button sets Sun Direction, Sun Elevation, Sun intensity, Ambient light and Sun shadows. It keeps your environment, camera, material settings and Terrain lighting. Rotate **Sun Direction** to move the shadow across the ground. **Reset lighting** restores the standard light settings. Choose **Save Project** to keep your adjustments.

To fine-tune lighting, drag a slider or enter a number. With **ThreeD Default**, setting both **Sun intensity** and **Ambient light** to zero turns off both lights. Choose **Reset lighting** to bring them back. Presets such as **Default Daylight** and **Forest** also provide **Environment light**, which can keep materials bright when those two lights are off.

To see sun shadows, raise **Sun intensity** and **Sun shadows** and turn off **Reduced Graphics**. At 90° the sun is directly overhead, so lower **Sun Elevation** to see a change in direction.

**Lighting → Architectural lighting** opens by default. With **ThreeD Default** selected, frame a roof corner and try these adjustments before choosing **Save Project**.

- **Sky fill** shifts some Ambient light toward the sky and ground. Increase it to soften shaded walls.
- **Accent light** adds low side lighting to the Scene. Turn **Accent direction** to catch the fascia or illuminate a dark elevation. The angle follows the same axes as Sun Direction. The accent casts no additional shadow. Both fill and accent need Ambient light above zero.
- **Surface relief** brings out joints in built-in shingles, masonry, paving and decking. Set it to zero to compare the flat texture. This leaves siding, paint, uploaded textures and the shape of the building intact.

Image presets keep these settings inactive until you return to **ThreeD Default**. **Reset lighting** restores the sun angles, light levels, shadow strength and architectural settings. It keeps your environment preset, Terrain choice and grass settings. **Grass materials** has a separate reset.

Under **Camera**, choose **Camera Mode** for Character control. Adjust **Field of view** to change how much of the Scene fits on screen. **Auto-Rotate** and **Orientation Gizmo** share their settings with the Scene menu. **Reset camera** returns to 45°, stops rotation and hides the gizmo. It keeps the current mode, position and target. To reframe the Scene, use **Reset View**. **Zoom** and **Saved position and target** show the saved view.

### Arrange Scene overlays

Drag the grip or title with a mouse or touch. You can also press **Tab** to focus the title and use the arrow keys to move the panel 16 pixels at a time. The header stays within the available workspace. Tall panels scroll inside the frame.

Scene Setup, DetailsCard, Sensor Group details, Physics Sensors, Simulations, Scenarios, Project Tour, Weather, Multimedia and Graphics Usage share these controls.

- **Collapse** keeps the header visible. Use **Expand** to return to your draft. Collapsing Simulations lets a run continue. Closing Simulations stops it.
- **Reset Position** returns that panel to its default location. The control becomes available after you move the panel. The different DetailsCard views share a position.
- **Scene → Reset All Overlay Positions** restores every default, including the Compass and currently closed panels. Your other Scene settings stay intact.

Use **Save Project** to keep moves or resets. The Project stores relative positions so the panels can fit different screen sizes. Collapse and Expand are temporary. In a read-only Project all layout changes are temporary.

### Move the Compass

Drag the round Compass with a mouse or touch, or focus it with Tab and use the arrow keys to move it 16 pixels at a time. The dial stays in the 3D part of Design, 3D and Combined views. It moves aside for open panels and returns when they close. If there is no room, it hides until space is available.

Choose **Save Project** to remember the position. **Scene → Reset Compass Position** appears after you move the dial. It restores the lower-right default without moving other overlays. Save again to keep the reset. **Hide Compass** and **Show Compass** preserve placement. In a read-only Project, movement is temporary.

### Ground, Interior view and Scene Visibility

- In **Ground**, check **Extra Ground Plane** to enter **Ground Size** and **Ground Height** in the Project’s measurement units. Uncheck it to return to automatic sizing. An assigned Terrain or active Ground Map image takes precedence and disables these controls.
- In **Interior view**, choose **Hide roofs** or **Hide roofs + sample paint** to inspect a building. Choose **Normal view** to restore the exterior. These options preserve the saved surface finishes.
- In **Scene Visibility**, use the checkboxes for **Grid**, **Simulations Panel**, **Transparent Design Objects** and individual layers. The available layers depend on the Project.

## 3D Scene context menu

Right-click a visible Project object to open its **DetailsCard** or **Focus** the camera on it. Owners can also **Move** or **Duplicate** objects that support those actions. **Open DetailsCard** on a Design object opens the same fields as Design Properties in a movable panel while you stay in the current view.

Right-click empty 3D Scene space to find the grid toggle and **Reset View**. If you can edit the Project, **Scene Setup** also opens **Scene Appearance** here. Drag with the right mouse button to pan. With the 3D Scene Canvas focused, press **Shift+F10** or the **Menu** key to open the menu for the selected Project asset. Press **Escape** to dismiss it.

## 2D Design tools and navigation

Select a Window or Door in Design Properties and choose **Frame position**. **Inset** recesses the frame on both sides of the Wall and is the default for new and existing openings. **Flush/Plumb** aligns the frame with the Wall faces. **Outset** restores the projecting trim. Each opening has its own setting. Use **Undo** or **Redo** to review the change and **Save Project** to keep it.

### Material Quantities

Open **Project Assets → Architecture → Material Quantities**. Choose **Entire Project** or a level. Expand a total to see each contributing Design object and its quantity. The report follows Design edits, Undo, Redo and measurement units. Hidden objects count, and asset searches do not change totals.

Wall area measures one face along the wall centerline using the average endpoint height. Roof area follows the pitch. Both deduct hosted openings, including custom cutouts. Doors, Windows and Skylights count separately. Railings use plan length. Floors, Decks, Patios and Driveways use their own polygon areas. Volumes multiply net area by modeled thickness, excluding deck posts and without correcting for joints or overlapping objects. These measurements exclude catalog Models, material allowances and costs.

### Materials & Estimates

Use **Search workspace** in the Scene toolbar or press **Ctrl+K** (**⌘K** on Mac) outside a text field. Type a view, Project or asset name. Use the arrow keys to highlight a result, Enter to open it and Escape to dismiss search. Finish active placement or editing operations first.

![Search workspace in a public Scene with a command search field, Search Learn Guides and four view commands.](screenshots/workspace-search-guest.png)

*Guest view of Inglenook Home Design v003 in the local ThreeD App, v0.48.x development, December 26, 2026. Choose Design, 3D, 2D or Combined without leaving the Project.*

When signed in, choose **Search more Projects** to include the next 100 available Projects. Your search text stays in the workspace. If loading fails, choose **Retry** to continue. Returning to this tab refreshes Project results from the first page.

Choose **Search Learn Guides** to start a separate search. Guides open in a new tab. For examples, try “estimate” from Materials & Estimates or “Model” from the placed Model’s DetailsCard. Results depend on your access.

The Project toolbar keeps the same background and button positions across Design, 3D, 2D and Combined views. In 2D, choose **Add > Models** for map placement. Scene is disabled in this view. Project Tour pointers temporarily disappear while a toolbar menu is open. Choose the list icon for **Project Assets**. Hover over it to see the asset count. Use the sun and cloud icon for **Weather** and the Multimedia Module icon for **Multimedia**. Project owners can choose **Tools > Estimates**. In 2D, **Add Model** opens the Model Library and **Scene** is disabled. **Save** and **Save As** stay together when the toolbar wraps.

Follow the [five illustrated Materials & Estimates walkthroughs](materials-estimates/README.md) to generate an order, reuse Library entries, check a budget, compare revisions and estimate landscape work.

Project owners can open **Project Assets → Materials & Estimates** with **All Asset Categories** or **Architecture** selected. The read-only **Material Quantities** report remains available to viewers. Only the owner receives saved prices and revisions in the Scene. Changes remain in the Project draft until **Save Project**. Design JSON exports contain geometry and omit estimates.

**Generate Estimate** previews suggestions by Level. Expand a material to include or exclude specific objects. The preview skips objects already assigned to any item, including incomplete or unpriced rows. **Cancel** leaves the draft unchanged. **Add selected** creates unpriced rows for just the reviewed objects. Existing prices, costs and revisions stay in place. Run generation again after drawing new objects. To add another material to an already assigned object, use **Add material**.

Walls sharing an edge with an indoor floor on one side suggest exterior finishes. Floors on both sides suggest a partition with drywall and paint on both faces. Check exposure, especially where a room is missing. Walls without a matching edge and optional concrete slabs start unchecked. Concrete uses modeled floor volume and cannot establish foundation requirements.

1. Choose **Add material** for one item, or **Add assembly** for a group such as wall insulation, siding and drywall. Name the material and choose its measurement. A visual finish does not set a purchase price.
2. Choose a Level, then expand **All matching objects** to select individual sources. With no selection a standard item follows every matching object, including hidden objects and future additions. Landscape items require an explicit surface selection. **Inspect** opens the source in DetailsCard when selection is available. A missing or moved selection needs review. Use **Apply selection to assembly** to share the same scope among items with the same assembly name and measurement.
3. Check the scope carefully. The App does not infer exterior walls or room finishes. An interior partition starts with two drywall layers on one measured face. Each row is additive, so avoid assigning the same finish twice. The unassigned list shows objects with no material assignment. It cannot tell whether an assembly is complete.
4. Enter the purchase unit, coverage per unit, layers, waste allowance and USD unit price. Enable **Round up to whole units** for boxes or sheets. Each line uses its own coverage units even if the Project display units change. Changing the measurement resets its purchase settings.
5. Review **Construction costs**. Labor, equipment and delivery are fixed USD amounts. Materials tax applies to the materials subtotal. Overhead applies to materials, tax, labor, equipment and delivery together. Contingency applies after overhead. Each line and percentage charge rounds to cents. Missing prices leave a partial subtotal. Enter zero explicitly for a free item.

For example, a 12 m² floor with one layer and 10% waste requires 13.2 m². At 2 m² per box, order seven whole boxes. At $12.50 each, materials cost $87.50. With $100 labor and no other charges, the estimate is $187.50.

Use **Capture revision** to freeze the current measured quantities, source IDs, assignments, rates and costs before editing the Design. Choose a revision from **Estimate** to review, print or export it. Select **Current Design** to resume editing. The current estimate follows Design Undo and Redo. Revisions preserve the original numbers. **Remove revision** changes the draft. Use **Save Project** to retain revisions or removals. Review any conflicting estimate when switching Projects.

**Supplier catalog.** Download the [JSON template](../../public/templates/materials-catalog.json) and replace the sample product with supplier quotes. Keep version 1 and USD. Use exact measurement labels, `metric` or `imperial` units, positive coverage and nonnegative price as decimal strings, and a boolean `whole` for whole packages. A supplier, region and SKU must uniquely identify each offer. Import up to 1,000 products in a file of at most 1 MiB. Search for a supplier, region, SKU or material and select an offer to add it. Compare a selected item with regional offers from the same supplier for the same SKU, coverage, measurement and package. Choose a price explicitly to apply it. The catalog stays local to the open dialog. There is no automatic price feed or order placement.

Estimate limits are 200 material rows, 20 revisions and 256 KiB within the existing 1 MiB Project snapshot request. Export older revisions before removing them to free space. Print and CSV contain prices and supplier information. Share them only with intended recipients.

#### Material Library

In a Project you own, open **Project Assets → Materials & Estimates → Material Library**. In a shared or public Scene use **Project Assets → Material Library**. Guests can browse **Public Material Library**. Project editing and Library ownership are separate.

1. In **My Materials**, choose a blank material, an assembly template or a material from the current estimate. Select **New entry**. Named assembly rows in the estimate are grouped when they share a Level and object selection. Check every component, coverage unit and price. A **Slab foundation** uses modeled Floor volume for concrete and Floor area for vapor barrier. Confirm the selected Floors represent slabs.
2. **Save to Library** writes an independent private entry immediately. Project object IDs, Level assignments, construction costs and revisions stay out of the Library. A Library change requires no Project save.
3. To share, **Edit** an entry and change **Visibility**. Choose **Public Library** for everyone or share with one owned Project’s contributors and editors. **Shared With Me** follows current Project grants. Public Project visibility alone grants no access to a Project-shared entry. Names and specifications are visible to recipients. Unit prices, supplier names, regions and SKUs stay private. Keep sensitive details out of names.
4. Use **Duplicate privately** to make an independent copy. Shared specifications start with blank prices. Enter your own quote and save. Returning an entry to private access or deleting it leaves existing copies intact.
5. In an owned Project, select **Choose objects**, check matching objects by Level and select **Add to estimate**. Review for overlap, then close the estimate and use **Save Project**. A later Library edit never reprices an existing estimate or revision.

If an entry has changed elsewhere, cancel the failed edit and refresh before retrying. A Library failure leaves your Project estimate available.

### Design controls

Right-click a Design object or Model footprint and choose **Open DetailsCard** to inspect it while staying in Design view. You can also open a Design object's card from **Project Assets → Architecture**. The card shows the available fields for Walls, Roofs, Floors, Decks, Patios, Driveways, Stairs, and hosted openings. Edits use Design Undo and **Save Project**. Guests can inspect fields on read-only Projects.

Select one or more Design objects, then right-click a selected object or empty plan space and choose **Duplicate Selection**. The copies stay selected so you can move them. A right-click on an unselected Wall offers **Duplicate Wall**. Empty plan space also offers view commands such as **Show Dimensions**.

![A selected wall connects to Design Properties, with separate Metric and Imperial unit examples.](../../public/learn/illustrations/object-properties.svg)

*Conceptual illustration: Select the object before editing. A unit change does not resize it.*

In Design mode, the drawing toolbar is inside the upper-right of the 2D Canvas, clear of the X/Z rulers. The buttons stay in the same order as you draw or select. Unavailable actions are disabled. Hover or focus a button for its tooltip. Scroll the toolbar horizontally on narrower canvases to reach the remaining controls.

At the bottom-left of the 2D Canvas, click a **Level name** to show it and make it active for drawing. The **Active** label and the **Active level** dropdown in Design Properties mark the same Level. Use the **eye button** to show or hide a Level in both 2D and 3D. Hidden Level names appear gray to match the crossed-out eye. Use the **padlock** beside the eye to lock or unlock a Level. Locking keeps its current visibility and protects its objects from edits. Hiding or locking the active Level switches drawing to another visible, unlocked Level. When none is available, drawing pauses. **Save Project** retains the Level locks.

To copy a storey, open **Design Properties → Levels → Duplicate Level**. Choose the source Level, enter a name and elevation, then select **Duplicate Level**. The suggested elevation is 9 ft above the source, up to the maximum Level elevation. The copy keeps the original X/Z layout, object appearance, and openings in their Walls and Roofs. You can copy a hidden or locked Level. The new Level opens visible, unlocked, and active. **Undo** removes the copy in one step. Use **Save Project** to keep it.

To reposition a Level, choose it in the Canvas strip or under **Design Properties → Levels**. Enter signed offsets in **Move Level** and choose **Apply Move**. X and Z move its Walls, Floors, Roofs, outdoor surfaces, and Stairs across the plan. Y raises or lowers the Level, and hosted openings follow their Walls or Roofs. Undo reverses the whole move. Use **Save Project** to keep it.

To move Design objects to a different Level, select an object or use **Select Objects** to select several. Choose **Move to Level** from the 2D Canvas toolbar or right-click menu. Pick an existing Level or choose **New Level** and enter its name and elevation. **Move Objects** activates the destination. Walls, Floors, Roofs and Stairs keep their X/Z and Level-relative heights. Their hosted openings move with them. Undo restores the transfer and removes any Level created with it.

To move a single Door, Window, or Wall Cutout, including a copy, choose **Move to Level**, then choose an existing **Destination Level** and **Destination Wall**. Adjust **Offset along Wall** if needed. The opening keeps its size and height above the Wall base. A hinged Door keeps its swing and hinge settings relative to the destination Wall's start and end.

For a single Roof Cutout or Skylight, choose a **Destination Roof** and adjust **Along Roof** and **Across Roof** as needed. The dialog suggests a position based on the current plan. The destination must fit the opening and meet its clearance rules. Each transfer moves the selected opening and uses one Undo step.

Choose **Select Objects** and click objects one by one to add them, or drag a rectangle in either direction around the walls, floors or roofs you want to move on visible levels. Release to outline fully enclosed objects in yellow. Drag the yellow **Drag to move** handle beside the selection or any highlighted member to move the selection. The **Create ThreeD Group** action sits beside **Select Objects**. To inspect one object in Design Properties, choose **Select** and click it. Openings follow their hosts. If a selected object shares a corner with an unselected one, moving separates that corner so the neighboring object stays in place. Undo restores the original connections.

With the canvas focused, press **Ctrl+A** or **Cmd+A** to select the Design across levels and all placed Models in the Project. Drag a highlighted member to move the selection on X/Z. Choose **Create ThreeD Group**, enter a name, and use **Save Project** to keep its membership. Pick a saved group under **Design Properties → ThreeD Groups** to enter **Select Objects** with that group selected. **Ungroup** removes the group and keeps its members in place.

With Wall selected, drag between endpoints or click each endpoint. Click again to extend the wall, or press Escape to finish. Other tools support dragging a blank area to pan. Panning retains the active tool, selected entity and unfinished drawing points. Select and Pan remain separate tools. Use Pan, Alt-drag or middle-drag to pan even when starting over an object. Wheel zoom stays anchored to the pointer; use Fit Plan or Zoom to Selection to frame content. Save Project uses the existing architecture and workspace snapshot.

Choose **Design settings → Project measurement units** for Imperial or Metric. Length inputs use inches or centimetres; X/Z rulers use feet or metres. Rotation uses degrees. This is a display/input preference, not a change to object size, Scene calibration or physics.

With **Roof** active, check **One-sided roof** to draw a single slope across the footprint. Leave it unchecked for two slopes meeting at a ridge. On a finished roof, use **Properties > Roof type** to switch between Shed, Gable and Flat.

Select a Design object and enter its **Name** in Design Properties. Press Enter or leave the field to apply it. The 2D Canvas and Design Assets display the name. Use **Hide Object Labels** or **Show Object Labels** in the canvas toolbar or right-click menu. **Save Project** keeps the view preference. Clear the field to restore the default label, then **Save Project** to keep the change.

Select a Floor and click or drag an edge **+** to add a corner. **Connect Floor Corners** controls whether new Floors and dragged corners share nodes. **Detach Floor** releases its shared corners in place. To create two Floor objects, select a corner, choose **Split Floor**, then click a non-adjacent corner. The split corners are shared when connections are on and independent when off.

For an outdoor surface, choose **Deck/Decking** or **Patio/Driveway** in the 2D Design toolbar. For paving, choose **Patio** or **Driveway**. Click at least three corners, then press Enter to finish. A Deck starts with its top 24 inches above the active Level. A Patio or Driveway starts 1 inch above it. Choose the ground Level when you want these offsets relative to the ground.

Select the surface to change its thickness, top elevation, Color, Texture, or 3D Scene transparency in Design Properties. Drag a corner or use an edge **+** to reshape it. Use **Save Project** to keep your changes.

Choose **Stairs** and click the center of the first end of the flight. Move the pointer along the direction of travel and click again to finish. The distance between clicks sets the initial number of steps. Each new flight starts with a 10-inch tread, 36-inch width and 7-inch rise.

With **Select**, click a flight to reveal its outline points. Drag any point, including past the original footprint, or use an edge **+** to add a point. To align a dragged point with the 6-inch grid, turn on **Snap to 6 in grid + endpoints** in **View settings**. Right-click a point and choose **Remove Point**, or use **Remove Point** in the toolbar. Keep at least three points in a single outline with no crossing edges. Drag the body to move the whole flight. Point edits preserve both Y elevations and the step count.

In Design Properties, **Position X** and **Position Z** place the center of the footprint, as they do for Floors. **Width** measures across the flight and **Run** measures along it. Resizing or rotating here keeps the footprint centered. Use **Flip X** or **Flip Z** to mirror the flight. Expand **Starting edge position** to enter exact coordinates for that edge.

Under **Stair dimensions**, edit **Start Y**, **End Y**, **Step length**, or **Maximum step height**. Both elevations are relative to the flight's Level. Set End Y below Start Y for descending stairs. The flight uses equal rises to reach End Y exactly. For example, a 30-inch climb with a 7-inch maximum uses five 6-inch rises. Changing the tread length adjusts the total horizontal run. **Save Project** keeps the flight and its settings.

The 3D treads and collision follow tapered, angled, and concave outlines. Each edit can be undone. **Reset rectangle** fills the current width and run with a rectangular outline.

Use **Connect Wall Endpoints** in the Wall toolbar to choose how you draw or split. With it off, each Wall has independent endpoints, even where coordinates coincide. Select an existing Wall and choose **Detach Wall** to release its shared endpoints. To reconnect, turn the toggle on and drag an endpoint onto another Wall endpoint. Use **Create ThreeD Group** for named selection and movement.

Select a Wall and click its midpoint **+** to split it into two Walls. Drag the handle to bend the shared endpoint as you split. **Undo** reverses the split and drag together.

Select a Door in Design Properties or open its **DetailsCard**. **Door operation** chooses Inwards or Outwards for a hinged Door. **Hinge side** chooses the jamb closest to the Wall’s first or last point. **Flip Side** switches jambs and keeps the selected operation. In the 2D Canvas, the yellow dot marks the selected Door’s hinge and the dashed arc previews its swing, including while the Door is closed. Check **Open** to swing the leaf into that position in the 3D Scene. **Save Project** keeps both settings.

Sliding Glass and Sliding Wood Doors show two panels on separate tracks. Checking **Open** slides the moving panel behind the fixed one. A **Garage Door** closes vertically across the opening and stows overhead when **Open** is checked. The dashed rectangle in plan view shows the raised door overhead.

Place or drag Doors and Windows to within one inch of a free Wall endpoint. At a joined corner, the available space depends on the shape of the Wall joint. The 2D Canvas stops the opening at the allowed position, even when grid snapping is on.

When placing a Window on a Wall with **Sloped top**, hover along the Wall to see the preview. If the default height and sill are too tall, the preview adjusts both to fit beneath the shorter jamb and shows the fitted dimensions before you click. The Window uses the default width, and the Project keeps its drawing defaults. Move toward the taller end if the preview reports too little room.

Select a Window, Door, or Wall Cutout to see **Wall start (0)** in the 2D Canvas. **Offset** runs from that point along the Wall to the opening’s starting edge. The marker can appear at either end of the Wall on screen. **Sill height** is measured upward from the Wall’s own base, including when the Wall is elevated.

With **Select** active, drag either yellow point on a Door or Window to resize it along its Wall. The point turns pink, and the opposite edge stays in place. With grid snapping enabled, the moving edge snaps at 6-inch intervals from **Wall start (0)**. Wall ends, slopes, and nearby openings limit the drag. Use **Design Properties** to edit height or sill. Undo reverses the drag in one step.

Select a Window or Door and choose **Edit Window outline** or **Edit Door outline** in Design Properties or its DetailsCard. The overlay shows the Wall slope and its openings in the same left-to-right order you see in the 3D Scene when you open it. **Start (0)** can be on either side. To edit from the other face, close the overlay, orbit to that side, and reopen it. **Fit Opening** zooms in and **Fit Wall** shows the full elevation, both from the same side. The Wall Cutout editor follows the same convention. If the camera cannot distinguish the two ends, the editor uses their order in the 2D plan.

Use **Show grid** to display guide lines on the Wall and **Snap to** to set the increment for point drags. For example, choose **1/4 in** for fine Imperial work or **5 cm** in a Metric Project. Choose **Off** to place points freehand while keeping the grid visible. Both views measure horizontally from Wall start and vertically from the Wall base. At wider zooms, the grid shows every few increments to keep lines readable. The **Snap to** value still controls placement. The overlay remembers your choices when you switch openings during the editing session.

To make a peaked Window or a Door with a clipped corner, drag a yellow corner or drag an edge **+** to add one. The active point turns pink and its coordinates appear below the drawing. Right-click a corner and choose **Remove Point**, or Shift-click it. Keep at least three corners. Wall clearance limits still apply at the edges and under a slope. A Door must touch the Wall base. A Window needs at least an inch of sill. **Undo** reverses one edit, and **Save Project** keeps the outline with the opening.

Choose **Wall Cutout** beside **Door** and **Window**, then click the wall in the plan. Draw at least three corners in the face view and choose **Finish Cutout**. The outline can meet the base, ends or sloped top. Other openings appear as guides. To reshape it later, select the cutout and choose **Edit cutout outline**. Click a corner to highlight it in pink, then choose **Remove Point** (circled minus) in the toolbar. You can also right-click the corner and choose **Remove Point**, or Shift-click it. This also works on selected Roof Cutouts, Roofs and Floors in the plan. Finished polygons need at least three corners. Drag a yellow corner or use an edge **+**, then finish and **Save Project**.

Choose **Roof Cutout** and click at least three corners inside the same roof. Choose **Finish Cutout**, press Enter, or click the first corner to close the shape. The 2D Canvas draws the cutout as an outline, so you can see the plan through it. With **Select**, click inside the outline or on its edge, then drag a yellow corner or an edge **+** to reshape it. To open a notch at the perimeter, place two cutout corners on the roof edge. Corners snap to nearby edges. Leave one inch between openings. Skylights use the rectangular placement tool.

To reshape an existing Roof, choose **Select** and click its outline. If you assigned a Color or Texture, the Roof's face is 20% transparent in the 2D Canvas so you can see the plan beneath it. You can click that face to select the Roof. Click a **+** at an edge midpoint to add a corner, or drag the **+** directly to the desired location. Drag yellow corners to adjust the footprint. You can repeat this on any edge and undo each edit.

Floor and Roof drafts need at least three corners. Finish the draft with its Finish control, Enter or the first corner. Escape cancels unfinished drawing. Shift constrains drawing to X/Z axes. Delete/Backspace removes the selected architectural entity; Ctrl/Cmd-Z undoes, and Ctrl/Cmd-Shift-Z or Ctrl/Cmd-Y redoes. These shortcuts leave text-field editing alone. **Drawing defaults** affect new geometry; **Properties** edits the selected object.

## Characters

![A Character, a selected Scene target and readiness checks lead to a supported Action.](../../public/learn/illustrations/character-actions.svg)

*Conceptual illustration: Character, target, compatible Animation and readiness must agree.*

- Autonomous `GardenCharacter` characters use their configured NPC movement behavior, which may include wandering, patrol, circle, follow, teleport, or stationary behavior.
- Movable `EcctrlCharacter` characters expose **Take Control** and **Release Control**.
- While controlling a character, use `WASD` to move. The configured controller also supports running and jumping.
- Idle, walk, run, and task animations use the configured semantic Animation Action Mapping and external FBX clips.

### When Character actions are active

The DetailsCard reports **Animations · Loaded** when the Character runtime exposes loaded actions. This does not mean that every displayed Action Slot is available. An action becomes active only when all of these conditions are satisfied:

- The Action Slot is active in **Admin → ThreeD → Animation Slots**.
- The Character has a Character-level animation assignment, or its assigned Model provides an inherited animation default. A Character assignment takes precedence over its Model default.
- The assigned animation and clip are active and their source file loads successfully.
- The animation's authored track targets exist on the Character's skeleton. The App validates this binding; it does not automatically retarget an incompatible animation.
- The loaded runtime exposes the clip under the Action Slot's action key.

Importing an animation into the Library does not assign it to a Character. Use **Admin → ThreeD → Characters → Animations & Actions** to preview a clip against the Character, then assign it to an active Action Slot. **Take Control** enables Ecctrl movement; it does not activate animation assignments. Targeted world actions can additionally require Character control, a valid target, interaction range, and no interaction already running.

If the DetailsCard says **Loaded** but lists a category as **Inactive**, check whether its Action Slots match available loaded actions. Check the Character override, its Model defaults, the slot's active state, the animation record/file, and skeleton compatibility. Legacy bundled action fallbacks are limited to Models that have been explicitly verified; the current verified Farmer Female fallback is not automatically assumed compatible with Farmer Male or other rigs.

## Targeted world actions

Select a valid Planting target and choose a supported action from the Character's DetailsCard. Water and Pick Fruit run as one-shot animations. Their persistence occurs only after animation completion; read the completion or error feedback before retrying.

Every rendered ThreeD Marker can be selected with **Use as Action Target**. This includes Plantings, Beds, Characters, FarmBots, and Models. The current target keeps a green pulse after another marker is selected. Beds, Characters, FarmBots, and Models expose Point, Point Gesture, and Talk; Plantings also expose their supported farming and harvesting actions.

Selection and action targeting are separate state. Releasing character control must not silently execute an action.

If an animation runs but persistence fails, record the toast/console error, character, project, and target before retrying.

For a movable ball target, mapped foot-kick animations can move the ball on animated foot contact. The separate **Kick selected ball** control applies an assisted kick after its animation. Both require the supported Character/target, compatible mapping and range. A kick does not itself score a goal; a qualifying Sensor entry does. See [Scenarios](../help/threed-scenarios.md#soccer) and [Simulations](../help/threed-simulations.md) for setup and recorded runs.

## FarmBot action targeting

Select an assigned FarmBot marker and choose **Use as Action Target**. The marker receives the persistent green target pulse, and the Character's DetailsCard offers **Point**, **Point Gesture**, and **Talk** under FarmBot Interaction.

These actions animate the character only. They do not call the ThreeD World Action persistence route, connect to MQTT, change a peripheral, or operate the physical FarmBot. Use **Focus Target** to return the camera to it or **Clear Target** to restore the character's full action palette.

Use a movable EcctrlCharacter and approach the FarmBot with WASD. While the FarmBot remains the action target, `W` moves toward it, `S` moves away, and `A`/`D` strafe relative to that path regardless of camera mode, orbit, perspective, or zoom. Clearing the target restores ordinary camera-relative WASD. The DetailsCard reports the current distance and enables FarmBot interaction buttons only after the Character enters interaction range. GardenCharacter remains autonomous and does not automatically approach a FarmBot target.

**Live FarmBot State** separately shows recorded connection state, observation times and device position when available. Live, stale, disconnected and unavailable describe observation conditions; they do not prove equipment readiness or authorize physical commands.

## Related Multimedia Albums

This describes the unreleased v0.30.0 checkpoint, following the [Schema-First, Top-Down Module Plan](../plans/app-module-architecture.md). Real-App verification remains pending. Learn guide associations are excluded; their retained SQL follow-up stays on hold.

1. The current saved Model, Character, FarmBot, Bed, Simulation, Scenario, Planting and Plant editors expose **Multimedia Albums > Edit Albums**. The editor supplies the selected record identity; no Sub-Module choice is needed.
2. Search for Albums and check the ones you want. Each Album appears once. Selected Albums stay visible during searches and paging. Expand **Order** only if you want to change Sort Order.
3. Select **Save Album assignments**. Wait for the saved status. These assignments save separately from the record's Details. Unchecking an Album removes only its relationship. Discard restores the loaded selection; Reload fetches saved assignments and asks before discarding changes. Conflicts retain your draft.
4. Optionally choose an active **Project / Multimedia module** immediately below the Album selection, then select **Add related Albums to Project**. Save Album changes first. This adds Project Assets without replacing existing assets; existing assignments and partial failures are reported, and retry is safe.
5. Open the Project Scene and refresh **Project Assets > Multimedia** to see eligible Albums.

Several other catalog editors use the same Album section, while some expose only a header or the general [Album manager](/admin/threed/album-associations). This is not complete saved-editor coverage. Designs displays Projects and its Multimedia entry follows Project management. Project architectural Designs retain their Project-owned editing and Save workflow. Assembly UUID associations require the separately reviewed manual identity SQL before use.

Catalog relationships remain owner-scoped. Project additions retain existing Project and Album permission checks. Project/public visibility does not publish private Albums.

Closing an Album editor with unsaved changes asks for confirmation; closing while saving is blocked. The parent editor stays open, preserving its own draft. Save new records before assigning Albums.

### Play an Album from a Scene object

1. Save the object's Album relationships and add the Album to the Project's active Multimedia assignment. Place the object and explicitly Save the Project.
2. Select the object in the Scene and expand **DetailsCard > Multimedia**. Choose an Album and Track, then **Play Multimedia**. Only readable Albums assigned to both the object and Project appear. Models, Characters, Beds, FarmBots and Plantings have this Scene section.
3. Use **Pause**, **Stop**, **Rewind** or **Next Track**. Rewind returns to zero; Next stays within the Album. Closing DetailsCard keeps the Project player; switching Projects or hiding the target's Layer stops it. If the browser blocks playback, click Play explicitly.
4. To use a Character, Take Control of the saved Character, approach the object and enable **Use controlled Character**. For collision Play, configure the object's existing Sensor/contact participation, then **Enable collision playback**. Exit and re-enter to trigger again. Arming is local to this Scene session and does not create a collider or Sensor.
5. A saved Simulation can use that exact Character/target pair, optional **Run to target**, and Multimedia Actions with a related Project Album. Run it in the Project Scene. Play completes when playback starts; consecutive Play/Pause steps execute immediately. Owner Results capture before commands; failed Result saves can be retried without replay. Public runs remain local.

Live media, collision behavior and save/reopen still need Developer acceptance. See the [current checkpoint and verification outline](../releases/v0.30.0.md#october-29--authorized-integration-implementation).

## Project reference photos and Media

In **Admin > Multimedia > Media**, upload a supported image, audio or video file and save. Album is optional.

As the Project owner, open **Project Assets > Multimedia > Reference Media** or the toolbar's **Multimedia** panel. Both list Media assigned directly to the Project and Media assigned in Admin through an active Multimedia module on that Project. A file assigned both ways appears once.

**Save Project** remembers whether the **Multimedia** section in Project Assets is expanded or collapsed.

Select a photo or video to open a floating viewer inside the App. Drag its title bar to move it or its lower-right handle to resize it. You can also focus either handle and use the arrow keys. The viewer stays open while you close the list and work on the Design. Use the viewer's close button, or press Escape while it has focus, to dismiss it.

Choose **Save Project** while the viewer is open to reopen that file with the Project. The photo or video starts loading in the background. Its viewer appears when the Project loading screen clears, with its saved position, size and photo zoom. To keep it closed the next time you open the Project, close the viewer and choose **Save Project** again.

Point at a detail in the photo and roll the mouse wheel up to zoom in or down to zoom out. You can also hold the middle mouse button (button 3) and drag up or down to zoom around the point where you pressed. The **Zoom in** and **Zoom out** buttons change magnification in 25% steps. Use the scrollbars to explore an enlarged photo, or choose **Fit** to see the whole photo again.

Use **Add Media** in Project Assets to attach a library file directly. Removing a direct reference keeps the file in the library. Manage module assignments in the Project's Admin editor. If a module still supplies a file, the file stays visible after its direct reference is removed.
