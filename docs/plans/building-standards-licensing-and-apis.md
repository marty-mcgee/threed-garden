# Building Standards licensing and API review

December 31, 2026 · Phase 3 research · No external integration enabled

## Decision for this milestone

Keep all 16 directory entries as organization links. The catalog can identify an issuer without storing a copy of its publications. The App has no verified content license from this review. These are proposed editorial and engineering limits for ThreeD Garden. Individual agreements may differ.

| Intended use | Current decision | Evidence required to expand |
|---|---|---|
| Link and identify | Use the issuer, title, edition, locator and official URL after checking the source. | Preserve the access date and relevant corrections. |
| Store or display text, tables, figures or PDFs | Defer. Keep link-only provision summaries empty under the current service. | Identify the exact work, rightsholder, eligible audience, permitted formats, attribution, expiry and removal process. |
| Convert provisions into rules or automated advice | Defer. | Confirm permitted processing, source revision, adoption, exceptions, review and withdrawal behavior. |
| Connect an API | Research only. | Confirm the supported endpoint, terms, credentials, request limits, retention and redistribution separately. |

## Evidence by publisher

| Publisher | Evidence | ThreeD action |
|---|---|---|
| ICC | [Code Connect](https://solutions.iccsafe.org/codeconnect) describes a supported code integration with implementation and content licensing agreements. | Request scope and pricing only after authorization. Confirm the exact editions, jurisdictions, local amendments and downstream display rights. |
| ASHRAE | [Permissions and Licensing](https://www.ashrae.org/permissions) provides a reuse request process. The [review portal](https://osr.ashrae.org/default.aspx) covers proposals. | Keep published standards and proposed changes separate. No programmatic access approved. |
| ASTM International | [License agreement](https://store.astm.org/media/pdf/ASTM_License_Agreement.pdf) limits sharing and commercial uses under its terms. | Check the specific subscription agreement before processing content. Do not use an individual account as an App credential. |
| AISC | [Current Standards](https://www.aisc.org/aisc/publications/current-standards) addresses downloads. [Copyright Permissions](https://www.aisc.org/aisc/publications/copyright-permissions/) separately covers reproduction. | Keep AISC 360-22 link only. Marty reports free registration for PDF access. No copy obtained. |
| NFPA, ASCE, AWC, ACI and IAPMO | [Directory evidence](building-standards-url-review.md) identifies publication pages. | Licensing and API terms remain unverified for each publisher. |
| HUD, FEMA, DOE and DOJ | [Federal references](building-standards-url-review.md) cover different programs. | Verify coverage and content ownership for each artifact, including third-party references. No blanket permission assumed. |
| California, Oregon and Arizona | [State examples](../learn/building-standards/building-standards-applicability.md) identify sources for adoption research. | Check each adoption instrument, amendments, dates and incorporated works separately. No state connector validated. |

## Candidate services

- **GovInfo** is the recommended first technical study. [GPO’s API overview](https://www.govinfo.gov/features/api) documents JSON metadata for packages and granules and use of an api.data.gov key. Use the [API documentation](https://api.govinfo.gov/docs/) to select one federal record. This would support citation discovery. It cannot establish a local adoption.
- **eCFR** publishes [API documentation](https://www.ecfr.gov/developers/documentation/api/v1). Evaluate a dated federal citation against the official publication before proposing a retrieval path. Scope, request limits and reuse need separate checks.
- **ICC Code Connect** is the model-code candidate. Treat integration access and content licensing as separate decisions. Obtain contractual scope before prototyping against a live service.

These findings come from published documentation. The subsequent read-only experiment used the public demo key. No account, private key or commercial agreement was obtained.

## Commercial evaluation

[ICC Code Connect pricing](https://solutions.iccsafe.org/codeconnect) separates implementation from annual title subscriptions. ICC describes company pricing by employee count and title count. Jurisdiction pricing uses population and title count. Its overview mentions client license keys across vendors. Confirm eligibility for ThreeD Garden before relying on that model. No dollar quote was established.

| Option | Benefit | Decision |
|---|---|---|
| Publisher links | Low integration effort, readers consult the publisher | Retain as the baseline. |
| ICC vendor agreement | Potential in-App retrieval of licensed code content | Defer until coverage, permitted uses and total price are known. |
| Customer license | May serve organizations that already license ICC titles | Confirm third-party use, access revocation and tenant separation first. |

For a comparable written quote, request the IRC and IBC separately, then price California, Oregon and Arizona coverage including amendments and historical editions. Verify whether each state or locality requires other agreements. Ask about sandbox access, quotas, availability commitments, attribution, excerpts, caching, export, automated analysis and deletion on termination. Compare first-year implementation plus annual title fees, support and any usage charges against renewal cost. Do not commit to a vendor until the covered titles and permitted user workflows are explicit. No vendor contacted.

## Offline GovInfo experiment

The [offline adapter](../../src/libraries/services/building-standards/govinfo-preview.ts) models one Federal Register issue using the [GPO package summary documentation](https://api.govinfo.gov/docs/) and [GPO examples](https://github.com/usgpo/api). Run `npm run validate -- building-govinfo`. The synthetic record tests the output allowlist, date and ID consistency, canonical link, missing provenance and failure states. No HTTP client, credentials or database are involved.

The experiment assumes a single governmentAuthor1 and an FR-YYYY-MM-DD issue ID with matching dateIssued. It does not establish that live records always contain these fields or that the issue publisher issued a particular rule. Verify representative issue and granule responses before live integration. No effective date, adopted status or Design advice is inferred.

Before operational use, select the target program, confirm terms and operator authorization, and agree on a server-only access design. The existing rights status field cannot store a license agreement, its expiry or a permitted audience. Any persistence expansion requires separate approval.

## Server metadata experiment — December 31

[Read-only server adapter](../../src/libraries/services/building-standards/govinfo-server.ts) · [GPO API reference](https://api.govinfo.gov/docs/)

The caller supplies an issue date, optional document ID and server-side key. Only validated Federal Register summary URLs are requested. Redirects are rejected, the timeout is ten seconds and the response cap is 512 KiB. The adapter emits citation metadata only. The Super Admin [Explorer](../../src/app/admin/building-standards/govinfo/page.tsx) uses a permission-checked server action for explicit searches and document previews. Search and preview remain read-only. The separate [import service](../../src/libraries/services/building-standards/govinfo-import.ts) verifies the Super Admin before source retrieval and again in the write transaction. It requires an exact approved issuer match and confirmed RULE citation, and stores one Standard plus a link-only draft Edition. The document number identifies the Standard key and Edition label. No full text, review attestation, new authority, adoption, effective date or Project content is saved. The confirmation is distinct from the later editorial Review action.

## Explorer access and transport

The server submits a quoted phrase to GovInfo’s [search service](https://github.com/usgpo/api) restricted to the Federal Register. Search response fields are limited to date, title, validated document ID, counts and pagination marker. Unsupported entries are omitted and counted. Preview resolves metadata separately. Do not treat the search response’s government author as the rule issuer.

The server reads an optional GOVINFO_API_KEY. Without a configured value, it uses the public demonstration quota and displays a notice. No credential belongs in client props or browser URLs. The demonstration quota is shared and can be exhausted. The dedicated-key service check verified live pagination. Review usage limits before production rollout.

| Case | Observed result |
|---|---|
| [September 16 issue](https://www.govinfo.gov/app/details/FR-2024-09-16) | Issue metadata returned National Archives and Records Administration. |
| [HUD 2024-20946](https://www.govinfo.gov/app/details/FR-2024-09-16/2024-20946) | A separate housing counseling rule verified the single-agency document shape. |
| [HUD 2024-20545](https://www.govinfo.gov/content/pkg/FR-2024-09-16/html/2024-20545.htm) | The initial index omitted this ID and the summary endpoint returned HTTP 400. The dedicated-key follow-up returned HTTP 200. The earlier failure remains unexplained. |

The preview requires matching date, collection, ID and canonical link. Document previews require a single agency and a document class. Unsupported or incomplete records stay unavailable. Never infer that a source does not exist from a failed lookup. Before enabling an App integration, investigate coverage gaps, multi-agency records, service limits and content terms.
