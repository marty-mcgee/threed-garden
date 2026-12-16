---
name: threed-project-tour
description: Guide and verify the ThreeD App Project Tour and First Project Experience, including starter ground, public Model and Character placement, Scene review, and Project Save and reload.
---

# ThreeD App Project Tour

Use this skill for onboarding in **Tools → Project Tour**. The outcome is a working starter Scene a standard User can see, save, and reopen. For user-facing names and current controls, read [ThreeD Controls](../../../docs/users/THREED_CONTROLS.md).

## Schema and ownership

- The Tour belongs to the **Design** Top Module, implemented by the `threed` domain. Follow the Project's active Module assignment through `project_threed`. Follow asset membership through `project_assets`. [Project schema](../../../src/libraries/schema/project/index.ts) · [Module architecture](../../../docs/plans/app-module-architecture.md)
- A Character in `threed_characters` references its reusable Model in `threed_models`. A placement in `project_threed_markers` has its own Project, Module, marker ID, typed source reference, and XYZ. For example, a placed Farmer Kathryn copy uses its own Character reference and placement while Farmer Kate remains reusable. Use the existing public Library and copy paths. [Design schema](../../../src/libraries/schema/threed/index.ts)
- Procedural starter ground, 3D camera, 2D plan view, and Tour panel visibility use `project.config.threeDViewState`. Uploaded Ground Map images use `threed_ground_maps`. Terrain definitions and revisions use `threed_terrains` and `threed_terrain_revisions`, with Project placement in `project_terrain_placements`. Imported Environment Models use the Model placement path. [View-state contract](../../../src/libraries/services/threed/markers/project-view-state-core.ts) · [Design schema](../../../src/libraries/schema/threed/index.ts)
- Recompute Scene readiness from the current Project. A saved placement establishes membership and position. Ground availability, asset loading, and layer visibility come from the Scene. **Frame Scene** changes the live view. **Save Project** uses the normal owner-scoped snapshot transaction to persist the view and placements. The Tour needs no separate completion record or migration. [Tour state](../../../src/libraries/services/project/project-tour-core.ts) · [Scene runtime](../../../src/components/map/ThreeDScene.tsx) · [Project Save](../../../src/app/api/project/threed-markers/route.ts)

## Approved walkthrough

1. Open a Project owned by a standard User with an active ThreeD Module. Wait for Scene presentation to finish before starting the Tour.
2. Choose **Flat Grass**, **Flat Soil**, or a lightweight Terrain. Confirm that the visible surface supports placement. An Environment preset may show a background independently of the ground.
3. Place one lightweight Model from **Starter Objects** and one Character through the existing Library flows. Confirm that both appear in 3D at the expected scale and on the intended surface. In **Design** view, check **Fit Plan** and **Zoom to Selection** for the placed Character.
4. In **Review Your Scene**, use **Frame Scene** to check the ground and both assets, then choose **Save Project**. Taking control and moving the Character is optional.
5. Reload and verify the saved ground, both placements, and usable views. Include a fresh Project for the first-run path and an existing Project with saved views when checking restoration. Report offline checks and signed-in browser evidence separately.

If a placed asset appears in Project Assets or on the 2D plan but is missing in 3D, inspect the active ground and collider, layer visibility, asset load status, saved and live positions, scale, and camera framing before changing placement data. Check the Tour with `npm run validate -- project-templates threed-inspectors threed-designs threed-overlay-layout threed-ground-map threed-character-position-save`. Run the signed-in walkthrough on the Developer's running localhost App.
