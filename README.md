# 🥕 ThreeD App

Design a space in 2D, explore it in 3D and put its Characters in motion. In [ThreeD App](https://threedgarden.com/), a Project brings your plan, reusable Models and interactive Scene together. Draw a house from a reference plan, lay out a garden or run a sequence of soccer drills.

[![Repository validation](https://github.com/marty-mcgee/threed-garden/actions/workflows/validation.yml/badge.svg?branch=main)](https://github.com/marty-mcgee/threed-garden/actions/workflows/validation.yml)
![License: MIT](https://img.shields.io/badge/License-MIT-22c55e)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=61DAFB)
![Three.js](https://img.shields.io/badge/Three.js-111827?logo=threedotjs&logoColor=white)

**[🎮 Explore the demo](https://threedgarden.com/dashboard/scene?projectId=20&view=design)** · **[📚 Learn ThreeD](https://threedgarden.com/learn)** · **[🚀 Create your first Project](https://threedgarden.com/learn/first-project)** · **[💻 Install ThreeD Locally](#run-locally)**

[Latest features](#latest-features) · [Scenarios](#simulations) · [Animation mappings](#characters) · [Why build with ThreeD App?](#why-build-with-threed-app) · [Structural basics](#structural-basics) · [Modules](#modules)

[![Inglenook Home Design with the blue house and decks above the 2D plan. Project Assets lists window and door counts, wall lengths and surface areas.](docs/images/2026-12-25/inglenook-design-material-quantities.png)](docs/images/2026-12-25/inglenook-design-material-quantities.png)

*Project 20 · Design view · December 25, 2026. The house, floor plan and Material Quantities report share one Project.* [Full size](docs/images/2026-12-25/inglenook-design-material-quantities.png)

## Latest features

### Measure a Design in v0.46.7

Open [Inglenook Home Design](https://threedgarden.com/dashboard/scene?projectId=20&view=design) and expand **Project Assets → Material Quantities**. Choose **Entire Project** or a single Level, then expand a quantity to see which objects contribute to it. The report includes hidden objects and deducts openings from wall and roof areas. [How measurements work](docs/users/THREED_CONTROLS.md#material-quantities)

For the estimating tools in v0.47.5, follow the [Materials & Estimates walkthroughs](docs/users/materials-estimates/README.md). Use a measured floor to price an order, check a budget and compare revisions before saving a PDF.

### First Projects and sharing in v0.44.x

- **Build your first Scene.** Start a private ThreeD Starter Project, then open **Tools → Project Tour** to choose an environment, place a Model and Character, and try Character controls. New Projects open in **Design** with the Simulations overlay hidden until you open **Tools → Simulations**. [First Project walkthrough](https://threedgarden.com/learn/first-project) · [v0.44.0 release notes](docs/releases/v0.44.0.md)
- **Share a Project.** Choose **Share Project** from the Project menu to invite a Contributor or Editor or grant 30 minutes of read-only Temporary Support for a private Project. Recipients accept invitations in **Admin → Projects → Project Invitations**. Ongoing access appears under **Shared With Me**. [v0.44.1 release notes](docs/releases/v0.44.1.md)
- **Inspect shared assets.** Use **Open DetailsCard** in a shared Scene to inspect a Model, Character, Bed, Planting, or FarmBot and zoom to it. [v0.44.2 release notes](docs/releases/v0.44.2.md)

- **Set up a fresh installation.** The browser installer creates the first Super Admin session and offers **Admin Login** when setup is already complete. Run separate installations for development and TEST. [Installation Process](#-installation-process) · [v0.44.8 release notes](docs/releases/v0.44.8.md)

### Scene, demos, and signup in v0.43.x

- **Scene and physics.** Switch Surface Modes with a fade. **Scene Setup → Show Graphics Backend Label** shows whether the Canvas is using WebGPU or WebGL 2. The label defaults to Off and saves per Project. Run + Kick has smoother transitions and configurable **Target Handoff**. Physics Sensors support goal setup, direction checks, and entry counts. The Character DetailsCard combines placement and movement settings under **Position + Physics**. [Character DetailsCard](docs/releases/v0.43.9.md) · [Platform](docs/releases/v0.43.0.md) · [Target Handoff](docs/releases/v0.43.7.md) · [Physics Sensors](docs/releases/v0.43.8.md)
- **Playwright demos.** Find the Inglenook Home Design and sequential Soccer walkthroughs in ThreeD Learn. The Multimedia demo album also has the simultaneous Soccer run. Published recordings appear as Reference Media in their Projects. The developer capture workflow exports H.264 MP4 and WebP posters. [Project Video Walkthroughs](https://threedgarden.com/learn/guides/project-video-walkthroughs) · [Demo album](https://threedgarden.com/dashboard/multimedia?albumId=29) · [Capture setup](docs/developers/LOCAL_DEVELOPMENT.md#browser-captures)
- **Public signup.** Cloudflare Turnstile and shared rate limits protect signup, with Resend email-code verification when enabled. Super Admin access requires an active, non-deleted account with a verified email. [Signup protection](docs/releases/v0.43.10.md) · [Email verification](docs/releases/v0.43.11.md) · [Account access](docs/releases/v0.43.12.md)
- **Developer setup.** Bootstrap an empty development database with `npm run db:bootstrap`. Production builds run independently of the App server. [Fresh database setup](docs/developers/LOCAL_DEVELOPMENT.md#fresh-developer-database)

### Subscriber catalog and Stripe Billing in v0.42.12

[Plans + Pricing](https://threedgarden.com/plans) lists approved recurring prices and lets signed-in subscribers review or change their plans. New subscriptions and plan changes use Stripe Checkout or the Stripe customer portal. **My Account** brings together saved work and personal preferences. **Billing Reports** summarizes Projects, Simulation outcomes, tracked Scenario runs, and recorded Model File sizes.

Super Admins can expand **Manage Prices** in **Admin → Billing → Plans** to publish or unpublish individual Stripe prices. The selected **Stripe Environment** controls which Test or Live prices and customer links are used. Stripe Account IDs come from server configuration. Plans + Pricing, checkout, and plan changes all enforce price approval. [Billing and Plans guide](docs/users/ADMIN_GUIDE.md#set-up-billing-for-a-user) · [v0.42.12 release notes](docs/releases/v0.42.12.md)

### Project Setup and collaboration in v0.42.x

**New Project** and **Edit Project** share a Setup layout for project details, ThreeD, Multimedia, and Traffic Modules, coordinate calibration, scene appearance, and Weather Settings. Disabling a Module preserves its data. Dashboard lists the signed-in user's Projects first and groups other public Projects under **Public Projects**. [Project Setup and access](docs/releases/v0.42.11.md)

Super Admins can grant Contributor or Editor access to one Project or All Projects. Project-specific grants take precedence. New accounts start with the User role, App Settings require Admin or Super Admin, and the Admin Users module requires Super Admin. [Project collaboration](docs/releases/v0.42.6.md) · [Account and authorization updates](docs/releases/v0.42.9.md)


### Scene rendering in v0.41.x

**Shipped in v0.41.0.** The 3D Scene and Model previews moved to the React Three Fiber 10 and Drei 11 prerelease lines. Ground Map images retain their photographic colors, and shadows update when needed. Saving a Project keeps loaded FBX geometry and textures in place when their inputs are unchanged. In the 2D Design plan, a Model keeps its last valid top view while its bounds update. Models without a saved top view can generate one with WebGPU or WebGL. [Release details](docs/releases/v0.41.0.md)

**Physics.** Rapier remains the Scene physics engine, with React Three Rapier 2.2.0 and Ecctrl 2.0.2. In release testing, all six Characters in Project 21 reached and kicked the ball both at normal render cadence and with 115 ms between rendered frames. The team evaluated Jolt in isolation and chose to continue with Rapier. [Jolt evaluation](docs/plans/v0.41.1-jolt.md)

**Planned for v0.41.x.** The next integration target is a published Fiber 10 beta. Qualification includes a clean install with compatible companion libraries, replaying the six-character Scenario, and checking ground contact on raised fields and at edges. The roadmap also covers Project switching, object removal, and dragging while geometry updates. [v0.41.x roadmap](docs/plans/v0.41.x.md)

### Replay a Scenario in one click

Project 21’s **Soccer Run + Kick** plays six Simulations in order. Each Character uses **Run to target** to approach **Soccer Ball: Generic 1k** at its current position, then attempts **Kick ball (foot contact)**.

[![Six Characters face the ball at midfield. The Simulations panel offers two saved Soccer Run + Kick Scenarios.](docs/images/2026-12-25/soccer-saved-scenarios.png)](docs/images/2026-12-25/soccer-saved-scenarios.png)

*Project 21 · 3D view · December 25, 2026. Under Saved Scenarios, choose Soccer Run + Kick for one Character at a time or the simultaneous version for all six.* [Full size](docs/images/2026-12-25/soccer-saved-scenarios.png)

Build and run a draft in the Scene, or save it by name for replay. Project owners can open each Simulation’s Result to check whether the Character reached the ball and made foot contact. [Build and run a sequence](#simulations)

### See which animation an Action uses

Inspect shared defaults in **Edit Model → Animations**. Open **Characters → Animations & Preview** to see what plays for an individual Character. Each Action shows the clip selected for that rig, how the App chose it, or why playback is unavailable. [Preview and copy mappings](#characters)

### Design a Deck and Railing

Draw a Deck footprint on an unlocked Level and inspect it in the 3D Scene. **Top elevation above Level** positions the decking. **Post height** measures down from its underside and defaults to 36 inches. A separate **Railing** follows two endpoints and can rise along Stairs. Follow the [illustrated Deck and Railing walkthrough](https://threedgarden.com/learn/first-project#deck-and-railing).

### Choose what to duplicate

For a Project copy, choose whether to include unsaved Scene edits. Saved Scenarios in the new Project refer to its own copies of the Simulations, in the original order.

| Where | Action | What the copy contains |
| --- | --- | --- |
| Project Scene | Save As: New Version | The current Project, including your unsaved Scene edits. Use this to try a different layout. |
| Admin Projects | Duplicate | The last saved Project. Use this to start from an existing design. |
| Placed Model’s DetailsCard | Duplicate Model | Another placement of the same Library Model in the current Project. |
| Admin Models, Characters or Terrains | Duplicate from the list or editor | An independently editable copy of the saved record. Model copies reuse stored files, Characters keep their Model links, and Terrains start at revision 1. |
| 2D Design Canvas | Duplicate Selection | Copies selected architecture, including openings hosted by selected Walls or Roofs. |
| Design Properties → Levels | Duplicate Level | Copies the Level’s objects and hosted openings to a new Level at the elevation you choose. |

![Duplicate Level dialog with fields for the new Level](public/learn/screenshots/duplicate-level-dialog.webp)

See the [release history](docs/releases/README.md) for version-specific changes and verification.

## Why build with ThreeD App?

ThreeD App connects a browser-based 3D workspace to account management, asset libraries, typed APIs and a Postgres database. You can trace a feature from its schema and Admin editor to its behavior in a Project Scene.

| Developer need | What the repository provides |
| --- | --- |
| Build a product around 3D content | A Next.js application with Admin CRUD, Project workflows, reusable Models, and a browser Scene, ready to study and adapt together. |
| Keep plans, maps, and 3D views connected | A Project-owned workspace with shared assets, selection, architecture, and explicit Save/load across supported views. |
| Extend a domain without guessing where code belongs | TypeScript contracts, Drizzle schemas, server services, API routes, and domain components organized under established owners. |
| Reuse interaction and presentation patterns | shadcn/ui components, theme support, configurable Module icons/colors, green creation buttons, and existing loading, error, draft, and Save/Discard flows. |
| Add behavior to reusable assets | Shared Model mappings, Character overrides, ordered Scenarios and per-Simulation Results. |
| Check changes before involving live systems | A focused validation runner and offline fixtures for ownership, persistence boundaries, UI state, assets, and Scene behavior. |
| Customize and distribute the application | MIT-licensed application code. Third-party assets retain their own licenses. |

Start with one existing Module as a reference, follow its schema-to-service-to-UI path, and extend the smallest relevant boundary. The [architecture guide](docs/developers/ARCHITECTURE.md), [data model](docs/developers/DATA_MODEL.md), and [API guide](docs/developers/API_GUIDE.md) provide deeper context.

## 👥 Who is ThreeD for?

| For… | Explore… |
| --- | --- |
| 🌿 Landscape designers and garden planners | Arrange a proposed outdoor space and explain it through plans and 3D views |
| 🏡 People exploring building concepts | Sketch supported architecture and inspect it alongside placed Models |
| 🧩 Product suppliers and content creators | Organize reusable assets and present them in a configured Scene |
| 🎓 Educators and learners | Explore Characters, supported physical interactions, and captured Simulation Results |
| 💻 Developers and open-source contributors | Extend a React, TypeScript, and Three.js application with documented module boundaries |

## ✨ What can you create?

| Your goal | Start with |
| --- | --- |
| 🏡 Sketch a building and inspect it in 3D | **Design** — walls, floors, openings, levels, and roofs |
| 🌱 Arrange a garden or farm scene | **Projects** — Beds, Plantings, Models, and geographic context |
| 🧩 Organize and reuse 3D assets | **Models** — Files, Textures, Categories, and previews |
| 🚶 Explore an animated world | **Characters** — animation mappings, movement, and supported Actions |
| ⚽ Run an interactive example | **Scenarios** — ordered Simulations, optional Sensor observations and individual Results |
| 🎵 Browse and play content | **Multimedia** — Albums, Tracks, Lyrics, Media, Links, and Speech |

<a id="try-threed"></a>
## 🎮 Try ThreeD

Open [Project 20 in Design view](https://threedgarden.com/dashboard/scene?projectId=20&view=design) to explore the house and its plan. To build your own, follow the [first Project walkthrough](https://threedgarden.com/learn/first-project).

1. Sign in with an existing account and create or open a Project you own.
2. Choose **Design** to draw supported architecture, or inspect the Project's existing content.
3. Browse the **Model Library**, inspect an eligible Model, and place an instance.
4. Switch between **Design, 3D, 2D, and Combined** views to inspect the same Project.
5. Choose **Save ThreeD Project**, then reopen the Project to check your changes.

New account registration is currently paused. Public visitors can explore eligible Projects and run supported Simulations locally. Project owners can save Scene edits and review private Results. [Getting started](docs/users/GETTING_STARTED.md) · [Dashboard guide](docs/users/DASHBOARD_GUIDE.md)

## 💡 Project ideas

| Example | What to combine | Explore the workflow |
| --- | --- | --- |
| 🌱 Landscape concept | Beds, Plantings, reusable Models, and geographic context | [Projects and maps](#projects) |
| 🏡 Building concept | Editable architecture, placed Models, and linked plan/3D views | [Design and Architecture](#design) |
| 🧩 Product scene | An organized asset collection and selected Project placements | [Models and Files](#models) |
| ⚽ Soccer drill | A Scenario that sends several Characters to the same ball in turn | [Scenarios and Simulations](#simulations) |
| 🎵 Content collection | Albums, artwork, audio/video, and related Links | [Multimedia](#multimedia) |

<details>
<summary>Supporting illustration: how reusable Models connect to Project views</summary>

![Conceptual ThreeD App workflow showing reusable Models placed in a Project with linked 2D Design and 3D Scene views](docs/images/illustrations/project-workflow.svg)

*A conceptual workflow: place reusable Models into a Project, design in 2D, and explore the same workspace in 3D.*

[More supporting illustrations: Model placements, Assembly Groups and Project Save](docs/images/illustrations/README.md).

</details>

## Structural basics

[![Learn Data Structure explorer with cards for Design, Multimedia, Traffic, Billing and Learn above the searchable table catalog.](docs/images/2026-12-25/learn-data-structure.png)](docs/images/2026-12-25/learn-data-structure.png)

*Learn · Data Structure · December 25, 2026. Select a Top Module to explore the tables it owns.* [Full size](docs/images/2026-12-25/learn-data-structure.png)

**ThreeD, Multimedia, Traffic, Billing, and Learn** are the five peer Top Modules. Each owns its sub-modules and records. The schemas define the many-to-many relationships between Modules. [Module architecture](docs/plans/app-module-architecture.md)

**A Project is the workspace boundary.** Reusable Models, Characters, garden records, and other content are managed in their Modules, then assigned or placed in Projects. Design architecture belongs to its Project. A catalog Model and a placed Model instance have separate identities.

| Surface or layer | Responsibility |
| --- | --- |
| **Home and Learn** | Public introduction, demo, featured content, and guided workflows. |
| **Admin** | Create and manage records, configure Projects, prepare assets, and manage accounts and shared settings according to your role. |
| **Dashboard** | Open Projects, use the Scene and maps, browse Multimedia, and explore configured data. The main Scene route is `/dashboard/scene`. |
| **API and services** | Validate requests, enforce authentication and ownership, and coordinate persistence and integrations. |
| **Database and storage** | Drizzle defines relational data in Postgres; existing Blob/S3 integrations handle their respective assets and media. |

### Repository layout

```text
src/
  app/
    admin/             Admin pages and layouts
    dashboard/         Project workspace and discovery pages
    api/               Server API routes
    auth/              Sign-in and signup pages
    learn/             Guided learning pages
  components/
    admin/             Module CRUD and shared Admin presentation
    map/               Active Scene, maps, and DetailsCard
    threed/            Specialized ThreeD and Design components
    multimedia/        Shared content and playback components
    settings/          Global and personal Settings providers/UI
    ui/                Shared shadcn/ui components
  libraries/
    auth/              NextAuth and App account creation
    drizzle/           Drizzle CLI configuration
    schema/            Drizzle schemas and relationships
    services/          Domain logic and integration boundaries
    db/                Database client
    config/            Typed configuration and Module definitions
    stores/            Shared client state
    types/             Shared TypeScript contracts
    scripts/           Validation, import, and maintenance tools
public/                Public static assets
docs/                  User guides, developer contracts, and releases
```

### Where to extend the App

- **Add or evolve a Module.** Start with the record and its relationships in `src/libraries/schema`. Follow the ownership checks through the service and API route, then connect the Admin editor, Dashboard view and navigation.
- **Change Admin presentation.** Follow the [ThreeD Admin Page Blueprint](docs/agents/skills/apply-threed-admin-page-blueprint/SKILL.md) and reuse [AdminWorkspaceHeader](src/components/admin/layout/AdminWorkspaceHeader.tsx), the [navigation configuration](src/components/admin/layout/admin-navigation.ts), [Module appearance definitions](src/libraries/config/module-appearance.ts), and the shared [Button](src/components/ui/button.tsx). Creation buttons use the green `success` variant. Sidebar entries use ordinary navigation styling.
- **Extend the Project workspace.** Start with the [Scene page](src/app/dashboard/scene/page.tsx), [UnifiedMapView](src/components/map/UnifiedMapView.tsx), and [ThreeDScene](src/components/map/ThreeDScene.tsx). Use the existing Project snapshot transaction for supported Save/load changes.
- **Add an integration.** Follow its domain service boundary. The provider-neutral ThreeD MQTT layer and separate FarmBot adapter illustrate how transport and provider behavior stay separate.
- **Validate a change.** Inspect `src/libraries/scripts/validate.mjs`, run the relevant focused tasks, and use the [validation guide](docs/agents/VALIDATION.md) for broader checks.

The active Scene keeps one Canvas/Rapier world during normal editing, with stable Runtime Marker owners. GardenCharacter and EcctrlCharacter retain separate movement paths. Those boundaries let UI and data work evolve while preserving the owners of rendering, physics, and animation resources.

<a id="modules"></a>
## 🧭 Explore the modules

[🌍 Projects](#projects) · [📐 Design](#design) · [🧩 Models](#models) · [🏗 Builder](#builder) · [🚶 Characters](#characters) · [⚽ Scenarios and Simulations](#simulations) · [🌱 Garden and FarmBot](#garden) · [🎵 Multimedia](#multimedia) · [🚦 Traffic](#traffic) · [📚 Learn](#learn) · [⚙ Admin](#admin)

<a id="projects"></a>
## 🌍 Projects, Scenes, and Maps

A **Project** brings enabled modules and assigned assets into a shared workspace. Use Dashboard to compose and explore; use Admin to manage reusable records and configuration.

- **Design** pairs the editable 2D plan with the Scene. **3D** shows the Scene, **2D** shows the geographic map, and **Combined** shows the Scene and map together.
- Place and inspect Models, Characters, Beds, Plantings, and FarmBots.
- Find content in Project Assets and use the Scene visibility controls to choose what appears.
- Open a Model's **DetailsCard** for supported placement, appearance, movement, and inspection controls.
- Use **Scene → Scene Setup** to configure the Ground Map, lighting and Environment Model. Choose **Add → Terrain** to place a saved Terrain revision.
- Use **Save ThreeD Project** to keep the workspace and Design together. **Save As: New Version** opens a new private Project with your current edits.

**Learn more:** [Dashboard guide](docs/users/DASHBOARD_GUIDE.md) · [Align a ground map](https://threedgarden.com/learn/guides/ground-map) · [Ground Maps](docs/users/THREED_GROUND_MAPS.md) · [Scene controls](docs/users/THREED_CONTROLS.md)

<a id="design"></a>
## 📐 Design and Architecture

Draw a flat plan and see its corresponding architecture in the Project's 3D Scene. Save the architectural content with your Project and reopen it for further editing.

[![Inglenook Home Design in 3D with a gabled roof, front steps and wooden decks wrapping around the blue house.](docs/images/2026-12-25/inglenook-house-and-decks.png)](docs/images/2026-12-25/inglenook-house-and-decks.png)

*Project 20 · 3D view · December 25, 2026. Switch from Design to 3D to inspect how the decks and stairs meet the house.* [Full size](docs/images/2026-12-25/inglenook-house-and-decks.png)

- Keep a reference plan open beside the Scene while you draw Walls and Floors. Use rulers, snapping, measurements and Undo/Redo to refine the plan.
- Place Doors, Windows and Wall Cutouts. Edit an opening in the Wall elevation. Add Skylights or Cutouts to flat, shed and gable Roofs.
- Drag Stair outline points, set the start and end elevations, and adjust step length and maximum step height. Draw Decks, Railings, Patios and Driveways.
- Lock, hide or duplicate a Level. Use **Move to Level** to transfer objects between elevations. Walls and Roofs carry their hosted openings with them.
- Apply colors, Textures and transparency to individual objects. Use calibrated top-view images for placed Models.
- Export a Design as JSON. On import, review the plan and choose whether to merge it with or replace the current architecture.

Project measurement preferences support Imperial and Metric presentation. See [Current scope](#current-scope) for architectural boundaries.

**Learn more:** [Draw a room](https://threedgarden.com/learn/guides/draw-room) · [Design controls](docs/users/THREED_CONTROLS.md#2d-design-tools-and-navigation) · [ThreeD Designs](docs/developers/THREED_DESIGNS.md) · [Architecture capabilities and planned extensions](docs/plans/design-architecture-capabilities.md)

<a id="models"></a>
## 🧩 Models, Files, and Textures

<details>
<summary>Supporting illustration: Model Files, Materials and preview images</summary>

![Geometry and supporting files, Materials, loaded Model preview, Library thumbnail and Top View image have separate jobs.](public/learn/illustrations/model-files.svg)

*Conceptual illustration: Inspect the actual loaded Model as well as its saved files and images.*

</details>

Keep reusable **Models** separate from the instances placed in your Projects.

- Import supported **FBX, GLB, GLTF, and OBJ/MTL** assets.
- Select the **Primary** geometry File from the Model’s attachments. **Geometry → Source** chooses saved Model geometry, a procedural Shape or a Character rig. Switching sources keeps the Files, Textures, rig and animation settings.
- Convert an STL to one GLB or import selected parts as an **Assembly Group**. Use **Add → Assembly Group** in the Scene to place its Models as independently editable instances. [STL import](docs/developers/THREED_MODEL_ADMIN.md#import-an-stl-as-a-reusable-model) · [Assembly JSON import](docs/developers/THREED_ASSEMBLY_JSON_IMPORT.md)
- Set shared animation defaults for rigged Models in **Edit Model → Animations**. [How the App selects a clip](#characters)
- Review dependency/readiness information and inspect individual assets in previews.
- Organize Models with hierarchical **Categories** and supported bulk operations.
- Assign reusable **Textures**, including supported base-color, normal, roughness, metallic, occlusion, and emissive channels.
- Use preview Fit/Reset and supported transparent PNG captures.
- Add owned Model top-view PNGs for calibrated representation in the Design plan.
- Inspect embedded GLB/GLTF images and explicitly register selected images as owned Texture/File assets.
- Inspect a reusable asset in the Library, then place an instance into a Project.

Check file readiness and previews before placing imported assets. Compatibility depends on source geometry, rigs, materials, and available dependencies.

**Learn more:** [Place a Model](https://threedgarden.com/learn/guides/add-model) · [Model administration](docs/developers/THREED_MODEL_ADMIN.md) · [Model runtime API](docs/developers/THREED_MODEL_RUNTIME_API.md) · [OBJ/MTL import](docs/developers/THREED_LEGACY_OBJ_IMPORT.md)

<a id="builder"></a>
## 🏗 Model Builder

Model Builder generates a Cottage with procedural Textures and transparent glazing.

1. Set the dimensions in inches and choose **Generate Preview**. Regenerate after changing a dimension.
2. Use **Download GLB** to export the geometry in metres or **Download Manifest** to keep the generation settings. **Export 2D Image** captures a thumbnail.
3. Choose **Save as New Model** to create a private, inactive Library Model with its primary File and reusable Textures. Review and activate it before placing it in a Project.

**Learn more:** [Model Builder guide](docs/developers/THREED_MODEL_BUILDER.md)

<a id="characters"></a>
## 🚶 Characters, Animations, and Actions

Bring Scenes to life with supported rigged Models, assigned animations, and interactive controls.

- Use supported idle, walk, run, turning, and task animations where compatible clips exist.
- Take or release control through DetailsCard; supported controlled Characters use **WASD** movement.
- Let configured Characters move autonomously.
- Trigger supported Actions such as Water and Pick Fruit when their prerequisites are met.
- Inspect placement, physics, Sensors, and available Actions through the existing interface.

### Which clip plays?

The App checks each Action in the following order. The first saved mapping wins. **Disabled** at that level stops playback.

| Priority | Source | Where to inspect or change it |
| --- | --- | --- |
| 1 | Character override | **Admin → ThreeD → Characters → Animations & Preview**. **Save to Character** applies to this Character. |
| 2 | Shared Model default | **Admin → ThreeD → Models → Edit Model → Animations**. **Save to Model** applies to Characters that inherit this Action. |
| 3 | Built-in App rules | With neither mapping saved, the App looks for a compatible clip on the rig or in an eligible animation bundle. Expand **Rules for Run** to inspect the search and substitutions for Run. |

**Inherit Model mapping** clears the Character’s override when saved. For example, if Farmer Kate inherits **Kick - Right Foot**, changing that clip on her Model also changes her kick. If she has her own **Walk** mapping, the Model’s Walk setting has no effect on her.

To check a Run + Kick Simulation, select **Controlled Character** under **Action mappings** and preview **Run**. If Run is missing or repeats Walk, compatible rigs can use the bundled running clip. Select **Autonomous Character** to check Garden behavior. Reload the Scene after saving and run the Simulation to verify foot contact.

**Animation Mapping Presets** copy saved Library clip references and Disabled settings, including inherited Model mappings. Automatic choices are evaluated on each destination rig. To reproduce an automatic choice, save the matching Library clip before making the preset. Review which Actions will be applied or skipped, then preview the destination Character. [Admin mapping guide](docs/users/ADMIN_GUIDE.md#inspect-and-copy-character-animation-mappings)

**Learn more:** [Try Character actions](https://threedgarden.com/learn/guides/character-actions) · [Character guide](docs/developers/THREED_CHARACTERS.md) · [Animation library](docs/developers/THREED_ANIMATIONS_LIBRARY.md) · [User controls](docs/users/THREED_CONTROLS.md)

<a id="simulations"></a>
## ⚽ Physics, Sensors, Scenarios, and Simulations

A **Scenario** groups saved Simulations in playback order. Each **Simulation** defines its own participants, target and ordered Actions.

| Feature set | Role |
| --- | --- |
| **Physics** | Runtime collisions and supported movement/interactions |
| **Sensors** | Configured observations, contacts, and counters |
| **Scenarios** | **Run Scenario** plays a sequence. Optional Soccer and Farming guides help with setup. |
| **Simulations** | **Run Simulation** plays one saved set of supported Actions. |
| **Results** | Read-only reports of individual attempts, Action outcomes and selected Sensor observations. |

### Build a Run + Kick sequence

1. Place and save a movable Character and ball in the Project. In **Admin → ThreeD → Simulations**, create an active Simulation with **Run to target** followed by **Kick ball (foot contact)**. Use the same Character and ball for both Actions. Repeat for each Character.
2. In the Scene, open **Tools → Scenarios → New Scenario**. Add entries from **Available Simulations**, repeat any you want to run again, and use the arrows to set their order.
3. Select **Run Scenario** to try the draft. To keep it, enter a name and select **Save Scenario**. Replay it from **Tools → Scenarios** or the **Saved Scenarios** buttons under **Tools → Simulations**.
4. Follow the sequence as it runs. Character and ball positions carry forward between steps. As the Project owner, open the Result link on each completed step to review its outcome.

**Goal tracking is optional.** A kick registers on foot contact. To count goals, select the stationary Soccer Field in **Project Assets** and place a Sensor across each goal mouth. On both Sensors, choose **Count Entries**, **Detect → Movable balls** and the same Sensor Group, then **Save Sensor**. Select the group under **Field and goal tracking** and open the field guide. Roll the ball into each goal to test its counter.

To aim a kick, select a **Goal Sensor** on the Simulation’s **Kick ball** Action and choose **Towards** or **Away From**. To track both goals, assign two ball-entry counters to each Character’s Simulation. The Scenario’s **Character Goal Sensors** list shows which assignments still need attention. [Project 21 walkthrough](docs/help/soccer-scenarios-and-simulations.md)

[Scenario setup and replay](docs/help/threed-scenarios.md) · [Supported Actions and Results](docs/help/threed-simulations.md)

**Developer references** · [Simulation execution](docs/developers/THREED_SIMULATIONS.md) · [Physics and Sensors](docs/developers/THREED_PHYSICS_SENSORS.md)

<a id="garden"></a>
## 🌱 Garden Planning and FarmBot

Build a garden context using Plants, Beds, Plantings, and related records, then bring assigned assets into a Project.

- Name and reorder Plantings in Admin, then arrange assigned Beds and Plantings in the Project. [Reorder Plantings](docs/users/ADMIN_GUIDE.md#reorder-plantings)
- Record Tasks, Waterings and Harvests, and review harvest trends.
- Reuse FarmBot component Models and compose local Assembly drafts with relative transforms and JSON import/export.
- Configure owner-scoped FarmBot connections and inspect read-only status, timestamps, and device position.
- Present relevant FarmBot observations in the Scene, DetailsCard, and Scenario guidance.

**Physical FarmBot commands remain disabled.** Read-only connectivity and simulated Actions do not authorize movement, watering, or other hardware commands.

**Learn more:** [Admin guide](docs/users/ADMIN_GUIDE.md) · [FarmBot integration](docs/developers/FARMBOT_INTEGRATION.md) · [Read-only MQTT worker](docs/developers/FARMBOT_MQTT_WORKER.md)

<a id="multimedia"></a>
## 🎵 Multimedia

Keep reference photos and videos in Project Assets without assigning them to an Album. Open a reference in a resizable viewer alongside your Design, zoom into an image, and save the Project to restore the open viewer later.

![Dashboard Multimedia with Album artwork and playback controls on the left, a waveform and nine-track list on the right, and more Albums below.](docs/images/v0.40.1/dashboard-multimedia-player.png)

*Dashboard → Multimedia, December 2, 2026. “Eleven” by Marty McGee is selected and paused at 0:00. Use the tabs above the Track List to explore Links, Media and Lyrics.* [View full-size screenshot](docs/images/v0.40.1/dashboard-multimedia-player.png)

<details>
<summary>Supporting illustration: Project Album selection and playback</summary>

![A Project Assets Album opens one Project Multimedia overlay with Track selection and playback controls.](public/learn/illustrations/project-multimedia.svg)

*Conceptual illustration: Project Assets and the Multimedia overlay share Album and Track selection.*

</details>

Browse a content library and use the shared Dashboard Player for supported audio and video.

- **Albums:** organize collections, artwork, and related content.
- **Tracks:** browse ordered content and open direct Album/Track URLs.
- **Lyrics:** manage independent records with optional Project, Album, and Track associations; show eligible Lyrics alongside public playback and owned Track details.
- **Media:** view supported audio/video attachments with responsive cards and retry feedback.
- **Links:** associate related destinations with content.
- **Speech:** manage supported Speech content and publishing workflows.
- **Playback:** shared Player, artwork, supported waveform presentation, and browser-history navigation without automatic playback on restoration.

Admin provides content management; Dashboard provides discovery and playback. File visibility and delivery follow existing authorization. Playback depends on browser codec support and media availability.

**Learn more:** [Work with Multimedia Lyrics](https://threedgarden.com/learn/guides/multimedia-lyrics) · [Dashboard Multimedia](docs/users/DASHBOARD_GUIDE.md) · [Lyrics workflow](docs/developers/MULTIMEDIA_LYRICS.md) · [Multimedia administration](docs/users/ADMIN_GUIDE.md)

<a id="traffic"></a>
## 🚦 Traffic and Geographic Information

Explore the combined Traffic map/list interface and focused provider pages.

- Choose **CHP Incidents** for live reports or **CHP Historical** for past incidents. Other sources include **Caltrans**, **CalFire** and **Bay Area 511**.
- Toggle sources and inspect returned records on maps and lists.
- Select a list item to focus its marker, or a marker to reveal its corresponding item.
- Review source-specific loading and availability feedback.

Coverage and freshness depend on the upstream providers and configured integrations.

[Dashboard Traffic and other Modules](docs/users/DASHBOARD_GUIDE.md#other-dashboard-modules)

<a id="learn"></a>
## 📚 Learn

[![How-to guides with search, a page size selector and cards for Project Video Walkthroughs, Draw a room and Add a Model.](docs/images/2026-12-25/learn-how-to-guides.png)](docs/images/2026-12-25/learn-how-to-guides.png)

*Learn · How-to guides · December 25, 2026. Search by task or choose Read guide on a card.* [Full size](docs/images/2026-12-25/learn-how-to-guides.png)

Start with the [illustrated first Project guide](https://threedgarden.com/learn/first-project), search the how-to library or open [Troubleshooting](https://threedgarden.com/learn#troubleshooting). The [Data Structure explorer](https://threedgarden.com/learn/data-structure) shows how the App’s Modules and records connect.

In **Admin → Learn**, Super Admins edit and preview Markdown guides and organize them into nested Categories. **Import Starter Guides** skips existing slugs to preserve edits. For visitors to read a guide, enable **Active**, **Published** and **Public**. [Learn setup and authoring](docs/developers/THREED_LEARN.md)

**Learn more:** [Browse published guides](https://threedgarden.com/learn#how-to) · [Getting Started](docs/users/GETTING_STARTED.md) · [Documentation index](docs/README.md) · [App Settings](docs/users/SETTINGS.md)

<a id="admin"></a>
## ⚙ Administration and Workspace Settings

Manage reusable content in **Admin**, then work with assigned content in **Dashboard**. Shared headers, compact forms, related-record links, filters, and Save/Discard flows provide a consistent foundation across Modules.

- **Content administration:** configure Projects, manage reusable records, activate eligible assets, and assign them to their intended Projects.
- **Users:** Super Admins can edit profiles and roles and soft-delete eligible accounts. Public sign-up and Super Admin account creation are enabled under the [registration policy](src/libraries/auth/registration-policy.ts). Self-deletion, removal of the last active Super Admin, and deletion of Users who own content are blocked. Deleted accounts retain their records and cannot authenticate or use a session.
- **Authentication:** NextAuth owns authentication and sessions; ThreeD App owns new-account defaults. New accounts start with the User role. Admins and Super Admins can manage App Settings. User and Billing management require Super Admin access. Project ownership and collaboration grants govern access to private content.
- **App styling rules:** creation action buttons are green, while sidebar creation links retain ordinary navigation styling. The current page has a distinct highlight. Module identity colors and icons remain configurable through App Settings.

### Global and personal Settings

| Scope | What it controls |
| --- | --- |
| **Global Module appearance** | Shared colors and Lucide icons for Users, Projects, ThreeD and its sub-Modules, Multimedia, Traffic, and Learn. Active Admins and Super Admins can save these changes. Connected headers, navigation, and record icons consume the saved values. |
| **Account preferences** | Theme, main Module visibility, and supported Dashboard menu links. Hiding a navigation item changes presentation, not authorization. |
| **Per-user browser preferences** | Admin sidebar expansion and the main Settings disclosure sections, with cross-tab synchronization. |
| **Browser-local appearance** | Scene panels, Project Header/button appearance, and Model preview export dimensions. These have their own persistence scope. |

Global appearance controls provide previews, Save, Discard, Restore defaults, and Reload. Conflicting saves are rejected and failed drafts remain available. Other sessions receive saved styles when the App reloads.

For a new installation, follow the [Super Admin bootstrap guide](docs/developers/SUPER_ADMIN_BOOTSTRAP.md) and review the [Users release prerequisites](docs/releases/v0.28.1.md). Existing installations must check their applied schema state before using the accompanying SQL.

**Learn more:** [Admin guide](docs/users/ADMIN_GUIDE.md) · [Global and personal settings](docs/users/SETTINGS.md)

<a id="current-scope"></a>
## 🔎 Current scope

ThreeD is actively developed. Use the [current context](CONTEXT.md) for acceptance evidence and known limitations, and the [release history](docs/releases/README.md) for version-specific changes.

- **Concept design:** supported architectural tools are intended for exploring and presenting spaces. Construction-ready CAD deliverables are not established. See the [architecture capability list](docs/plans/design-architecture-capabilities.md) for supported tools and planned extensions.
- **Asset compatibility:** supported file formats do not guarantee that every third-party asset, rig, or material will work. Review dependencies and previews.
- **Actions and Results:** animation previews, world Actions, and Simulation execution are distinct. Captured Results describe supported browser-scene execution and observations.
- **Hardware:** physical FarmBot commands remain disabled; current connectivity is read-only.
- **Access and delivery:** Project owners can share individual Projects through invitations. Project editing, public visibility, and file delivery follow their own access rules.
- **Runtime:** 3D rendering depends on the browser and graphics hardware. Multimedia playback also depends on codec support and available files.
- **Images:** README screenshots show the interface at their capture dates and may differ from current controls.

![ThreeD Garden Project with Project Assets, a selected barn Model, Simulation controls, and a linked 2D Design plan](docs/images/v0.30.2/garden-project-workspace.png)

*ThreeD App v0.30.2, captured November 2, 2026: the ThreeD Garden Project combines reusable Models, garden assets, and linked 3D and 2D Design views.*

## 📚 Learn and explore

| For… | Start here |
| --- | --- |
| New visitors | [Learn ThreeD](https://threedgarden.com/learn) · [Getting started](docs/users/GETTING_STARTED.md) |
| Project creators | [Dashboard](docs/users/DASHBOARD_GUIDE.md) · [Controls](docs/users/THREED_CONTROLS.md) |
| Content managers | [Admin](docs/users/ADMIN_GUIDE.md) · [Models](docs/developers/THREED_MODEL_ADMIN.md) |
| Developers | [Architecture](docs/developers/ARCHITECTURE.md) · [Explore the App data structure](https://threedgarden.com/learn/data-structure) · [Data model](docs/developers/DATA_MODEL.md) · [API](docs/developers/API_GUIDE.md) |
| Contributors and coding agents | [Working instructions](AGENTS.md) · [Task checklists](docs/agents/TASK_CHECKLISTS.md) |

## 🛠 Technology

| Layer | Tools |
| --- | --- |
| 🟦 Application | Next.js · React · TypeScript |
| 🟪 3D rendering | Three.js · React Three Fiber · Drei |
| 🟧 Movement and physics | Rapier · Ecctrl |
| 🟩 Maps and persistence | Leaflet · Neon Postgres · Drizzle ORM |
| 🎨 Interface | Tailwind CSS · shadcn/ui · Radix UI |
| 🔐 Authentication | Auth.js / NextAuth · Cloudflare Turnstile · Upstash Redis · Resend |
| 🎬 Browser captures | Playwright · FFmpeg |
| ☁ Asset integrations | Vercel Blob · AWS S3 |
| 🤖 Device status | MQTT and FarmBot integration |

<a id="run-locally"></a>
## 💻 Installation Process

First-time ThreeD Garden setup uses **Node.js 24**, **npm 11.6.2**, and a development PostgreSQL database.

1. From the repository root, install dependencies with `npm ci`. Use `npm install --global npm@11.6.2` if you need the repository's npm version.
2. Choose a development PostgreSQL database. For a fresh installation, create an empty database in your development environment. In an untracked `.env.local`, set `DATABASE_URL`, `NEXTAUTH_URL`, and `NEXTAUTH_SECRET` for this installation. [Environment settings](docs/developers/LOCAL_DEVELOPMENT.md#setup)
3. For an empty database, run **`npm run db:bootstrap`** once before starting the App. `THREED_BOOTSTRAP_DATABASE_URL` usually has the same value as `DATABASE_URL`. If the App uses Neon's pooled URL, give bootstrap the direct URL for the same database. [Fresh database setup](docs/developers/LOCAL_DEVELOPMENT.md#fresh-developer-database)

   For a typical local setup, put both values in `.env.local`. Replace the placeholders with the same direct URL from your new development database.

   ```dotenv
   DATABASE_URL=<direct-development-database-url>
   THREED_BOOTSTRAP_DATABASE_URL=<direct-development-database-url>
   ```

   Run the bootstrap entry point with Node loading the file.

   ```sh
   node --env-file=.env.local --import tsx src/libraries/scripts/bootstrap-fresh-database.mts
   ```

   If `THREED_BOOTSTRAP_DATABASE_URL` is already exported in your shell, run the npm script directly.

   ```sh
   npm run db:bootstrap
   ```

4. Run `npm run dev`. If your development database already has the ThreeD schema, skip step 3. You can remove `THREED_BOOTSTRAP_DATABASE_URL` once the schema is installed. The running App uses `DATABASE_URL`.
5. To set up the first Super Admin, configure `THREED_INSTALL_ADMIN_EMAIL` on the server, open `/app/install`, and follow the verified signup or sign-in flow. Select **Finish Setup** to open Admin, or use **Admin Login** when setup is already complete. [Set Up the First Super Admin](docs/developers/SUPER_ADMIN_BOOTSTRAP.md#set-up-the-first-super-admin)

Open [localhost:4444](http://localhost:4444). The main Scene route is `/dashboard/scene`. `npm start` is also a development-server command; use `npm run next:start` to serve an existing production build. Coding agents must leave Developer servers and their active installation untouched; see [AGENTS.md](AGENTS.md).

### Separate TEST installation

Run TEST from a separate checkout with its own development database, `NEXTAUTH_SECRET`, and `NEXTAUTH_URL` set to `http://localhost:7777`. Bootstrap the TEST database and complete verified signup and first Super Admin setup there. [First Super Admin setup](docs/developers/SUPER_ADMIN_BOOTSTRAP.md) · [Release and TEST Sync](.agents/skills/threed-release-and-test-sync/SKILL.md)

For the public launch, the pilot plan covers signed-in Save and reopen checks in Edge and Firefox, a ten-person First Project pilot, Google indexing verification, and a hosted HTTPS Checkout rehearsal with a dedicated Stripe TEST account. [Public marketing pilot](docs/plans/public-marketing-pilot.md)

### Checks and production build

```bash
npm run typecheck -- --incremental false
npm run validate -- ci
npm run build
```

The build runs `schema:check` before Next.js compiles the App. See the [validation guide](docs/agents/VALIDATION.md) for task-specific and isolated checks, and the [deployment guide](docs/developers/DEPLOYMENT.md) for production setup. Database generation and live schema operations are documented separately in the [database workflow](docs/developers/LOCAL_DEVELOPMENT.md#database-schema-commands).

## 🤝 Contribute and follow development

See [release history](docs/releases/README.md) for version-specific scope and checks, and [current context](CONTEXT.md) for active work and known limitations.

Have a reproducible bug or a focused feature idea? [Open an issue](https://github.com/marty-mcgee/threed-garden/issues). Before contributing, review the [contribution workflow](docs/agents/TASK_CHECKLISTS.md), existing ownership boundaries, and applicable checks.

Designers, suppliers, educators, and developers can help shape future work by describing a concrete use case in [GitHub Discussions](https://github.com/marty-mcgee/threed-garden/discussions). Explain the outcome you need and the workflow you have tried; use Issues for reproducible bugs and focused feature requests. Keep confidential customer information out of public posts.

<!-- Maintainer: Add a dedicated pilot inquiry link only after a contact channel and response owner are established. -->

The [legacy-v0.17 branch](https://github.com/marty-mcgee/threed-garden/tree/legacy-v0.17) and [repository migration record](docs/plans/threed-garden-repository-migration.md) preserve the original project history.

## ⚖ License

Application code is licensed under the [MIT License](LICENSE). Third-party Models, textures, audio, video, and other assets may carry separate licenses; check their individual terms before reuse.
