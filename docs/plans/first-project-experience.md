# v0.52.x - First Project Experience

Completed roadmap following [v0.51.0](../releases/v0.51.0.md). Review one change at a time. Milestones are review points. See the combined [v0.52.0 release record](../releases/v0.52.0.md).

## Goal

A first-time user can start from Home, create a private Home Design Project, draw a Wall, change its Height in DetailsCard, save, and verify that Height after reopening the same Project. They can explain what the sample provided and what they created themselves.

## First review

The [Getting Started guide](../users/GETTING_STARTED.md) explains that Reading room supplies a brief and the user draws the walls. Check whether someone can predict that from the form alone. Treat confusion as a question to test. Preserve existing controls that already work.

Capture the Home action, signed-in Dashboard creation form, sample selection and first Design view at 375 and 1440 CSS pixels in both themes. Compare the form before and after choosing the sample. Use the existing [entry links](../../src/libraries/config/app-links.ts) and [template definitions](../../src/libraries/services/project/project-templates.ts). Record the exact labels, expected outcome, observed result and first point of hesitation. Use isolated fixtures for creation. Keep private data out of captures.

Present the baseline for review before editing the UI. If the sample is already clear, move to the first observed obstacle. If a wording change is warranted, try ?This fills in the name and description. You draw the walls in Design.?

## Review sequence

| Milestone | Focus | Acceptance |
| --- | --- | --- |
| v0.52.0 | Baseline | Review the paired captures and identify one improvement or record that the current step works. |
| v0.52.1 | Home and Learn | Distinguish Create Your First Project from the walkthrough. Both entry points reach the intended destination by keyboard and touch. |
| v0.52.2 | Sign In and Sign Up | Preserve first-project intent through authentication. Ordinary sign-in still follows its usual destination. Refresh and Back never create a Project. |
| v0.52.3 | Template and sample | Home Design selects ThreeD Starter. Users can predict what Reading room fills in. Existing typed values survive sample interaction. |
| v0.52.4 | Create and open | Users can identify the Project name and visibility before submitting. Check cancellation, double activation and failed creation with fixtures. Verify one Project on success. |
| v0.52.5 | First Design view | Find Wall and Project Tour without blocking the canvas. Returning owners can resume existing Projects without repeating onboarding. |
| v0.52.6 | First edit | Draw a Wall, select it through Project Assets, change Height in DetailsCard and verify the 3D result. Check Undo and Redo. Include a touch path without right-click. |
| v0.52.7 | Save and reopen | Confirm Save, reopen the same Project number from Dashboard and verify Height. Repeat with a same-name distractor. An interrupted save retains pending edits. |
| v0.52.8 | Accessibility and regression | Repeat at narrow and wide widths in both themes. Check focus, readable labels, touch targets, and access to public demos and shared Projects without owner actions. |
| v0.52.9 | Guides and acceptance | Update affected guides with actual App screens. Record desktop and phone results separately and resolve outstanding failures before proposing a combined release. |

## Scope and evidence

- Keep the existing Dashboard, Scene, Project Tour, DetailsCard and explicit Project Save flow. Preserve Project permissions, visibility defaults, saved state and renderer ownership.
- No automatic geometry, onboarding storage, tracking, billing changes or new access rules. Keep the work within the existing Design workflow.
- Follow the [validation ladder](../agents/VALIDATION.md). Use focused Dashboard discovery, Scene route, Design, inspector and navigation checks where affected. Record fixture results separately from signed-in Test observations and Developer acceptance.
- Follow the [Learn Art requirement](../developers/LEARN_ART_IMAGE_REQUIREMENT.md). Keep review comparisons local. Record implementation checks in [unreleased work](../releases/unreleased.md) until a release is assigned.
