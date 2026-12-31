# ThreeD Garden Agent Handoff — Independent engineering assessment

December 31, 2026 · v0.55.0 · local v0.56.x work · assessment only

## A. Executive summary

ThreeD Garden has substantial Project persistence and rendering infrastructure. The current changes add an independent Building Standards catalog. The immediate decision is how to explain source trust before import. Keep the 16-authority import on hold. The evidence supports a documentation and CSS pass, with a separate decision on editorial policy before any new persistence. No critical data-loss defect was reproduced.

The previous Terrain concern has been addressed by a preview-only boundary. The biggest evidence gaps are signed-in workflows, deployment packaging of the introductory drafts and actual GPU behavior. This assessment makes no claim of visual improvement or performance.

## B. Verified current state

| Area | Current condition | Evidence | Confidence |
|---|---|---|---|
| Repository | E:/Sites/threedgarden/threed-garden, main at f08e644ddfabcc98eb4856e7c45eba72d6cbb8c0. Local origin/main tracking showed no divergence. No fetch. | git rev-parse, status and log. Previous commits 2b6fa2ae Guided Project Experiences, b41d5911 First Room Experience, 68052988 First Project Experience, f33040a1 Save, Recovery & Project Continuity | High locally |
| Working tree before report | 17 tracked modifications, 28 untracked files, zero staged. Preserve all. | git status --short -uall and git diff --cached. Tracked changes cover context, plans, release and Admin docs, generated schema views, sidebar/layout, bootstrap/schema exports and validation. Untracked files include Learn drafts, plans, two SQL files, Admin pages/components, API, catalog service/schema, guards and checks. | High |
| Toolchain | Node 24.13.0, npm 11.6.2. Manifest declares Next ^16.5.3, React ^19.3.1, TS ^5, Three ^0.187.0, Fiber 10 canary, Drei 11 alpha, Rapier 2.2.0, Drizzle ^0.45.4. | package.json. npm run dev, build with prebuild schema check, typecheck, validate and test:browser. No dedicated lint script found. | High for declarations |
| Architecture | Five released peer modules. Building Standards is the proposed sixth in this working tree. Design retains its threed domain. | docs/plans/app-module-architecture.md lines 11–17. src/libraries/schema/building-standards/index.ts. Six catalog tables, no Project association. | High |
| Project state | React workspace captures and restores overlay positions. Project snapshot route locks the owner-scoped row and writes view state and optional architecture together. | src/app/dashboard/scene/SceneWorkspace.tsx lines 1280,1936,3749. src/app/api/project/threed-markers/route.ts lines 334–352,491–507. Offline overlay fixture passed. | High for code and fixture, live reload unknown |
| Scene | Backend detection for WebGPU and WebGL 2. Project-scoped Design framing. Flush geometry and accent direction handling present. | src/components/threed/shared/SafeCanvas.tsx lines 78,160–161. SceneWorkspace.tsx line 4574. src/libraries/services/threed/design/geometry.ts lines 838–846 and architectural-lighting.ts line 44 under threed. | High for paths only |
| Admin and Learn | Setup plus six catalog routes. Setup reads saved authorities and three repository drafts. API supports catalog lists and mutations. No end-user Advisor in this work. | src/app/admin/building-standards/setup/page.tsx lines 10–41, src/app/api/building-standards/[resource]/route.ts lines 31–46, src/libraries/services/building-standards/service.ts lines 35–46,146–155. | High for source |
| Release | Marty confirmed Production and Test acceptance for v0.55.0. Release record associates Production with f08e644d. Marty separately confirmed catalog schema installation on both databases. | docs/releases/v0.55.0.md lines 5,17–19 and docs/releases/unreleased.md. No fresh remote or live database verification. | High for recorded reports, current deployed state unknown |

## C. Previous handoff reconciliation

Latest located via GitHub commit search in [the dedicated handoff repository](https://github.com/marty-mcgee/threed-garden-agent-handoffs/blob/ad0e9d9b20cb2f4d1e432f12c98571af3f20a558/responses/2026-12-30-engineering.md). The local docs/2026-12-30-agent-handoff-commit.md is a pointer. December 30 follows the December 22 Project 20 assessment. Earlier local v0.24 and v0.22 notes predate both.

| Previous claim | Independent finding | Verification status |
|---|---|---|
| v0.54.0 at 2b6fa2ae | Now v0.55.0 plus local Building Standards changes | Superseded |
| Terrain generation can exceed the saved grid ceiling without early guidance | Preview limit remains 257. Editor, dialog and POST route now use the 129 save limit. | Superseded |
| Project snapshot and overlays have restoration paths | Source and offline input/restore checks agree. | Verified |
| Delayed Project 32 framing needs a real check | Release record line 79 documents a fixture correction. No signed-in reproduction here. | Partially verified |
| Project 20 appearance and native performance required review | Release record reports accepted edges and 38 Flush/Plumb openings. No current Project read or hardware measurement. | Partially verified |
| Six earlier validations and a software-rendered comparison | Fresh checks below overlap only in part. No new matched render. | Unverified |
| Workspace exceeds 4,000 lines | 4,912 lines in this checkout. Size alone proves no runtime defect. | Verified |

## D. Problems and risks

### Confirmed behavior and limits

1. **Source trust depends on human review. High consequence, high confidence.** The required checkbox in src/components/admin/building-standards/CatalogWorkspace.tsx line 259 has no corresponding evidence field. service.ts lines 30,64–76 check URL syntax and workflow conditions and record the actor and dates. The passing validate-building-catalog.mts lines 84–96 publish an example.org fixture through the same editor. This demonstrates the limits of the attestation. It does not demonstrate unauthorized access or a false publication in production. A reader could mistake publication for independent verification. Document the meaning of each status and decide whether the same person may review and publish. Verify using synthetic citations and role tests before opening a consumer path.
2. **Import hold is advisory. High consequence, high confidence.** IntroSetup.tsx line 66 displays a hold. The authority SQL file lines 1–45 checks collisions and inserts missing records when executed. It has no approval gate. Direct database privileges lie outside App role checks. Keep it unexecuted. Review ASHRAE, ASTM and AISC and the Oregon and IAPMO redirects against docs/plans/building-standards-url-review.md. The December 30 HTTP results are historical. Authenticate publishers separately from determining legal applicability. Verify operator instructions against a disposable fixture.

### Risks requiring reproduction

3. **Draft availability. Medium impact, medium confidence.** Setup reads Markdown via the working directory and falls back on read failure. Missing packaged files could leave administrators with filenames alone. Verify all three full previews and cross-links in an isolated production-like artifact before changing packaging.
4. **Scene regression coverage. Medium impact, high confidence in the gap.** The prior delayed-framing fixture and large workspace make restoration worth testing. No present grass-only failure, duplicate measurement, rendering slowdown or GPU defect established. Check a delayed first load and Project switch with identical settings and no saves. Preserve the existing Scene owner. Avoid a broad refactor without a reproduced failure.

## E. Prioritized roadmap

| Priority and benefit | Effort, dependency and risk | Acceptance and verification |
|---|---|---|
| P0 Preserve catalog integrity | Keep hold now. Half day for policy review with Marty. Low change risk. | All 16 sources have an explicit disposition or remain pending. No import, publication or schema change. Compare the audit, SQL and Setup entries offline. |
| P1 Verify draft delivery and approval semantics | Half to one day. Requires isolated artifact and agreed policy. Medium risk if behavior changes. | Three drafts readable with working links or clear recovery. Unauthorized roles denied. Test fixtures, artifact inventory and authorized signed-in review. |
| P2 Documentation and CSS clarity | One day using existing Admin patterns. Low risk if scoped. | Keyboard, light/dark and desktop/phone checks distinguish saved match, HTTP access and editorial approval. Compare screenshots and inspect overflow. |
| P2 Project continuity and realism evidence | One day with authorized Project access and representative hardware. Low risk with read-only capture. | Project 32 frames after delay. Project 20 fixed camera, lighting, roof, openings, materials, shadow and overlay captures include backend, frame timing and resource counts. Compare equivalent runs. |
| P3 Optional Advisor | Estimate after source review. Depends on approved citations and policy. High risk if applicability is overstated. | Demonstrate no Project dependency, explicit unknowns and no automatic Design edits in a mock walkthrough. |

## F. Recommended next development session

1. **Start with the Setup documentation and CSS review** while the import stays on hold. This directly supports Marty's stated priority and makes the trust distinction visible before any data operation.
2. Verify packaged Learn previews and agree on editorial evidence requirements.
3. Recheck Project 32 framing and Inglenook under controlled rendering conditions.

Scope the first task to Setup and its supporting documentation. Use the Admin blueprint and ThreeD styles guidance. Keep routes, preferences, database, APIs, Project Save and Design unchanged. Require explicit wording for website versus API, blocked versus invalid, and directory match versus approval. Test missing, conflict and matched fixtures, keyboard focus and status text at 390 and 1440 pixels in both themes. Capture actual authorized App screens before making visual claims. Stop for separate approval if persistent review evidence is needed.

## G. Remaining uncertainties and reproduction

No signed-in App, production build, live database, remote deployment, current authority URLs, Learn database records, native GPU or software-rendered 3D scene were inspected in this assessment. The overlay browser check exercises offline DOM interactions. Its GPU backend was not measured. No general performance, visual quality or complete release readiness conclusion follows. Production/Test differences beyond the recorded confirmations remain unknown. No full CI or release build run.

From the repository root, inspect scripts first. These checks exited successfully on December 31.

~~~powershell
git rev-parse HEAD
git status --short -uall
git diff --cached --stat
git -c core.safecrlf=false diff --check
npm.cmd run typecheck -- --incremental false
npm.cmd run validate -- admin-sidebar architecture-appearance drizzle-workflow
npm.cmd run validate -- threed-terrains threed-scene-overlays-browser
node --import tsx -e "const t=require('./src/libraries/services/threed/terrains/terrain-core.ts');for(const n of [129,130,257,258])try{console.log(n,t.generateTerrainDefinition(17,800,800,n,n).columns,t.terrainSaveGridError(n,n)||'eligible')}catch(e){console.log(n,e.message)}"
~~~

The probe returned eligible at 129, preview only at 130 and 257, and rejected 258. See terrain-core.ts lines 12–18, TerrainGenerationDialog.tsx line 24, TerrainEditor.tsx line 628 and src/app/api/threed/terrains/route.ts line 250. Drizzle checks used in-memory fixtures including catalog import rollback, repeat execution, roles, stale changes and publication order. Fresh bootstrap reported 117 tables. Offline overlays passed mouse, touch, keyboard, draft retention, restoration, split pane, phone resize and Compass clearance. The diff check covers tracked edits only.

Do not replay Project 20 updates or the installed schema migration. Do not run the authority import. Keep the existing work unstaged. This local handoff is the only assessment deliverable and has not been sent to GitHub.
