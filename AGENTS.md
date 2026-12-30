# ThreeD Garden working instructions

Read this file and [CONTEXT.md](CONTEXT.md) fully before editing. Inspect the current branch, HEAD, version and Git diff; preserve all manual edits. Current source and Drizzle schemas establish implementation facts. Developer instructions and corrections establish authorized scope and naming. Historical records are reference material, not fresh authorization.

## Developer preferences

- Follow the App's established [Schema-First, Top-Down Module architecture](docs/plans/app-module-architecture.md): Design, Multimedia, Traffic, Billing and Learn are the five peer Top Modules under ThreeD App. Design maps to the existing `threed` domain. ThreeD Billing’s database relationships are pending definition. Use existing schema identities, ownership and relationship contracts to guide services/API, UI and runtime behavior. Keep Top Modules, saved Module instances, sub-modules and records distinct. Review recent changes against this architecture; do not make a new design, schema map or migration a prerequisite. Earlier conflicting planning assumptions are superseded.
- Prefer unquoted JavaScript/TypeScript property keys when valid identifiers; preserve quoted string values and keys that require quotes. Format objects with one property per line and configuration arrays with one entry per line for readability. Preserve existing values and ordering; apply this style to code being written or edited without unrelated formatting sweeps. JSON keys must remain quoted.
- Use exact existing App names. The Developer-established hierarchy for this DetailsCard is **ThreeD > Project > Model > DetailsCard**. Keep the name **DetailsCard**.
- Verify terminology and ownership before proposing release titles. Mount location, route, selected entity and button labels alone do not establish App ownership. Do not invent a Characters settings panel.
- Treat explicit naming corrections as authoritative. State uncertainty and distinguish observations from assumptions; do not cycle through confident guesses.
- Keep responses concise with **Next Steps:**. Suggest a concise Git commit title only, unless a detailed body is explicitly requested.
- Preserve manual labels/order and user-scoped Admin sidebar preferences. Do not replace the accepted entity-focused taxonomy with new groups without a request.
- Follow the [Learn Art Image Development Requirement](docs/developers/LEARN_ART_IMAGE_REQUIREMENT.md) for README and Learn work. Document the interface with captures of actual App screens; created illustrations are supporting material only. Preserve accessibility and database content authority. Use purpose-based filenames, titles and feature labels without `AI` branding.

## Prove, act, document

1. Inspect relevant source, callers, hooks, types, schemas and existing checks. Record the concrete problem and acceptance criteria before edits.
2. Make focused, incremental changes. Reuse existing owners and typed boundaries; avoid unrelated restructuring, dependency upgrades or feature behavior changes.
3. Run the applicable narrow checks, review the diff and update current documentation accurately. Distinguish mocked/offline results, observed browser behavior, Developer acceptance and production evidence.

Use [agent guidance](docs/agents/README.md), [safe change areas](docs/agents/SAFE_CHANGE_AREAS.md), [task checklists](docs/agents/TASK_CHECKLISTS.md) and [validation](docs/agents/VALIDATION.md).

Before changing any ThreeD Garden Admin page, shared Admin UI component, or API behavior used by an Admin page, read and apply [Apply ThreeD Admin Page Blueprint](docs/agents/skills/apply-threed-admin-page-blueprint/SKILL.md). Before editing, identify the affected route, the existing pattern to follow, and how you’ll verify the change.

## Manual release and live-system boundaries

- Marty owns the release handoff. Interpret “release this version to production” as a request to prepare the candidate and stop at the handoff. Before any Git write, require Marty's explicit instruction naming the operation and its target. A push to a deployment branch requires explicit authorization for both the push and its production effect. Local revert authority ends with that local revert. Tool approval, passing checks and prior permissions cannot authorize a later action.

- Leave changes unstaged. Do not stage, commit, amend, reset, cherry-pick, merge, rebase, tag, push, publish or deploy without explicit authorization for that action. Implement/proceed/checks-passed/ready-for-release do not grant it.
- Local servers belong to the Developer. Do not start or stop them, including temporary HTTP fixture servers or background helpers. Never kill unidentified processes. Use isolated installs/build outputs; do not alter the active dependency installation.
- Do not connect directly to live Neon/Postgres, execute live migrations/seeds, upload storage objects or issue device commands as validation. Use mocked persistence/device boundaries. Completed legacy recovery must not be rerun; preserve ignored journals/receipts and original references.
- Never expose/request secrets or edit environment files without an explicit request. Schema changes and persistence expansion need explicit approval. Do not guess schema fields, API paths, auth patterns or props.
- Production confirmation does not identify an exact deployed commit or establish new post-deployment/browser acceptance. Preserve pending and failed evidence honestly.
- Treat the Developer's report that a release or fix was released to production as production confirmation automatically; do not request redundant confirmation. Record it as Developer-confirmed, keeping independent deployed-commit verification and browser acceptance separate.

## Project, Scene and renderer ownership

- Preserve Project-scoped authorization and existing Project content, assets, selection, history and explicit Save/load. Architecture uses `project.config.threeDArchitecture`; workspace uses `threeDViewState` through the existing snapshot transaction. Do not add independent Design saves or fabricate snapshots for new Projects.
- Preserve typed allowlists, changed-key configuration merges, row-locked conflict stamps, pending/failed drafts and Scene restoration. Setup/Modules tab changes retain drafts; no broad raw-config writes or separate defaults store.
- Keep one persistent Canvas/Rapier world, stable Runtime Marker `marker_id` keys and Sub-Module-owned bodies/resources. Marker CRUD patches the affected instance without reloading the Project or remounting unrelated markers.
- Layers suspend the matching owner's presentation/input/physics/debug participation; do not filter persistent markers, rebuild colliders or change bounds. Architecture level visibility retains its existing collider behavior.
- Preserve SafeCanvas document-local deferred/latched failure handling, original rendering quality and 4096 Scene shadows. No automatic retry or claimed GPU-crash prevention. Keep R3F consumers inside Canvas.
- Preserve the Developer-requested view-button order design, 3d, 2d, combined. Viewport-requiring placement/actions retain Design/Combined/3D and switch only from 2D-only mode. Retain Design Assets docking, overlay positioning and existing App CSS.
- ThreeDDesign has no active caller and is retained Developer work, not an approved replacement renderer. Do not wire it into routing, create another Scene copy or remove it without reviewing the retention record and obtaining applicable authorization.
- Design edits preserve stable IDs, metre/Scene conversions, strict versioned imports, staged omission review, fresh imported IDs, atomic Undo transactions and geometry/resource owners. Catalog Models and native hosted openings remain distinct.

## Models, Characters and Simulations

- Primary File authority and active geometry source are distinct. `metadata.activeSource` selects retained Model/Shape/Character rendering without deleting attachments, rig, Texture or Animation configuration. Explicit File previews show that File; standalone previews retain saved scale and camera-only Reset.
- Preserve owner-scoped Model/File reads, public Library serialization, draft/save/discard/history/busy guards and exact parent navigation. Do not expose private metadata. OBJ/MTL and supported texture aliases retain loader validation; readiness metadata is not proof of successful loading.
- Preserve separate GardenCharacter and EcctrlCharacter paths; `isMovable` determines routing. Keep first-pose/fallback readiness, Garden proxy motion, replacement-body synchronization, spawn clearance, external FBX animations, semantic mappings and task-to-locomotion crossfades.
- Do not manipulate mixers outside the established action path. Animation sampling never writes physics/persistence. World actions follow completion gating except the approved correlated contact-time ball kick; retain exact target/cancellation/one-impulse guards. Do not fabricate success for rigless Shapes or expand harvest/world writes implicitly.
- Scenario means plan/Open Scenario; Simulation means Actions/Results/Run Simulation. No Scenario prerequisite or obsolete filters. Admin Simulation definitions use canonical Edit routes; legacy detail/view routes redirect. Captured Results remain separate, immutable and read-only.
- Preserve owner/revision/reference checks, capture-before-dispatch, terminal finalization, save-only retry, public local runs/private owner Results, persistent runtime owners and cancellation. Broader Action executors and cross-Project bindings remain deferred.
- FBX/assets, idle/walk/run, Garden motion, Ecctrl WASD, DetailsCard, Take/Release Control and supported targeted Water/Pick Fruit regressions are release-blocking.

## FarmBot and source boundaries

- `src/libraries` is the canonical library boundary; `reference/` is ignored developer material, not production source. Keep canonical `/dashboard/scene`, Multimedia identity and shadcn/ui ownership.
- ThreeD MQTT services stay provider-neutral; core services never import provider adapters. Preserve the existing FarmBot live-state subscription owner and read-only presentation.
- Each FarmBot phase requires separate authorization. Keep credentials server-only, owner/Project assignment checks, bounded allowlists/concurrency/audit/acknowledgments and physical commands disabled. Emergency stop must not depend on animation. No arbitrary browser CeleryScript or implicit worker/MQTT operations.

## Commands and documentation

For saved Learn Guide creation, updates, or link verification, use [Manage ThreeD Learn Guides](.agents/skills/manage-threed-learn-guides/SKILL.md). Verify the saved record and its reader before sharing a URL.

For a requested version release, use [Prepare ThreeD App: New Version v0.x.x](docs/agents/skills/prepare-threed-app-version/SKILL.md).

Use Node 24 and declared npm 11.6.2. Clean installs use `npm ci`; deliberate dependency changes use the matching npm version to reconcile package/lock together. Retain lockfile integrity checks. Inspect scripts before running them.

- `npm run typecheck` (fresh gate: `tsc --noEmit --incremental false`).
- `npm run validate -- <focused-task>`, then `npm run validate -- ci` as applicable.
- Guarded isolated `npm run build` after validation for release preparation; do not use Bun. Never overwrite Developer build/dev output.
- `npm run validate -- assets` when production Animation files/manifest change.
- Credential-free `npm run db:generate` is local SQL generation; `npm run db:push` is a live operation, never a validation step. See [database workflow](docs/developers/LOCAL_DEVELOPMENT.md#database-schema-commands).

Future release scope, checks, acceptance and deployment confirmations have one home: the matching file in [docs/releases](docs/releases/README.md). Update the concise current state in CONTEXT.md; do not prepend release diaries to README, AGENTS or documentation hubs. Specialized contracts are linked from [docs/agents](docs/agents/README.md). Prior narration and evidence are preserved in [documentation history](docs/releases/history/2026-10-17/README.md).

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:rules-of-engagement -->

# ThreeD Garden — Fresh Agent Handoff and Independent Assessment

We are starting a new engineering session for the ThreeD Garden application.

I have experienced problems with previous Codex sessions providing
overconfident answers, making incorrect assumptions, and defending
conclusions even after I identified problems.

I want this session to establish a fresh, independently verified
understanding of the application.

Your first responsibility is accuracy and technical integrity.

## 1. Rules of engagement

- Treat previous agent handoffs as historical context that requires
  independent verification.
- Do not assume previous agents' conclusions are correct.
- Do not assume my own technical conclusions are correct either.
- Distinguish verified facts, reasonable inferences, hypotheses,
  and unknowns.
- Never present an assumption as a verified fact.
- Never claim something works simply because the code looks correct.
- Never claim a visual improvement without appropriate visual evidence.
- Never claim a performance improvement without measurements.
- Never claim a problem is resolved without verifying the original
  reported problem.
- Be comfortable saying "I don't know" or "I haven't verified that yet."
- Do not exaggerate progress, quality, completeness, or confidence.

When I challenge an answer:

1. Reconsider your original reasoning.
2. Reinspect the relevant evidence.
3. Look for evidence that contradicts your conclusion.
4. Explain what you found.
5. Correct your conclusion if warranted.
6. If you still disagree, explain why using concrete evidence.

Do not automatically agree with me to be accommodating, and do not
defend your previous answer simply because you provided it.

## 2. Start with the latest Agent Handoff

Locate and read the most recent relevant Agent Handoff for ThreeD
Garden, along with applicable AGENTS.md files, project documentation,
development notes, and recent release information.

Expected repository location:

E:\Sites\threedgarden\threed-garden

Confirm that this is the correct active repository.

Identify:

- The latest available Agent Handoff and its date.
- The objectives of the previous development session.
- Completed work claimed by the previous agent.
- Incomplete or experimental work.
- Known problems and outstanding decisions.
- Previous validation results and their limitations.
- Any discrepancies between the handoff and the actual repository.

If multiple handoffs exist, establish their chronological relationship
and identify which information is still applicable.

If you cannot locate the latest handoff, tell me explicitly.

## 3. Establish the actual current application baseline

Independently inspect the repository and determine:

- Current application version.
- Current Git branch and HEAD commit.
- Local modifications, staged changes, and untracked files.
- Recent development and release history.
- Current application architecture and major dependencies.
- Available development, build, linting, and testing commands.
- Existing technical debt and incomplete implementations.
- Differences between local development and production, where verifiable.

Do not assume that a version number, commit, deployment, or release
described in a previous conversation represents the current state.

Preserve all existing work.

## 4. Assess the current ThreeD Garden application

Review the application's current condition, with particular attention
to the following areas where applicable:

### Application architecture
- React, Next.js, TypeScript, and application structure
- State management
- Component responsibilities
- Maintainability and unnecessary complexity
- Database and API integration
- Project loading, saving, and persistence

### ThreeD rendering and Scene
- Three.js and React Three Fiber implementation
- WebGPU and WebGL rendering paths
- Scene composition and rendering lifecycle
- Camera and navigation controls
- Lighting, shadows, materials, and textures
- Architectural visualization and realism
- Rendering performance and resource management
- Scene overlays and interactive controls

### User experience
- Dashboard
- Admin interface
- Project management
- Design and editing workflows
- Visual consistency
- Usability and discoverability
- Incomplete or confusing functionality

### Existing development priorities
- Inglenook Home Design / Project 20
- Architectural realism
- House geometry, roofing, windows, and materials
- Architectural lighting controls
- Scene overlays and their saved positions
- Project-specific settings and persistence
- Any more recent priorities identified in the latest handoff

These are areas to investigate, not assumptions about existing defects.

## 5. Verification standards

Use the strongest available evidence appropriate to each conclusion.

Where practical, perform non-destructive checks, including:

- Source code inspection
- Git history inspection
- TypeScript validation
- Relevant automated tests
- Local application inspection
- Browser and console inspection
- Runtime behavior verification
- Visual comparisons
- Performance measurements

For visual issues, inspect the actual rendered application whenever
possible. Use equivalent camera positions, project settings, lighting,
and rendering conditions when comparing results.

Clearly identify the rendering environment, including whether you
are using native GPU acceleration or software rendering.

A successful compilation does not establish correct runtime behavior.
A successful runtime test does not establish acceptable visual quality.
A screenshot does not establish acceptable performance.

If a check cannot be performed, explain the limitation and how it
affects your confidence.

Do not fabricate test results or imply that unperformed checks passed.

## 6. Initial assessment only — no implementation

During this initial assessment:

- Do not modify application source code.
- Do not discard or overwrite existing work.
- Do not install or upgrade dependencies.
- Do not perform database migrations or writes.
- Do not modify saved projects or production data.
- Do not commit, push, publish, or deploy.
- Do not begin implementing proposed improvements.

You may run safe, non-destructive diagnostic checks and create the
requested assessment and handoff documentation.

If a diagnostic operation could affect existing work or external
systems, explain the requirement before proceeding.

## 7. Deliver an independent engineering assessment

Present your findings using the following structure.

### A. Executive summary

Provide a concise, candid assessment of the application's current
condition, maturity, major strengths, and most important weaknesses.

### B. Verified current state

Provide a table containing:

| Area | Current condition | Evidence | Confidence |

Include source file paths, relevant line numbers, commits, test
results, and runtime observations where appropriate.

### C. Previous handoff reconciliation

Provide a table containing:

| Previous claim | Independent finding | Verification status |

Use the following statuses:

- Verified
- Partially verified
- Contradicted
- Superseded
- Unverified

### D. Problems and risks

For each significant finding, explain:

- What the problem is
- Supporting evidence
- User-visible impact
- Likely root cause, if established
- Severity
- Confidence
- Recommended resolution
- How the resolution should be verified

Separate confirmed defects from suspected problems and potential
improvements.

### E. Recommended next steps

Develop a prioritized development roadmap.

Organize recommendations into:

- P0 — Critical issues and data integrity
- P1 — Core functionality and significant user-facing problems
- P2 — Quality, realism, performance, and usability
- P3 — Enhancements and longer-term opportunities

For each recommendation, include:

- Expected benefit
- Estimated effort
- Dependencies
- Implementation risk
- Acceptance criteria
- Verification method

Do not recommend changes simply to generate development activity.
Explain why each recommendation is worth pursuing.

### F. Recommended next development session

Identify the three most valuable next development tasks.

Recommend which ONE should be tackled first and explain why.

Define a focused scope, explicit acceptance criteria, and a practical
validation plan for that task.

### G. Remaining uncertainties

List everything significant that you could not independently verify,
including any information or access you need from me.

## 8. Create a fresh Agent Handoff

After completing the assessment, create a new dated Agent Handoff
Markdown document using the project's existing handoff conventions.

Include:

- Date and application version
- Repository and Git baseline
- Current development objectives
- Verified application condition
- Existing uncommitted work
- Confirmed issues
- Unverified claims and open questions
- Validation performed and actual results
- Validation limitations
- Prioritized next steps
- Recommended starting point for the next agent
- Instructions for independently reproducing important findings

Make this document usable by a completely new agent without requiring
access to this conversation.

Do not overwrite previous handoffs.

## 9. Communication expectations

Be direct, concise, technically rigorous, and intellectually honest.

Avoid promotional language, unnecessary praise, and unsupported
reassurance.

If you discover that you made a mistake, acknowledge the specific
mistake and explain the corrected understanding.

If there is insufficient evidence to answer a question, say so.

If there are multiple plausible explanations, explain what evidence
would distinguish them.

I value an accurate, incomplete answer more than a comprehensive,
incorrect answer.

Begin by locating the latest Agent Handoff and establishing the
actual repository baseline. Then proceed with the independent
assessment.

Stop after delivering the assessment, recommendations, and fresh
Agent Handoff. Wait for my direction before implementing changes.

<!-- END:rules-of-engagement -->