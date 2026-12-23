# ThreeD Plant Growth from a ThreeD Model

Source audit at v0.45.3, main `ae10ae70`. Scope covers the Design domain, stored under `threed`. The following local implementation builds on the audit. Saved definitions and Results remain unchanged.

## Start with a Model

Use Naturalistic Garden Tomato Model #2290 and Tomato Plant #1 as the first example in Marty's account. These are reference records only. Resolve current authorized records at runtime.

1. Select the Model. A Library placement creates a Models marker whose source is the Model. Keep that placement available for visual landscaping.
2. For growth, find accessible active Plants assigned to that Model. Offer a matching Plant, require a choice for multiple matches, and explain when no match exists. A public Model does not grant access to its owner's Plant. Never infer a Plant from a filename or silently create a record.
3. Use the existing Planting placement flow with that Plant, an optional Project Bed, quantity and spacing. Bind the run to each resulting Planting marker in the selected Project and ThreeD instance. A Model ID cannot identify which of several tomatoes should grow.
4. If starting from an already placed visual Model, preserve that marker. Preview the new Planting separately and warn about overlapping placements. Moving, hiding or deleting the original requires an explicit choice.

Use Add Planting from Model in the Project Model DetailsCard. The current routes support separate [Model and Planting placement](../../src/app/api/project/threed-markers/route.ts). There is no automatic conversion.

## Baseline ownership and gaps at v0.45.3

| Owner | Reusable behavior | Missing for growth |
| --- | --- | --- |
| [Drizzle records](../../src/libraries/schema/threed/index.ts) | `threedPlants.modelId` supplies the default Model. `threedPlantings.customModelId` takes precedence. The Planting owns stage, health, dates and Plant reference. Project markers retain local Bed assignment, scale and position. | Plant timing fields are optional. Germination, maturity and harvest dates alone do not specify flowering, fruiting or dormancy. |
| [Planting presentation](../../src/components/threed/markers/PlantMarker3D.tsx) | [Current assignments](../../src/app/api/map/threed/route.ts) drive the marker. [Edible geometry](../../src/components/threed/markers/edible-stage.ts) recognizes 12 original layouts. Other Models retain stage scaling. [Bed bounds](../../src/libraries/services/threed/beds/bed-planting-bounds.ts) constrain roots. | The renderer consumes stage. It has no biological clock. A Project preview must remain separate from a persistent change to a potentially shared Planting. |
| [Scenario setup](../../src/libraries/services/threed/scenarios/scenario-input.ts) | `threedScenarios.setup` supports farming, soccer and outline plans, optional Simulation IDs and parallel boundaries. [Project sequences](../../src/app/api/project/simulation-sequences/route.ts) resolve available runs. | No growth calendar or environmental input contract. Keep Open Scenario optional. Run Simulation also works independently. |
| [Simulation definition](../../src/libraries/services/threed/simulations/simulation-input.ts) | `threedSimulations.definition` v1 embeds ordered Actions and sensor-group observations. Revision is separate. Limits are 50 steps, 32 observations and 65,536 bytes. [Reference checks](../../src/libraries/services/threed/simulations/simulation-references.ts) require an active Character actor and compatible target in the same Project module. | Actions are embedded steps, not a separate growth table. A timeout is a real execution deadline. It cannot stand in for elapsed garden days. |
| [Scene execution](../../src/libraries/services/threed/simulations/multimedia-simulation.ts) | The Scene dispatches Multimedia or [Soccer](../../src/libraries/services/threed/simulations/soccer-simulation-runner.ts). The [target list](../../src/libraries/services/threed/orchestration/action-target-core.ts) and [DetailsCard](../../src/components/map/details/DetailsCard.tsx) expose Planting actions including Water and Pick Fruit. | None of the nine Planting actions passes Scene Simulation capture. An animation does not establish watering, stage progression or a harvested crop. |
| [Simulation Results](../../src/app/api/threed/simulation-results/route.ts) | `threedSimulationResults` binds owner, Project, ThreeD instance, Simulation revision and run UUID. [Controls](../../src/components/map/panels/ProjectSimulationControls.tsx) begin capture before dispatch. [Journal](../../src/libraries/services/threed/simulations/simulation-result-journal.ts) retries saving without replay. Finalized reports are immutable. | [Strict Result input](../../src/libraries/services/threed/simulations/simulation-result-input.ts) accepts correlated outcomes and sensor observations. Plant baselines, simulated dates and growth events need explicit typed support. |

## Local implementation

The Project Model DetailsCard reads active assignments from GET /api/threed/plants. Explicit placement uses POST /api/project/threed-markers and checks the expected Model again in the transaction. Placement is a normal Project write. No placement happens when opening or running a Scenario.

GET /api/map/threed resolves the current Plant and the override or default Model. Open the Planting DetailsCard directly or choose a visible Planting from Simulations or a farming Scenario. The [local Scenario](../../src/libraries/services/threed/simulations/plant-growth.ts) reuses ThreeD Scenario grouping and Planting Action capabilities. Each preview Action binds the Project, target marker and resolved Model. A Model supplies geometry. No Character impersonation, movement, device command or saved Action dispatch occurs.

| Simulation | Local behavior |
| --- | --- |
| Seed | Preview digAndPlantSeeds and progress to germination. |
| Growth | Progress from seedling to vegetative. |
| Planting | Preview plantAPlant in place for one day. No new Planting or Bed change. |
| Plant | Progress through the remaining stages. Dormancy stays paused. |

Select Seed for the complete Scenario. Run Simulation executes just the first selected member. Run Scenario passes its outcome to each following Simulation until the duration expires. The seven existing growth stages remain available for manual preview.

Timing uses whole days from sowing and evenly spaced intermediate stages. Optional watering ends initial drought early. Other stress follows the original dry interval. Transplant and stress on the same day only pause once. Results report conditions, paused days and projected harvest readiness. This is an illustrative estimate without a calibrated health model. Example timing is opt-in. Discard or close to restore the saved presentation. No growth stage, Simulation, Scenario or Result is saved.

## Action playback

Open Scenarios without selecting a saved plan, or select a farming Scenario for its ThreeD instance. Choose a visible Planting. Simulations also offers this entry independently. Selecting a saved farming plan scopes the picker only. It does not append members to the saved plan.

Playback advances to the next event whenever a normal time step would skip it. Sowing shows soil around the seed. The one-day transplant builds a soil mound at the existing root. Watering shows falling droplets and can coincide with transplanting. A temporary visual group eases changes in stage proportions without changing the marker position or writing animated scale into the Model. Geometry detail still changes at stage boundaries.

## Tomato maturity and harvest

From Seed, Use example timing runs 100 days. The baseline reaches maturity and projected harvest on day 94 (75 growing days, 18 dry days and one transplant day). Watering on day 4 brings this to day 79. The previous 90-day baseline stopped at green fruit. Results link directly to maturity and projected readiness when reached.

Preview harvest temporarily displays fruit-free geometry at mature scale on supported fruiting Models. Restore ripe fruit, seek, resume playback or discard to clear it. This visual preview does not issue a Character Action or change inventory. An isolated Edge check verified ripe, picked and restored states with a second unchanged Garden Tomato.

## Local checks

The Bed bounds validation group includes deterministic growth, single-member execution, transplant, comparison, dormancy, target isolation and mocked Plant pagination. An isolated Edge fixture used two Garden Tomato Models in a cedar Bed and exercised comparison, Action navigation and discard. Marty verified the initial changes. Additional checks cover a 36,500-day timeline and simultaneous watering and transplanting. The updated offline Edge fixture reached watering, transplant and maturity, measured unchanged bounds on the second Model and restored both original bounds on discard. Signed-in Project and production acceptance of the refinements are pending.

## Baseline audit evidence

Ten guarded offline validation tasks passed covering Scenarios, Scenario Admin, orchestration, Simulation schema, Simulation Admin, Soccer, launch, Results, Bed bounds and runtime markers. An additional offline probe passed each of the nine Planting action names through `parseSimulationDefinition` with a Character and Planting target. `captureSceneSimulation` rejected all nine. The parser also rejected the hypothetical `advanceGrowth` action. These are source and offline results. No live Project, production browser, database or hardware test was performed.
