# ThreeD App: Schema-First, Top-Down Module Plan

## Optional paid Modules in a ThreeD App Instance

~~~text
ThreeD App Instance
│
├── Design
├── Multimedia
├── Traffic
├── Learn
├── Account
│   └── Billing
└── Building Standards    [Optional / Paid]
~~~

This diagram groups Billing under Account for the Instance experience. The Schema-First Top Modules remain Design (`threed`), Multimedia, Traffic, Billing and Learn. Billing's broader database relationships remain pending. Preserve existing identities and ownership while reviewing the proposed Account grouping.

The ThreeD App Developer and Owner controls activation of Building Standards for the Instance. Users may own research and receive access without owning the Module.

| Decision | Authority |
|---|---|
| Which optional Modules are active in this installation? | The ThreeD App Developer and Owner, at the App Instance level |
| Who can administer an active Module? | Authorized administrative roles within that Instance |
| Which features may a User use? | The active Module's access rules, applicable Billing entitlements and resource permissions |
| Who owns an individual Cart, Order or research session? | The existing ownership rules for that record |

An individual purchase cannot activate a Module for the installation. Instance activation alone grants no User administrative privileges. Keep activation independent of any particular payment provider. No App Instance storage model or licensing mechanism is approved by this decision.

## Related commerce plans

[Ecommerce](threed-ecommerce.md) and [Cart](threed-cart.md) remain separate proposals outside the diagram. Cart connects to Billing through transactions. ThreeD owns Cart and Order identities in the proposal. Stripe is one possible payment provider.

## Next milestone — Instance activation and User access

See the [M1 saved session review](instance-access-review.md) for verified ownership, missing enforcement and the remaining rollout checks.

Planning only. The first review must distinguish installation availability, paid access and permission to use a specific record. A successful checkout alone cannot answer all three questions.

1. **Trace one saved research session.** Follow the signed-in User from Dashboard through the Advisor and Project Scene to the session owner and Project permission checks. Compare with [Billing](../../src/libraries/schema/billing/index.ts) and [access evidence](../../src/libraries/services/billing/standards-access.ts). Identify where the installation is distinguished from the payment environment. Record missing checks and unresolved relationships. Avoid assuming an authentication provider account represents the App Instance.
2. **Apply the approved activation rules.** The App Owner controls activation per installation. While disabled, allow eligible research owners to read saved history through Account only. Preserve every record. Treat unknown activation as a separate failure case and block new paid operations until verified.
3. **Review the proposed Building Standards pilot** against the cases below. Trace Dashboard, Project, Scene, Admin, Learn and Plans to their server handlers. Keep public guidance, administration and private research permissions distinct. Identify any purchase path that could sell unavailable access.
4. **Validate before rollout.** Use mocked evidence for every case, including direct requests, another User's session, revoked Project permissions and repeated disable/enable cycles. Require unchanged record IDs, tags, links and Project contents. Verify authorized access returns without duplicate records. Reserve signed-in testing for localhost:4444.

| Instance | User evidence | Proposed private research behavior |
|---|---|---|
| Active | Verified current eligible subscription and add-on | `full` within existing ownership and Project permissions |
| Active | Verified prior access only | `read` for authorized saved research |
| Active | Verified pre-launch research without paid history | `read` for those owned sessions only |
| Active | No paid or pre-launch evidence | `none` |
| Active | Billing unavailable | No writes. Allow read only with independently verified history and permissions |
| Disabled | Any | Account-only reading of authorized saved history, including pre-launch research. Stop new Module work and add-on purchases |
| Unknown | Any | Block new work and purchases. Show temporary unavailability without changing subscription records |

Review findings before implementation. Any storage expansion requires explicit approval and manual SQL. Keep P8.5 paused and track signed-in Test Checkout and webhook delivery separately.

## Earlier architecture baseline

This plan documents the App's **existing Schema-First, Top-Down architecture**, reaffirmed by the Developer on October 28, 2026. The architecture has always governed this App; it is not a new structure to create. This record corrects the agent's understanding and supersedes conflicting planning assumptions. Work must follow the existing schemas, identities, ownership and relationship conventions. Earlier implementation and validation evidence remains in the [v0.30.0 release record](../releases/v0.30.0.md).

The requested [data structure visualization](../developers/APP_DATA_STRUCTURE.md) provides an interactive view of the existing tables, fields and relationships. It is a reference for understanding the App, not a redesign prerequisite.

The [October 29 v0.30.0 integration reassessment](../releases/v0.30.0.md#october-29--integration-reassessment-and-next-steps) applies this structure to the existing Album implementation and the Radio/TRADE Scene milestone. Feature scope, concrete corrections, delivery order and verification remain in that release record.

## v0.56.x catalog implementation

The [Building Standards schema](../../src/libraries/schema/building-standards/index.ts) adds the sixth Top Module to the working tree. The catalog is independent of Project assignments. The Advisor and its integration are still planned.

Marty established **Building Standards** as an independent Top Module under ThreeD App. It owns the reference catalog, review workflow, services and Advisor. Users can explore standards without a Project. Design may request advice and retains control over all Design edits. The [Module integration plan](building-standards-module.md) describes the proposed boundaries and first delivery. The structure below records the implemented v0.55.0 baseline.

## Established structure through v0.55.0

ThreeD App has five peer **Top Modules**: Design, Multimedia, Traffic, Billing and Learn. In this hierarchy, Design names the existing `threed` domain. A saved Design is one record type within that domain. Billing is also called **ThreeD Billing**.

```mermaid
flowchart TB
  App[ThreeD App]
  App --> Design[Design]
  App --> Multimedia[Multimedia]
  App --> Traffic[Traffic]
  App --> Learn[Learn]
  App --> Billing[Billing]
```

Each Top Module owns its sub-modules and records. Top Modules connect through **many-to-many relationships**. The schema defines those relationships, their identities and ownership before services, APIs, editors or runtime interactions are implemented.

The implementation order is:

**Module hierarchy → schema identities and relationships → ownership and validation → services/API → Admin controls → front-end and Scene behavior.**

Dashboard and Admin are application surfaces. Navigation placement, appearance keys, routes and record names do not define relationship ownership. Each relationship requires defined endpoints, cardinality and ownership. ThreeD Billing records each tracked Scenario launch under its owner and Project. [Reporting relationships](account-billing-schema.md)

## Identity and relationship contract

| Level | Meaning |
| --- | --- |
| Top Module | A peer domain under ThreeD App that owns its sub-module types and records. |
| Saved Module instance | A persisted configuration or collection within a Top Module, where the schema defines one. Its ID is distinct from a content-record ID. |
| Sub-module | A type within its owning Top Module, such as Models within ThreeD or Albums within Multimedia. |
| Record | A particular Model, Album or other typed entity, identified by its actual primary key. |
| Project assignment | Explicit membership of a Module instance or asset in a Project, with its own scope and authority. |
| Scene instance | A particular placed object within a Project, retaining its runtime marker identity and reference to its source record. |

Read each relationship through its owning Top Modules, endpoint identities, cardinality, Project scope, permissions, uniqueness and deletion behavior in the existing schema and callers. Concrete record associations express uses of the Module integration. Project membership and reusable catalog associations remain distinct. These distinctions do not imply a new root-to-root junction or replacement relationship system.

The Developer's example is **ThreeD → Model "Design: Radio" ↔ Multimedia → Album "TRADE"**, with the Album also assigned to **ThreeD Garden Demo Project**. Selecting the placed Radio should expose Album information and Tracks through its interaction UI. "Design:" is part of the Model's name; it does not turn that record into an architectural Design. This feature must use the App's established relationship architecture.

## Existing schema references

The local schema audit found the following structure:

| Top Module | Current Module table | Current Project junction |
| --- | --- | --- |
| Design | [threed](../../src/libraries/schema/threed/index.ts) | `project_threed` |
| Multimedia | [multimedia](../../src/libraries/schema/multimedia/index.ts) | `project_multimedia` |
| Traffic | [traffic](../../src/libraries/schema/traffic/index.ts) | `project_traffic` |
| Learn | [learn_guides](../../src/libraries/schema/learn/index.ts) is the current content table; no comparable saved Module-instance table is declared | None declared |
| Billing | [billing](../../src/libraries/schema/billing/index.ts) stores Paid Accounts. Each has one User owner. | Scenario runs reference their Project directly. |

The [Project schema](../../src/libraries/schema/project/index.ts) already has Project-to-Module many-to-many junctions. Its `project_assets` table distinguishes `module_type` / `module_id` from `asset_type` / `asset_id`. Models and Albums are reusable catalogs; neither currently has a direct foreign key to its respective root Module table. Scenarios and Simulations have explicit Project/ThreeD references. Follow these existing distinctions rather than replacing them with an assumed uniform hierarchy of foreign keys.

The current [Project asset registry](../../src/libraries/project-assets/asset-registry.ts), workspace settings and Project templates enumerate only ThreeD, Multimedia and Traffic. These are observations about those particular capabilities. They neither change Learn's Top Module identity nor independently establish a need for new tables or Project support.

The applied `threed_multimedia_albums` table represents **ThreeD record ↔ Album** relationships. Its `module_type` column currently means a sub-module discriminator such as `model` or `plant`; it does not mean the Top Module identity used by `project_assets.module_type`. This describes the table's actual role, not a requirement to add a separate root ThreeD/Multimedia instance pair. Preserve the applied table and existing data while reviewing recent changes against the established App architecture.

The unaccepted `learn → learn_guides` Album mapping and guide-editor controls have been excluded from the current application path. Learn remains a peer Top Module with its existing shared guide CRUD. The retained follow-up SQL is on hold and must not be executed. Neither a Guide-to-Album relationship nor a new Learn root table is a prerequisite for the ThreeD/Multimedia integration.

The [appearance registry](../../src/libraries/config/module-appearance.ts) legitimately includes surfaces, Top Modules and sub-modules for styling. Its keys must not become schema authority. Relationship controls must use the owning domain and record identity established by the schema and existing application contract; inferring them from route appearance has already produced a Designs/Project ownership mismatch.

## Review of recent work

- Trace the existing relationship endpoints and Project scope through schemas, services and callers before evaluating a recent change.
- Check that recent v0.30.0 additions preserve the owning Top Module, actual record identity and existing permission rules.
- Reuse the existing Project-to-Module and Project Assets paths, catalog identities and shared-content authority where applicable.
- Treat different Module implementations as facts to understand, not automatic requests for replacement tables, new relationships or uniform persistence.

The review concerns whether recent work follows the App's established architecture. A new schema map, architecture proposal or migration is not a prerequisite. Ask only about a concrete ambiguity that remains after inspecting the relevant existing implementation.

## Next Steps

1. Review the recent v0.30.0 changes against existing schemas and working relationship paths.
2. Identify specific deviations and propose focused corrections that reuse established owners and contracts. Do not presume that anything new must be created.
3. Apply authorized corrections, then validate the affected behavior and update the release evidence. Preserve drafts, explicit Save, Project ownership and runtime instance identity.

Preserve the applied [threed-albums.sql](../developers/sql/threed-albums.sql) work; do not rerun it. The retained [threed-albums-learn.sql](../developers/sql/threed-albums-learn.sql) remains on hold. This documentation correction authorizes no schema changes, live SQL or deployment. [Working boundaries](../../AGENTS.md) remain in force.
