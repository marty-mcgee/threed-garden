# v0.53.x - First Room Experience

Completed roadmap following [First Project Experience](../releases/v0.52.0.md). The milestones are review points for a single combined release. Choose the release version and title after acceptance.

## User goal

Starting from the [Reading room brief](../../src/libraries/services/project/project-templates.ts), draw a 4 m by 3 m rectangle in Design, add an indoor Floor, place a Door on a short Wall and a Window on a long Wall, then inspect the result in 3D. Save the Project explicitly and reopen the same Project number. The room should still be editable.

The dimensions describe the rectangle between Wall centerlines. A Floor drawn through those four corners has a plan area of 12 square metres. This is a geometry check. Clear interior dimensions depend on Wall thickness.

## First review

The [previous journey](first-project-experience.md) verified one Wall. The open question is whether a new user can draw the second Wall at the intended length and tell when the last corner connects. Test the existing tools before proposing a control.

Use an isolated private Project fixture with the current Home Design starting point. Capture the first segment, next corner, open outline and closed outline at 375 and 1440 CSS pixels in both themes. Compare a successful closure with a near miss. Record the displayed units, active tool, available actions and what the user sees in 3D. Check the saved geometry independently of its appearance.

Present the comparison before editing the UI. If a step already works, retain it and move to the next observed difficulty. Review one visual change at a time.

## Review sequence

| Milestone | Focus | Acceptance |
| --- | --- | --- |
| v0.53.0 | Baseline | Review the paired captures and identify the first point where a user cannot predict the result. Record working steps too. |
| v0.53.1 | Dimensions | Find Show Dimensions and confirm the active units. Verify 4 m and 3 m spans in metric and equivalent displayed lengths in Imperial without changing the geometry. |
| v0.53.2 | Connected Walls | Draw four Walls with four shared corners. Check that a near miss remains distinguishable from a connected corner. Cancel an unfinished segment without losing completed work. |
| v0.53.3 | Correct a corner | Move a shared corner and verify both adjoining Walls update in plan and 3D. Undo and Redo restore the expected positions. Return to the rectangle before continuing. |
| v0.53.4 | Indoor Floor | Trace the outline with Connect Floor Corners enabled. Verify one Floor, four shared corners and 12 square metres before rounding. Check that disabling connections preserves independent editing. |
| v0.53.5 | Door and Window | Place each opening on its intended Wall. Check an invalid placement, cancellation and a valid retry. Verify the 3D openings and their Wall associations. |
| v0.53.6 | Inspect in 3D | Find each object through Project Assets and inspect it in DetailsCard. Compare Design and 3D, then return to the same room without losing edits or creating duplicate objects. |
| v0.53.7 | Save and reopen | Reopen by Project number with a same-name distractor. Verify dimensions, shared corners, Floor and both openings. Edit again. A simulated interrupted Save must retain pending work. |
| v0.53.8 | Phone and accessibility | Repeat with touch and keyboard where supported, in both themes. Check focus, scrolling, labels, Undo and Redo. Complete the phone path without right-click or hover. |
| v0.53.9 | Documentation and acceptance | Update [Getting Started](../users/GETTING_STARTED.md) and [ThreeD Controls](../users/THREED_CONTROLS.md) where affected, using real App captures. Record desktop and phone results separately and resolve failures before release preparation. |

## Boundaries and verification

- Keep the existing Design editor, Project Assets, DetailsCard, persistent Scene and explicit Project Save. Preserve object IDs, unit conversion, Level locks, shared geometry, history, visibility and access rules.
- Reading room remains an editable brief. Automatic room generation, new storage, pricing and billing changes are outside this proposal.
- Follow the [validation ladder](../agents/VALIDATION.md). Start with threed-designs, threed-inspectors and threed-home-design-browser. Add focused assertions for reproduced failures. Use mocked persistence for creation, interruption and recovery checks.
- Keep comparisons local. Follow the [Learn Art requirement](../developers/LEARN_ART_IMAGE_REQUIREMENT.md) for guide images. Record observed behavior, fixture results and Developer acceptance separately in [the release record](../releases/v0.53.0.md).
