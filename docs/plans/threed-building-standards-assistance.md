# ThreeD App v0.56.x — Building Standards Assistance

## Goal

**The User directs the Design. Building standards inform the User.** This principle applies to every milestone. The User can explore an idea, keep an existing choice, dismiss a finding or ask for alternatives. A decision to keep a Design does not resolve the legal question or waive any applicable requirement.

### User control acceptance criteria

- Assistance starts only at the User’s request. Never turn a standards finding into a Design validation error, a Save prerequisite or a required acknowledgement.
- Present the source, reason, uncertainty and options in plain language. Offer **Keep my Design** alongside **Explore alternatives**. Do not silently resize, relocate or replace anything.
- An approved change uses the existing editor protections for permissions, locked Levels and valid geometry. Code observations remain separate from these protections.
- Test the same otherwise valid edit with assistance off, with an unresolved finding, after dismissing it and with the service unavailable. Editing, Undo, Redo and Save Project must work identically. Verify that dismissing advice leaves the document unchanged and never marks a check as passed.

Keep Design free-form. When a User asks for help, open a ThreeD Dialog where they can discuss applicable building standards, inspect evidence for a particular Design, compare alternatives and explicitly approve coordinated changes. Closing the dialog without applying a proposal must leave the Design untouched.

Marty approved the direction on December 30, 2026. Plan for residential, commercial and agricultural buildings from the beginning. Support questions without a Project and eventual multi-object changes with User approval. California, Oregon and Arizona are parallel research priorities from the first milestone. Each supported use and jurisdiction needs its own evidence. The series number is a planning target. The accepted baseline remains [v0.55.0](../releases/v0.55.0.md).

## User experience

1. **Ask** — Open Building Standards voluntarily. Ask a hypothetical question without creating a Project, sharing a drawing or signing up for monitoring. Keep hypothetical assumptions separate from Project facts.
2. **Choose scope** — Review selected objects, a Level or a Design. Show inclusions, hidden Levels and exclusions. Confirm location, responsible authority, use, work type and relevant permit dates. Do not infer jurisdiction from a mailing address alone.
3. **Inspect** — Show each measured value, its origin, applicable source, exceptions considered and missing facts. Locate the affected object in 2D and 3D. Keep free-form edits, Project Save and navigation available even with unresolved findings.
4. **Compare** — Show the existing state alongside alternatives. List affected IDs, dimensions, neighboring objects, remaining uncertainties and quantity changes where supported. Discard previews without creating history entries.
5. **Apply** — Require an explicit choice of the exact proposal. Recheck permissions, locks, current geometry and assumptions. Apply all approved Design changes in one Undo step or none. Reevaluate affected checks. Keep Save Project separate.

The dialog may explain an individual check. It cannot certify a building, promise a permit or present incomplete coverage as a passing Design. An unavailable assistant or source must never block ordinary Design work.

## Milestones

These milestones organize the work within v0.56.x. They do not assign patch numbers or authorize implementation of later stages.

| Milestone | Deliverable | Evidence needed to advance |
| --- | --- | --- |
| M0 · Vision and ownership | Approved goal and initial capability inventory below | Identify existing owners and demonstrate one missing fact that prevents a conclusion. |
| M1 · General walkthrough | A conversation without a Project or building example | Marty reviews topic selection, optional clarification and exit without Design access. |
| M2 · Federal and state sources | One federal overview and parallel inventories for California, Oregon and Arizona | Distinguish legal authority from geography. Verify edition, applicability, rights and review status. Flag local questions for later research. |
| M3 · Measurements and rules | A paper specification and example cases for a deterministic check | Two reviewers can reproduce the result from the same facts. Test below, at and above a boundary, missing data and both display units. |
| M4 · Dialog prototype | Isolated, read-only prototype after approval | With and without a Project, locate evidence, distinguish assumptions and dismiss the dialog. No production writes or automatic disclosure of Project data. |
| M5 · Alternatives | Reversible previews for a single opening, then linked objects | Compare alternatives, identify dependent changes and reject a stale or locked proposal with no partial edits. |
| M6 · Approved changes | Integrate accepted edits into Design history and Project Save | Prove permission checks, one Undo/Redo, cancellation, failed Save recovery, conflict handling and reopen with stable IDs. |
| M7 · Release evaluation | Coverage matrix, expert review, accessibility and regression evidence | Document exactly which jurisdictions, uses and checks are supported. Verify ordinary Design workflows with assistance off and services unavailable. |

## M0 — Current capability inventory

See the [Building Standards Module integration plan](building-standards-module.md) for the standalone journey, service boundaries and acceptance checks.

Marty established Building Standards as a separate ThreeD App Module for v0.56.x. The [existing App Module architecture](app-module-architecture.md) describes the baseline. Building Standards owns its catalog, sources, review logic, services and Advisor. It must work independently of the threed Module, including without a Project. A catalog entry is distinct from a saved Module instance.

ThreeD Design is an optional consumer. It supplies only the facts the User chooses to review and retains control of geometry, previews, permissions, Undo and Save. Opening the Advisor from Design does not transfer ownership. The inventory below covers the Design integration only.

| Existing owner | Reuse | Gap or constraint |
| --- | --- | --- |
| [Design document](../../src/libraries/services/threed/design/document.ts) | Stable object IDs, metre dimensions, hosted openings, outlines, Door operation and stair layout | Window width, height and sill describe geometry. Product operation, installed clear opening and room use need independent evidence. Door swing alone cannot establish unobstructed passage. Stair rise and run alone cannot establish headroom. |
| [Design Scene objects](../../src/components/threed/design/DesignSceneObjects.tsx) | Project and Design IDs for selection in the persistent Scene | Findings must identify their source objects and become stale after relevant edits or Project changes. |
| [Design editor](../../src/components/threed/design/DesignEditor.tsx) | Preview, locked-Level checks, document validation and history | Existing geometry validation does not evaluate law. Review all dependent edits before committing one proposed document. |
| [Project Save](../../src/app/api/project/threed-markers/route.ts) and [Design projection](../../src/libraries/services/threed/design/project-design-projection.ts) | Existing owner-scoped transaction and matching Designs copy | No automatic saves. Conversation retention, review history and external processing remain undecided and require separate review. |

## M1 — Explore standards without a Design

Start with a United States overview. Offer California, Oregon and Arizona equally, with no state preselected. The User can begin with no Project, location beyond the state, building category, object selection or permit date. Do not read an open Project merely because it is available.

**User** — “I’m considering California, Oregon and Arizona. Where should I start?”

**ThreeD** — “We can compare how each state organizes building standards, explore one state or discuss federal requirements that may also apply. You can start without a site address. Which would help you most?”

| Dialog choice | What the User receives |
| --- | --- |
| Explore California standards | An overview of Title 24 by topic, with edition dates and links to the issuing authority. |
| Explore Oregon standards | An overview of specialty codes by topic, including when each edition becomes effective and mandatory. |
| Explore Arizona standards | State requirements and how to identify applicable municipal or county codes. Keep local adoption unresolved without a location. |
| Compare states | Show the same topic side by side, with independent citations, dates and open questions for each state. |
| Explore federal requirements | A separate list of federal topics with the facts needed to determine coverage. |
| How do they work together? | A comparison of issuing authorities, scope and unresolved questions. No automatic ranking of rules. |
| Discuss my plans | Optional questions about intended use, type of work and timing. Ask for a locality only when it matters to the answer. |
| Review a Design | An invitation to choose a Project and confirm scope before inspecting objects. |

Show **General guidance** throughout this conversation. Do not display a compliance score, measured findings or an Apply action. Users can decline follow-up questions, switch topics or close the dialog without creating records. A User who later chooses a Design must confirm which hypothetical facts carry over.

**Acceptance walkthrough** — Start without a Project, compare all three states, switch between them and decline to provide a city. Confirm that no edition, citation or finding carries over from one state to another. Missing local information in one state must not prevent exploring the others. Repeat with a Project already open. Both paths must work without reading geometry, changing selection or creating history. Object-specific walkthroughs belong to later milestones.

### Building Standards in the Project Scene Toolbar

Open an owned Project in Dashboard Scene. Between **Add** and **Tools**, choose **Building Standards** (book icon at compact widths) → **My Research**. **Resume** opens a linked session over the Scene. **Discuss My Plans** starts an unsaved conversation. Save Progress preselects the current Project and lets you change that selection. Wait for **Saved** before closing. Editing a session affects that same session across its linked Projects. The Scene URL and Project Save remain separate.

Choose **Building Standards → Saved Design Measurements** to inspect the last saved Project architecture. The same inspection is available on the Dashboard Project research page. Select Doors, Windows or Stairs and choose **Inspect Saved Design**. Changing the type clears previous results. Run the inspection again after saving the Project. Unsaved drafts, Catalog Models, wall cutouts and roof openings are outside this inspection.

The Design service validates the saved architecture for the current active Project owner. It returns object IDs, names, levels and measurements for the selected type. Width and height describe the modeled opening. Window sill is relative to the host wall base. Stair measurements use the Design flight layout, including the absolute computed rise for descending flights. Custom outlines can narrow usable space. Displayed inches and millimetres are rounded. The inspection never changes a Design, evaluates legal compliance or saves measurements to research.

### Compare a saved object with research

After inspecting a Door, Window or stair flight, select **Review With My Research**. Read the object questions, then choose a linked session to compare its location, planned use, work and timing. Expand **Open session questions** for the current research links. The session may cover a different scope from the selected object. The Advisor makes no automatic match or compliance decision.

The comparison uses the current Project ID to retrieve linked research. Object dimensions stay in the inspection view. Selecting another object, changing category, repeating the inspection or closing the comparison clears the selection. No checklist marks or Project records change.

### Link a saved question to an object

From **Saved Design Measurements**, inspect a Door, Window or stair flight. Choose **Review With My Research**, select a linked session and choose a saved question. **Link Question** records an association in Building Standards only. Changing the selection or closing the comparison leaves saved links intact. **Unlink Question** removes only that association. On reopening, select **Show only objects with linked questions** to find linked objects of the inspected type.

An association uses the session, Project, object type, stable Design object ID and question key. New questions need a saved session prompt. A fingerprint of the validated object, host or anchor and level flags changes since linking. Reinspect and review before unlinking and relinking. A missing ID is never reassigned by name or position. Object links are personal research aids and do not establish compliance.

Removing a Project from a session or removing a question during autosave removes the corresponding associations. Reordering the questions, editing tags and changing review marks retain unchanged parent rows. A Project transfer hides links from both users unless both the session and the Project belong to the current User.

### Discuss My Plans

Choose **Guide My Research** from the planning summary. Start with the reviewing office, then check edition timing and any federal topics suggested by the answers. Skipping the state leaves the jurisdiction open and includes all three state sources. Open the linked ThreeD authority for context or follow the official link when its directory ID is unavailable.

Each published change appears once by relationship ID even when both Editions appear. Inspect the evidence and both documents. Leave the checkbox clear to keep a question open. **All Questions** jumps to the list, with open items first. Select a question to revisit it. The checkbox records only personal progress within the dialog and has no effect on catalog review or approval.

Returning to the summary preserves progress. Changing a planning answer resets checklist marks. The Advisor makes no local jurisdiction selection on the user's behalf.

Expand **Published references to check** in the summary or **Recently verified Editions** on an authority card. Read each change from the issuing Edition to the affected Edition. Open **Evidence** at the cited locator to check its scope. The summary compares the recorded relationship date with the planned month. A postponement date alone cannot establish a replacement deadline. Missing dates remain open questions.

The Advisor reads up to five recently verified Editions per authority and up to 25 recent published relationships involving them. Both endpoints must be published under that issuer with known rights and safe HTTPS links. A related Edition may fall outside the five. A failed history lookup leaves the Edition links usable. No result establishes completeness or local applicability.

The **Official reading** section uses a dated selection of government links keyed by authority. Published ThreeD Editions stay separate. When updating the selection, check the linked notices and rerun the month boundary fixtures with `npm run validate -- building-govinfo`.

For an Oregon house, compare March and April 2027 against the [residential transition](https://www.oregon.gov/bcd/codes-stand/pages/orsc-adoption.aspx). Confirm the phase-in prompt changes and the Chapter 1 exception remains visible. A commercial building uses the [structural schedule](https://www.oregon.gov/bcd/codes-stand/Pages/commercial-structures.aspx). A permit month alone cannot establish applicability. For manufactured homes, the HUD rule and postponement illustrate historical research only. Check for subsequent action separately.

In Dashboard → Building Standards → Ask a Question, choose **Discuss My Plans**. Select a building type, intended use, work, state and approximate permit month. **Skip** clears the current answer. **Back** lets you change earlier choices. Skipping the state keeps California, Oregon and Arizona available. The discussion starts without a preselected state, even on a source link.

The summary identifies open questions, links to state sources and suggests federal topics for manufactured homes, public-facing or mixed uses and energy upgrades. The prompts are curated questions, not an applicability test. Expand available published references to check an Edition. An unavailable catalog or empty list leaves the planning questions usable.

Source links open separately. Unsaved answers clear on **Start Over**, **Done**, dismissal or leaving the discussion. To keep them, choose **Save Progress**, give the session a title, optionally add comma-separated tags and select your Projects, then choose **Save Session**. Wait for **Saved**. Subsequent progress autosaves. Use **Edit Session** to adjust tags and links. Removing a Project link leaves the session intact.

Open **My Research** beside **Ask a Question**. Search titles and tags, select an active owned Project or filter to open questions. **Resume** restores the last saved step. If a save fails, retry while the dialog remains open. For a stale revision, save a copy to preserve local work separately. If the first save was interrupted, check My Research before creating another session.

## M2 — United States, California, Oregon and Arizona authority map

The [approved Building Standards schema](threed-building-standards-schema.md) separates shared references, jurisdiction-specific adoptions and optional future reviews.

Use United States → State for geographic navigation. Here, authority identifies who issued a requirement and where it applies. It grants no control over ThreeD Design. California Title 24 belongs to the California Code of Regulations. The California Building Code is Part 2 of that wider collection. Federal requirements may apply independently depending on the activity, facility and responsible parties.

| Source | First research task | Boundary |
| --- | --- | --- |
| U.S. federal | Use the [Department of Justice guide](https://www.ada.gov/resources/disability-rights-guide/) to identify federal accessibility coverage questions and locate the governing statutes, regulations and standards. | Do not assume every federal requirement applies to every building. |
| California statewide | Index the parts of Title 24, their topics, adopting agencies, effective dates and official sources. | Keep edition selection open until relevant dates and scope are known. |
| Oregon | Index the [Oregon Building Codes Division adopted specialty codes](https://www.oregon.gov/bcd/codes-stand/pages/adopted-codes.aspx) by discipline, edition and chapter. | Record effective and mandatory dates separately, including transition periods. |
| Arizona | Review state provisions alongside [municipal adoption by reference](https://www.azleg.gov/ars/9/00802.htm) and [county adoption powers and limits](https://azleg.gov/ars/11/00861.htm). | Verify local adoption, amendments, boundaries and exceptions before naming a governing edition. Do not assign one model code to every Arizona site. |
| Local | Explain when to identify the city, county or other responsible authority. | No pilot locality selected. Statewide guidance cannot settle local requirements. |

For each source, record issuing authority, legal citation, scope, dates, exceptions, source link and review status. Link overlapping requirements without merging them. Escalate unresolved conflicts for qualified review. The first deliverable is a source inventory, not a legal determination.

## Evidence and decision model

The reference library identifies authoritative material. A deterministic evaluator computes measurements and applies reviewed predicates. Conversation explains evidence and asks for missing facts. A conversational response cannot create a binding rule or execute an edit.

For each finding, show the scope, object IDs, Design revision, input provenance, measured values and units, jurisdiction, issuing authority, edition, section link, effective dates, applicable exceptions, reviewer and last verification date. Separate modeled, User-supplied and independently verified facts. Compare at stored precision before formatting.

Use **Checked**, **Potential conflict**, **Missing information**, **Applicability unresolved**, **Outside coverage** and **Professional review**. Reserve Checked for a named, supported check with sufficient evidence. Show unreviewed topics separately. Changing a relevant fact invalidates the prior result and any dependent proposal.

### Additional California sources

- [California Building Standards Commission code editions](https://www.dgs.ca.gov/BSC/Codes) lists the 2025 Title 24 edition effective January 1, 2026. Verify the governing edition and applicable parts for each case.
- [Local amendment guidance](https://www.dgs.ca.gov/BSC/Codes/Local-Amendments-to-Building-Standards---Ordinances) and the [2025 ordinance filing index](https://www.dgs.ca.gov/BSC/Codes/2025-Ordinances) are starting points. Confirm adopted text, local applicability and later changes with the responsible authority. An empty search is insufficient evidence.

### Shared research safeguards

Check reuse and licensing rights before storing, reproducing or distributing source text. Keep zoning, parcel restrictions and private covenants distinct from building standards. No jurisdiction-specific rule or numerical legal threshold has been approved.

## Planning boundary

The six-table catalog and [operator migration](../releases/unreleased.md#building-standards-catalog) are implemented locally. Before connecting the Advisor, review the walkthrough with Marty and agree on supported questions, evidence requirements, privacy boundaries and prototype scope. No automatic compliance mode, background scan, conversation storage, model provider or release bump is included.
