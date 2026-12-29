# v0.54.x - Connected Rooms

Proposed roadmap following [First Room Experience](../releases/v0.53.0.md). These ten review points form one journey. Choose a combined release version and title after acceptance.

## Connected Rooms goal

Reopen the [first room](../users/THREED_CONTROLS.md#draw-a-connected-room) by Project number. Add a second room on the same Level using an existing Wall. Connect the rooms with a Door, inspect both in 3D, then Save and reopen the same editable Project.

Use the short Wall opposite the existing Door. Keep the original Door and Window on the exterior. Draw three new Walls, extending 2 m outward from each end of the 3 m shared Wall. Trace a separate indoor Floor using the same endpoints.

| Check | First room | Connected rooms |
| --- | --- | --- |
| Centerline footprint | 4 m by 3 m | 6 m by 3 m |
| Distinct Wall endpoints | 4 | 6 |
| Walls | 4 | 7, including one shared Wall |
| Indoor Floors | 12 m² | 12 m² and 6 m² |
| Openings | 1 Door and 1 Window | 2 Doors and 1 Window |

These areas follow the traced polygons. Interior clearances depend on Wall thickness. Confirm shared node IDs and opening hosts independently of what appears on screen.

## Review sequence

| Milestone | Focus | Acceptance |
| --- | --- | --- |
| v0.54.0 | Baseline | Capture the original room, first extension, completed outline and a deliberate near miss at 375 and 1440 CSS pixels in both themes. Compare an endpoint join with a visually similar disconnected edge. Review before UI edits. |
| v0.54.1 | Start from a corner | Find Connect Wall Endpoints. Start at an existing corner and confirm the first new Wall reuses its ID. Cancel an unfinished segment without changing the original room. |
| v0.54.2 | Close the extension | Finish at the other existing endpoint after three new Walls. Stop drawing without retracing the partition. Verify seven Walls and six distinct endpoints. |
| v0.54.3 | Trace the second Floor | With Connect Floor Corners enabled, trace four existing nodes. Select each Floor independently and verify both areas. Undo and Redo affect only the new operation. |
| v0.54.4 | Connect the rooms | Place a Door on the shared Wall. Verify a single cutout from both sides in 3D and preserve both original openings. Test invalid placement and retry. |
| v0.54.5 | Correct the layout | Move a shared corner within valid geometry. Check all three adjoining Walls, both connected Floors and the hosted Door in Design and 3D. Undo, Redo and restore the rectangle. |
| v0.54.6 | Inspect the partition | Select the shared Wall through Project Assets and inspect DetailsCard. Verify the existing estimate suggestion recognizes an interior partition when both indoor Floors touch it. Check the exterior Walls separately. Leave estimates unchanged. |
| v0.54.7 | Save and reopen | Reopen by Project number with a same-name distractor. Compare IDs, coordinates, Floor areas and opening hosts. Edit again and simulate a failed Save. Preserve the draft and last saved geometry. |
| v0.54.8 | Phone and accessibility | Repeat with touch and keyboard where supported. Check focus, labels, dimensions, panel scrolling and Undo in both themes. The phone journey must work without hover or right-click. |
| v0.54.9 | Documentation and acceptance | Update the walkthrough with [actual App captures](../developers/LEARN_ART_IMAGE_REQUIREMENT.md). Record desktop and phone outcomes separately. Resolve reported errors before release preparation. |

## Implementation boundaries

- Start with the existing [Design plan](../../src/components/threed/design/DesignPlan.tsx) and [estimate suggestions](../../src/libraries/services/threed/design/estimate-suggestions.ts). Preserve working interactions. Review one observed issue at a time.
- Use the existing Design document in Project configuration and explicit Save transaction. Preserve stable IDs, authorization, Undo history and the persistent Canvas. No new Room record, automatic Wall splitting, pricing changes or migration is planned.
- Use isolated fixtures and mocked persistence. Follow [validation guidance](../agents/VALIDATION.md), starting with threed-designs, threed-inspectors and threed-home-design-browser. Record fixture evidence, visual review and Developer acceptance separately in [v0.54.0 release evidence](../releases/v0.54.0.md).
