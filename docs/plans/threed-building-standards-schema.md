# ThreeD App v0.56.x — Building Standards catalog schema

**Catalog naming.** Use `building_standards` for the catalog of named standards. Present **Building Standards Library** as a collection of related records. Start with general questions and comparisons across the United States, California, Oregon and Arizona. A User can browse without opening a Project.

The [six-table catalog](../releases/v0.56.0.md#building-standards-catalog) is the baseline for the [Advisor goal and milestones](threed-building-standards-assistance.md). The [Drizzle schema](../../src/libraries/schema/building-standards/index.ts) also includes the approved [Regulatory History extension](../releases/v0.56.1.md#regulatory-history).

An Edition that changes another is the source. The affected Edition is the target. For example, a postponement points to the rule whose date changes. Each link has a type, an HTTPS evidence URL, a locator such as a section or page, and a revision. The optional effective date applies to the change itself. Leave it empty until confirmed. A publication date, title match or common RIN cannot establish a relationship. The existing reviewer, verification and publication protections apply independently to each relationship revision.

## Ownership

The confirmed Top Module name is **Building Standards**. It sits directly under ThreeD App. The catalog names below are implemented. Application routes remain proposals.

The [Module integration plan](building-standards-module.md) defines the standalone entry point, proposed consumers and delivery sequence.

**Building Standards is an independent ThreeD App Module.** It owns its schema, services, access policies, source review, rules and Advisor interface. The [existing App Module architecture](app-module-architecture.md) is the baseline for this addition. The schema directory is `building-standards` and table names use the `building_` prefix.

The Module can answer general questions without importing ThreeD Design or loading a Project. An optional integration supplies authorized facts and returns advisory findings and proposed changes. Only Design can apply edits. Shared identity stays with the existing User system. No Project junction or saved Module instance is required for catalog browsing.

- [ThreeD schema](../../src/libraries/schema/threed/index.ts) uses `threed_material_library` for User-owned collections and `threed_terrains` with `threed_terrain_revisions` for separately identifiable versions. Reuse the identity and revision distinction. A User leaving the App must not delete an official reference.
- [Project schema](../../src/libraries/schema/project/index.ts) already owns `project_threed` and `project_assets`. Browsing a code creates neither a Module assignment nor an asset. Do not attach catalog tables to either junction.
- [Design documents](../../src/libraries/services/threed/design/document.ts) and [Project Save](../../src/app/api/project/threed-markers/route.ts) retain their current responsibilities. Findings never become validation errors or prerequisites for editing, Undo, Redo or Save.

## First schema slice — the reference catalog

Use generated integer identities for internal joins and stable keys for imports. Keep names and legal citations separate from keys. Follow existing Drizzle camelCase property and snake_case column conventions.

| Catalog table | One record represents | Principal columns and constraints |
| --- | --- | --- |
| `building_jurisdictions` | A geographic scope | `id`, unique `jurisdiction_key`, `name`, `kind`, nullable self-reference `parent_id`. Reject cycles. Parentage is for navigation only. |
| `building_authorities` | An issuing, adopting or administering organization | `id`, unique `authority_key`, `name`, `official_url`. The same organization can issue multiple standards. |
| `building_standards` | A named publication or code family | `id`, unique `standard_key`, `title`, `kind`, `issuer_id` → authorities. Keep its identity stable across editions. |
| `building_standard_editions` | A particular published edition or revision | `id`, `standard_id` → standards, `edition_label`, `revision`, `published_on`, `source_url`, `rights_status`. Unique by standard, edition label and revision. |
| `building_standard_provisions` | An addressable part, chapter, section or exception | `id`, `edition_id` → editions, `locator`, `heading`, `source_url`, optional reviewed `summary`. Unique by edition and full locator. |
| `building_standard_adoptions` | Evidence that an authority adopted an edition or part of it for a scope | `id`, `adoption_key`, `revision`, `jurisdiction_id`, `authority_id`, `edition_id`, optional `provision_id`, `scope_note`, `effective_on`, `mandatory_on`, `ends_on`, `instrument_url`. Require the provision to belong to the same edition. |

An adoption records a documented act. Do not manufacture a state adoption to display a federal source. Direct federal requirements can be browsed by issuer and citation. Before evaluating direct applicability, model the governing scope and evidence separately from adoptions.

### Why separate adoption from edition?

One edition can be adopted in multiple places. One place can have several relevant editions during a transition. A publication date does not establish when a provision governs a particular project. The same jurisdiction may also have multiple responsible agencies.

For example, if two jurisdictions reference the same edition, store one standard, one edition and two adoption records. Changing one jurisdiction's effective date must leave the other record intact. A separately published local amendment gets its own citation. Before supporting amended text, add a reviewed, dated relation between the amending and affected provisions. Until then, flag the amendment for review.

### Source integrity and access

- Give each cited record a stable import identity and revision. Record review status, reviewer, review date and source verification date. Unreviewed records stay out of published answers. Keep withdrawn or superseded revisions available for historical citations.
- Preserve cited content through immutable published revisions and restrictive foreign keys. Validate date order when dates are known. An unknown date or scope cannot imply universal applicability. Use a composite foreign key from adoption to provision and edition.
- Index editions by standard, provisions by edition and locator, and adoptions by jurisdiction, edition and effective date. Permit overlapping periods. Return the reason for ambiguity instead of choosing the newest row.
- Start with official links, citation metadata and authorized summaries. Do not assume reproduction, translation, embedding or redistribution rights. Separate publication permissions from read access. Exclude internal reviewer identities and notes from public responses.
- Keep categories and units typed. Use JSONB only for bounded, versioned structures that have a validator. Keep relationships, dates, citation identity and access checks queryable.

## First comparison without a Design

| Requested scope | Look up | If evidence is incomplete |
| --- | --- | --- |
| United States | Federal issuer, source and scope of coverage | Explain which facts would establish coverage. |
| California | Title 24 parts, editions and applicable agencies | Leave local amendments unresolved. |
| Oregon | Specialty code, chapter and transition dates | Show the difference between effective and mandatory dates. |
| Arizona | State provisions and relevant municipal or county adoption evidence | Ask for a locality only if the User wants local applicability. |

Use the [official starting sources](threed-building-standards-assistance.md#m2--united-states-california-oregon-and-arizona-authority-map) to build all three state inventories in parallel. A comparison returns one independently cited answer per scope. Changing states cannot reuse another state's adoption, exceptions or conclusions.

## Later decisions

| Capability | Proposed storage only if needed | Decision gate |
| --- | --- | --- |
| Curated collections | `building_standard_libraries` and `building_standard_library_items` | Add only if named, independently managed collections need membership, sharing or ordering. A state filter alone needs no library row. |
| Reproducible checks | `building_rules`, `building_rule_revisions`, `building_rule_provisions` | Require reviewed scope, exception handling, units, test cases and exact cited revisions. Use an allowlisted evaluator. No stored executable code. |
| Optional saved reviews | `building_reviews` and `building_findings` | Obtain separate approval for retention, owner access, deletion and sharing. Pin the reviewed Design fingerprint, stable object IDs, assumptions, evidence and rule revisions. Mark results stale after relevant changes. |
| Conversation and proposed edits | Session memory initially | No transcript, inferred location, draft proposal or dismissal saved by default. A confirmed proposal goes through the existing Design editor as one Undo step and the normal explicit Project Save. |

## Delivery order and acceptance

1. **Review the model.** Agree on names, owners, source rights, reviewer responsibility and the boundary between general reference and advice. No database work.
2. **Test on paper.** Trace the same question through all three states. Include an unknown locality, overlapping editions, missing exceptions and a withdrawn source. Confirm that each answer exposes its limits.
3. **Schema implementation.** Define the catalog in a focused Drizzle schema file under `src/libraries/schema/building-standards/`, export it through the [schema index](../../src/libraries/schema/index.ts), review generated SQL and refresh schema documentation. Exercise migrations and constraints in an isolated database. Live rollout requires separate authorization.
4. **Read-only services first.** Test source publication boundaries, independently dated comparisons and source outages. Opening the Advisor without a Project must cause zero Project reads or writes. No standards service failure may affect Design.
5. **Then the Dialog.** Review the comparison flow before connecting selection or geometry. Only later introduce reproducible checks, alternative previews and explicitly approved edits. Test that an otherwise valid Design saves identically with assistance off, unresolved, dismissed or unavailable.
