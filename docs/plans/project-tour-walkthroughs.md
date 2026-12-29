# v0.54.x - Project Tour Walkthroughs

**Highest priority for v0.54.x.** Help Users learn by building, revising and reopening their own Projects. Start with the Walkthrough Library in **Tools > Project Tour**.

### Walkthrough Library

Build one compact chooser with a learning objective, progress and Start or Resume for each available walkthrough. Let Users return to the Library, switch guides and continue the step they left. Preserve the approved spacing, bottom-left pointer toggle and ordered hints. Start with the existing Home Design and 3D Scene content. Split Connected Rooms into its own guide while preserving a route from the first room and the meaning of existing saved steps. Show a walkthrough as available only when its instructions work in the App.

### Walkthrough outcomes

| Walkthrough | What the User can do by the end |
| --- | --- |
| Getting Started | Switch Surface Modes, find Project Assets and Design Properties, and reopen Project Tour. |
| Home Design | Draw and dimension a first room with four Walls, one Floor, a Door and a Window. |
| Connected Rooms | Extend that room using one shared Wall, add a second Floor and connecting Door, and verify the saved [layout](connected-rooms.md). |
| 3D Scene | Choose an environment, place a Model and a Character, frame the Scene and save it. |
| Interior Design | Furnish a room, apply a finish and inspect the result under adjusted lighting. |
| Landscape Design | Shape an outdoor space with terrain, planting and a pathway. |
| Materials & Estimates | Review measured quantities, assign materials and check the resulting cost estimate. |
| Project Versions | Save the original, use Save As to create a private alternative, compare the designs and recover a saved version separately. Verify the original Project number and contents. |

### Shared authoring

Dashboard and Admin use the same ThreeD editor. Signed-in Users manage personal guides, Project owners manage guides visible to authorized collaborators, and Super Admins manage installation-wide guides. Start blank or copy an existing built-in template. Built-ins retain their automatic checks. Custom definitions contain up to twelve steps with allowlisted controls. Custom playback is session-only. Definition saves use a separate revision check and do not change the learner's Project.

### Project ownership

The previous ThreeD route and table name disagree with the Projects sidebar. Use /admin/projects/walkthroughs, permanently redirect the legacy page, and preserve IDs, ownership, revisions, hints and Project progress during the table rename. Verify route selection, breadcrumbs, scope guards and repeat seeding without live writes.

### Admin presentation

Project Edit groups navigation in the header and keeps Project and Weather saves separate. Use the Projects inventory and Setup page as layout references for /admin/projects/walkthroughs. Keep the shared Dashboard editor compact. Verify the header, scope, sortable ID and title, actions, paging, draft retention and narrow widths against Projects. Admin text buttons and fields should use the Projects toolbar height and text size across list, preview, Setup and Steps and Hints. Keep icon actions square. The presentation change leaves ownership and routes intact.

### Installation seed

The new table starts empty. Populate installation scope from the same eight starter definitions used by Add Walkthrough. Preserve matching installation titles, revisions, personal records and Project records. A second run on an unchanged catalog must add nothing. Keep built-in Scene actions, automatic checks and saved Project progress intact.

### Delivery and acceptance

1. **Library first.** Define shared walkthrough and step identifiers, titles, objectives, prerequisites, hints and completion checks. Verify switching and resuming the two existing guides before expanding the catalog.
2. **Guide the action.** Each numbered hint names the control, explains the action and describes the expected result. Match yellow pointers to visible controls without covering instructions. Keep text available when pointers are hidden. Explain how to reveal a missing control.
3. **Recognize progress.** Use actual Project and Scene state for observable tasks. Handle existing work, Undo and invalid attempts. Use explicit confirmation for visual judgments. Advancing the instructions alone must never certify a completed design or successful Save.
4. **Resume by Project.** Preserve the existing saved open state, walkthrough, Home Design step and pointer preference. Track separate walkthrough progress through explicit Save Project and restore it across page visits. All eight guides are approved through Save Project. Test legacy settings, Project isolation and failed saves.
5. **Complete and continue.** Summarize verified outcomes, offer the next appropriate walkthrough and allow replay without resetting Project content. Link relevant verified Learn guides and available demonstration videos.
6. **Verify all eight.** Check desktop and phone, keyboard and touch, both themes, and Save and reopen by Project number. Use actual App captures for documentation. Record mocked evidence and Developer acceptance separately in [v0.54.0 release evidence](../releases/v0.54.0.md).
