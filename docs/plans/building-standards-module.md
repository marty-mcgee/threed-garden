# Building Standards Module — v0.56.x integration plan

## Product decision

Building Standards is an [optional paid Module of the ThreeD App Instance](app-module-architecture.md#optional-paid-modules-in-a-threed-app-instance). The ThreeD App Developer and Owner controls its activation. Users may own their research and receive access to features. They do not own the Building Standards Module.

Building Standards is the first optional paid Module in the [ThreeD Billing entitlement plan](billing-module-entitlements.md). The proposed access controls are pending implementation.

The [catalog](threed-building-standards-schema.md) is approved and implemented locally. The [migration instructions](../releases/unreleased.md#building-standards-catalog) cover existing databases. The first standalone Advisor is available locally on Dashboard. Only verified active Super Admins may maintain catalog URLs. GET and same-origin JSON POST at `/api/building-standards/{resource}` verify the account inside each transaction. The operator SQL import is separate from App authorization.

The authority directory supports `GET /api/building-standards/authorities?area=us/national` and returns available areas, matching records and total. Paths include descendants. The service maps stable authority keys to browse areas and topics. Official URLs come from the database. Unmapped authorities appear in the unfiltered list. No jurisdictional adoption is inferred.

Building Standards is an independent ThreeD App Module. The User directs the Design. Standards help the User understand choices. The first experience must be useful when the User has never created a Project.

| Identity | Role | Status |
| --- | --- | --- |
| Building Standards | Independent Top Module | Name and ownership confirmed by Marty |
| Building Standards Library | Browse and compare published references | Proposed surface |
| Building Standards Advisor | Explore guided questions and published sources | Local Dashboard |
| Building Standards Review | Evaluate an explicitly selected scope | Later capability |
| `building-standards` | Schema directory and proposed URL segment | Schema directory implemented |
| `building_standards` | Table of named standards, one row per publication family | Implemented in the local schema |

The [App architecture](app-module-architecture.md) separates a Top Module from its records. The [Project schema](../../src/libraries/schema/project/index.ts) and [asset registry](../../src/libraries/project-assets/asset-registry.ts) serve narrower purposes. A new Top Module does not automatically need a Project junction, asset discriminator or Scene marker. Learn provides an existing example of independent content ownership.

## Save Progress and My Research

The [manual Advisor migration](../releases/sql/building-advisor-sessions-v0.56.2.sql) supplies storage for the [session service](../../src/libraries/services/building-standards/sessions.ts) and authenticated Dashboard actions.

Building Standards owns a private Advisor session. A User can research before creating a Project and later link that same session to several owned Projects. Each Project can reference several sessions. For example, a User comparing two house sites can link a shared energy question to both Projects and keep site-specific ordinance research in separate sessions.

1. **Save Progress** offers a session title, optional personal tags and optional Project links. Before the first explicit save, keep everything in memory. After the server confirms creation, autosave edits to that session, including on resume. Serialize writes and show pending, saved or failed state. Keep pending answers and offer retry on failure.
2. **My Research** lists the signed-in User's sessions by recent activity. Filter by tag, Project or open questions. Resume at the saved planning prompt, summary or research question. Restore answers and reviewed items together.
3. **Link Projects** adds or removes associations without copying the session. Explain that future updates appear through every link. Unlinking or deleting a Project leaves the session intact. Deleting a session removes its links and personal progress only.
4. Dashboard → My Projects → **My Research** opens a read-only view for an active owned Project at `/dashboard/projects/[projectId]/research`. A Project link grants no other person access to private research. Never put answers or tags in URLs, Project configuration, Design snapshots or Scene state.

### Project research

The Project route passes an authenticated owner and one Project ID to the session service. It returns only that Project and its linked sessions, omitting other Project associations. Never use this partial view as a save payload. **Open in Advisor** opens the owner's session in My Research using its ThreeD session ID. **Resume** loads the complete session, including all active owned Project links. Invalid, duplicated or inaccessible session IDs show an unavailable message.

Open questions use the current Advisor prompts and review keys. Saved references use the session's recorded catalog IDs and the current published results. An unavailable reference receives a warning. To link an existing session, choose **Browse My Research**, resume it and select **Edit Session**. Select the Project and apply the changes. Linking changes only the private Advisor session. The Project view has no write controls.

### Identity and failure cases

The service must check session ownership before reading or changing any child row. On each autosave, match session ID, authenticated user ID and expected revision in the update, advance once and write children in that transaction. A zero-row update must stop the write. The update trigger enforces revision increments and immutable ownership. Project links check ownership at insertion and update. Revalidate ownership on reads and saves because a Project can subsequently change hands.

Use stable prompt keys such as `planning:state` or `relationship:42`, with version and evidence revision in separate fields. A progress row may reference only a bookmark in the same session. Preserve bookmark IDs on autosave. Removing a bookmark cascades to its dependent progress. Deleting a session removes its child rows and leaves the catalog and Projects intact.

- Use the authenticated User ID for ownership. Validate current Project ownership on each link and Project lookup. Recheck in the write transaction. Reject stale revisions and preserve local changes for recovery.
- Track jurisdiction prompts by stable scope, authority questions by authority ID and changes by relationship ID. Keep the prompt version and evidence revision with progress. Display order, labels and URLs are unsuitable identifiers. Newly published changes start open. Flag changed or withdrawn evidence for review without disclosing unpublished content.
- Keep personal tags distinct from catalog references. Use typed foreign keys for saved authorities, Standards, Editions and relationships. Follow existing issuer and Edition joins instead of copying catalog text. Personal review never publishes a catalog record.
- Verify resume after reorder, changed answers, unavailable evidence, duplicate links, multiple Projects, unlinking, ownership changes, cross-user denial, stale tabs and failed saves with in-memory fixtures. Confirm no Project Save, Design edits or catalog mutations.

## First journey — compare before designing

**Contextual guidance.** Show the introductory Advisor guide on entry, applicability during state comparison and origins for federal topics. A selected authority offers source verification and sharing help. Unknown IDs offer link recovery. Each expanded question links to one relevant public Guide. Keep Super Admin guides private and preserve the current view when opening Learn.

**Entry.** Offer Building Standards directly from Dashboard. Destination `/dashboard/building-standards`. The initial view asks “What would you like to understand?” and offers **Ask a question**, **Browse sources** and **Compare states**. No Project picker, address requirement, map, Canvas or Design import.

**Source links.** The Advisor uses /dashboard/building-standards?source=ID with the numeric building_authorities.id from this installation. Resolve only directory matches for the supported areas. Join building_standards.issuer_id to that authority and building_standard_editions.standard_id to its Standards. Only published references with resolved rights are visible. Missing, repeated and unknown source IDs never default to another source. Group views use ?view=compare and ?view=federal. External links still open the official websites.

**Question.** “How do I find the standards that apply in California, Oregon and Arizona?”

**Response.** Present a separate federal overview and three peer state results. Each result includes the topic, issuing body, source link, edition or date status, known limits and a next question. On narrow screens use stacked sections in the same order. Keep keyboard focus on the originating control when dismissing a source detail.

| Scope | First useful action | What must stay unresolved |
| --- | --- | --- |
| United States | Explain which facts determine coverage of a federal topic | Applicability without the required facts |
| California | Browse Title 24 by part and adopting agency | Local amendments and the governing edition for a specific proposal |
| Oregon | Compare specialty code editions and transition dates | Which edition governs without timing and scope |
| Arizona | Explain how to locate state, municipal and county sources | A particular locality's adopted code without local evidence |

**Exit.** The User can decline location questions, explore another topic or leave. No Project, review, transcript or location record is created. If one source is unavailable, keep the other results usable and identify the affected scope. Use the [source inventory and walkthrough](threed-building-standards-assistance.md) to evaluate the responses.

## Ownership and data flow

```mermaid
flowchart TD
  App[ThreeD App] --> BS[Building Standards]
  App --> Design[Design]
  BS --> Library[Library]
  BS --> Advisor[Advisor]
  BS --> Review[Review service]
  Advisor --> Library
  Advisor --> Review
  Design -->|User selects facts for review| Review
  Review -->|Findings and options| Preview[Design preview]
  Design --> Preview
  Preview -->|User approves exact changes| Editor[Design editor and Undo]
  Editor -->|Save Project| Save[Existing Project transaction]
```

This diagram shows the two participating Modules only. The App coordinates their interaction. Building Standards can run without loading Design code.

| Owner | Responsibility | Boundary |
| --- | --- | --- |
| User and existing authorization services | Establish identity and permissions | Project edit access never grants catalog publication rights. |
| Building Standards | Own citations, source review, comparisons, rule versions and explanations | Never write Design geometry, Project configuration or saved view state. |
| Design | Resolve selected IDs, measure geometry, validate previews, handle locks, Undo and Redo | Send only explicitly selected facts. Recheck all affected objects before applying changes. |
| Project | Enforce membership and authorization, preserve the existing Save transaction | Browsing requires no Project access. Declining advice cannot block Save. |
| Dashboard and Admin | Present navigation and authorized maintenance controls | Route placement does not transfer ownership. |

## Proposed implementation sequence

### 1. Schema and source review

Review the [approved six-table catalog](threed-building-standards-schema.md) first. For each jurisdiction and source, identify who can submit, review, publish, supersede and withdraw it. Start with references and permitted summaries. No reproduction or redistribution rights are assumed.

Trace one publication through two editions and two jurisdictions. A jurisdiction can reference many editions, and an edition can have multiple adoption records. A review must retain the precise source revision it used. A withdrawn source must not be silently replaced in a historical answer. Do not introduce a saved Module instance until a User-owned collection or saved review has a defined lifecycle.

### 2. Services and read access

The following consumer operations remain proposals.

| Operation | Input | Output |
| --- | --- | --- |
| Browse references | Topic, optional jurisdiction and date | Published sources, edition history and coverage gaps |
| Compare jurisdictions | One question and a set of jurisdictions | Separate results with attributable evidence, including partial failures |
| Explain a citation | Exact source revision and locator | Permitted summary, official link, scope and verification date |
| Review selected facts, later | Authorized facts, units, assumptions and an opaque revision token | Findings, missing inputs and options tied to the same token |

Browsing and comparing must work with a fixture catalog and no conversational provider. Keep external processing disabled until data handling, licensing and consent are decided. Never send the whole Project by default.

### 3. Maintenance and standalone experience

First test a draft → reviewed → published → superseded or withdrawn workflow with fictitious records. Deny publication to ordinary readers and reject direct requests for unpublished material. Plan Admin separately under the existing Admin page blueprint. Build the standalone Dashboard experience against the same published read service. Neither surface should rely on the Scene.

### 4. Optional Design integration

Only after the standalone workflow is accepted, add an explicit **Ask Building Standards** action in Design. Opening the dialog starts in general guidance. **Review selection** shows which facts would be shared before requesting them. A read-only User may inspect permitted information without gaining edit access.

For an approved proposal, Design checks the revision, selected scope, permissions, locks and affected geometry again. A stale response requires a new review. Keep the current Design available at every step. Apply an accepted change as one history entry. No background correction, forced acknowledgement or automatic Save.

## First acceptance checklist

- Open from Dashboard with no Project. Verify zero Project queries, writes, geometry imports and Scene mounts.
- Run a three-state comparison. Remove one source and verify that its absence does not change the other two answers.
- Switch states and dates. No citation or conclusion may leak between scopes. Preserve uncertainty where a locality is unknown.
- Attempt to read a draft as an ordinary User. Confirm it stays out of search, direct access and Advisor answers.
- Turn off the Advisor service. Confirm the Library remains available and unrelated Design work continues.
- Before Design integration, test cancel, dismissal, stale selection, permission loss, locked Levels, one-step Undo and failed Save recovery with mocked persistence.

## Decisions for Marty

1. Should general reference browsing be available to guests, or start with signed-in Users only? No access expansion is assumed.
2. Should source publication require a second reviewer? Decide who can approve before defining role grants.
3. Should the first prototype open on the Library or on the Advisor? Both should share the same source records.

This plan authorizes no functional changes, database writes or release work. The first proposed prototype is an isolated comparison using fixtures, without a live database or external provider.
