# Building Standards authority URL review

## January 1, 2027 recheck

Unauthenticated Node 24 GETs to all 32 links in the December table reproduced every status and both redirects. The 27 successful responses had relevant page titles or the expected FEMA PDF media type. ASHRAE and AISC returned 403 for both links. ASTM returned 403 for its homepage and 200 for its catalog. Keep December 31 browser confirmations at organization scope.

California Codes returned 200 in Marty's browser and Node, and 403 in curl and automated Edge. Changing only the Node request's User-Agent from node to curl/8.23.0 and back produced 200, 403, 200. The exact infrastructure policy is unknown.

For future reviews, record client, date, redirect, title or media type for each link. Inspect unexpected destinations and challenge pages manually. Treat a refusal as restricted automation and a timeout as unresolved. Reserve unavailable for independently confirmed missing resources. Record browser evidence separately with its exact scope. Update Setup's dated snapshot and fixtures together. Never infer permission or legal applicability from access.

December 30, 2026 · [Proposed directory SQL](../releases/sql/building-standards-authorities-v0.56.0.sql)

**December 31 decision — ready for manual directory import.** The review covers 16 organization links across four federal, nine national and three state entries. The December 30 table below preserves historical access results. The three automated blocks were followed by manual confirmations and both redirect destinations were checked. This decision supersedes earlier holds for directory metadata only.

[Manual SQL](../releases/sql/building-standards-authorities-v0.56.0.sql) · [Operator instructions](../releases/unreleased.md#building-standards-catalog)

The SQL stores organization websites. None of the 16 values has been established as a supported data API. This review does not authorize automated downloads, republication, or application of any rule to a Design.

I checked the exact SQL destinations with unauthenticated HTTPS GET requests, followed redirects and inspected response titles or PDF type. I separately located a relevant first-party reference for each organization and repeated the check. A 200 indicates a reachable page at check time. A 403 leaves direct access unresolved. Search results alone do not clear a blocked page.

| Proposed organization URL | Direct check | Separate source and scope | Source check |
|---|---|---|---|
| [U.S. Department of Housing and Urban Development](https://www.hud.gov/) | 200 | [Manufactured Housing Programs](https://www.hud.gov/hud-partners/manufactured-home) | 200 |
| [Federal Emergency Management Agency](https://www.fema.gov/) | 200 | [Building Codes Toolkit (guidance PDF)](https://www.fema.gov/sites/default/files/documents/fema_building-codes-toolkit.pdf#page=29) | 200 |
| [U.S. Department of Energy](https://www.energy.gov/) | 200 | [Federal building energy rules](https://www.energy.gov/cmei/femp/federal-building-energy-efficiency-rules-and-requirements) | 200 |
| [U.S. Department of Justice](https://www.justice.gov/) | 200 | [2010 ADA Standards](https://www.ada.gov/law-and-regs/design-standards/2010-stds/) | 200 |
| [International Code Council](https://www.iccsafe.org/) | 200 | [International Codes overview](https://www.iccsafe.org/products-and-services/i-codes/the-i-codes/) | 200 |
| [National Fire Protection Association](https://www.nfpa.org/) | 200 | [NFPA 70 development and revision page](https://www.nfpa.org/codes-and-standards/nfpa-70-standard-for-electrical-wiring/70) | 200 |
| [American Society of Civil Engineers](https://www.asce.org/) | 200 | [ASCE 7-22](https://www.asce.org/publications-and-news/codes-and-standards/asce-sei-7-22) | 200 |
| [ASHRAE](https://www.ashrae.org/) | 403 · automated | [Standard 90.1](https://www.ashrae.org/technical-resources/bookstore/standard-90-1) | 403 · automated |
| [ASTM International](https://www.astm.org/) | 403 · automated | [Building Standards catalog](https://store.astm.org/products-services/standards-and-publications/standards/building-standards.html) | 200 |
| [American Wood Council](https://awc.org/) | 200 | [2024 NDS](https://awc.org/resources/2024-nds) | 200 |
| [American Concrete Institute](https://www.concrete.org/) | 200 | [ACI 318 portal](https://www.concrete.org/topicsinconcrete/318buildingcodeportal.aspx) | 200 |
| [American Institute of Steel Construction](https://www.aisc.org/) | 403 · automated | [AISC 360](https://www.aisc.org/aisc/publications/current-standards/aisc-360) | 403 · automated |
| [International Association of Plumbing and Mechanical Officials](https://www.iapmo.org/) | 200 via [iapmo.org](https://iapmo.org/) | [Uniform Plumbing Code](https://iapmo.org/codes-standards-development/code-development/uniform-plumbing-code/) | 200 |
| [California Building Standards Commission](https://www.dgs.ca.gov/bsc/) | 200 | [Title 24 codes](https://www.dgs.ca.gov/BSC/Codes) | 200 |
| [Oregon Building Codes Division](https://www.oregon.gov/bcd/) | 200 via [division index](https://www.oregon.gov/bcd/Pages/index.aspx) | [Residential Structures Code Program](https://www.oregon.gov/bcd/codes-stand/pages/residential-structures.aspx) | 200 |
| [Arizona State Legislature](https://www.azleg.gov/) | 200 | [§ 11-861 county adoption](https://azleg.gov/ars/11/00861.htm) | 200 |

## ThreeD Learn reading sequence

1. [Where do building standards originate?](../learn/building-standards/building-standards-origins.md)
2. [Which building standards sources can I trust?](../learn/building-standards/building-standards-trust.md)
3. [Which building standards should I follow?](../learn/building-standards/building-standards-applicability.md)

These Markdown drafts use the filename stems as proposed slugs. Before importing into Learn, remove each title heading and replace relative links with verified App reader paths.

## December 31, 2026 follow-up

Marty accepted the workspace presentation. The initial hold was superseded by the manual confirmations below. Marty reported 16 matches after running the SQL. The table above and Setup preserve the December 30 snapshot. This follow-up covers the five flagged organizations only. Direct checks used unauthenticated HTTPS, followed redirects and inspected page titles. Search-index access is recorded separately.

| Organization | Evidence and disposition |
|---|---|
| ASHRAE | Homepage and Standard 90.1 returned HTTP 403 directly. A separate web reader could retrieve both. A [DOE determination](https://www.energy.gov/sites/default/files/2021-07/standard-90-1.pdf#page=4) cites the [same Standard 90.1 page](https://www.ashrae.org/technical-resources/bookstore/standard-90-1). Publisher association corroborated. Confirm ordinary browser access and intended edition before approval. |
| ASTM | Homepage returned 403. The [Building Standards catalog](https://store.astm.org/products-services/standards-and-publications/standards/building-standards.html) returned 200. A [NIST-hosted ASTM example](https://www.nist.gov/system/files/documents/2024/09/12/ASTM-Standard-Walkthrough.pdf#page=3) identifies www.astm.org. Keep the organization URL and store reference distinct. |
| AISC | Homepage and AISC 360 returned 403. The [federal directory of certification programs](https://www.govinfo.gov/content/pkg/GOVPUB-C13-353fbdec9bd1331312920bfe4fc9223c/pdf/GOVPUB-C13-353fbdec9bd1331312920bfe4fc9223c.pdf#page=41) supports historical domain attribution only. Confirm the current publisher page and exact edition manually. |
| IAPMO | The proposed www address and the bare host both ended at [iapmo.org](https://iapmo.org/) with 200. The Uniform Plumbing Code page also returned 200. [Montana’s code books directory](https://bsd.dli.mt.gov/building-codes-permits/code-books) links the same publisher. Redirect confirmed. |
| Oregon | The proposed division URL and its [destination](https://www.oregon.gov/bcd/Pages/index.aspx) both returned the division index with 200. The residential program returned 200. See the [state code index](https://www.oregon.gov/bcd/codes-stand/pages/index.aspx). Redirect confirmed. |

No supported API, redistribution license or jurisdictional applicability was established by these checks. No URL in the import was changed.

### ASHRAE manual confirmation · December 31, 2026

Marty confirmed ASHRAE as an authority and accepted [ASHRAE Online Standards Review](https://osr.ashrae.org/default.aspx) as a supplemental reference for public review drafts and proposals. Retain the [organization website](https://www.ashrae.org/) and [Standard 90.1](https://www.ashrae.org/technical-resources/bookstore/standard-90-1) separately. This confirmation supersedes the pending authority check above. The automated HTTP results remain historical evidence.

Do not treat proposals as adopted requirements. No specific edition, license or API was approved.

### ASTM and AISC follow-up · December 31, 2026

Marty confirmed ASTM International as an authority. Retain its website and separate catalog link. This supersedes the earlier pending manual check. The historical automated 403 remains recorded.

Marty clarified that a free AISC account enables the free ANSI/AISC 360-22 PDF download from [AISC Current Standards](https://www.aisc.org/aisc/publications/current-standards). This supersedes the earlier paid-access report. Classify the reference as link only, free registration required. No account was created and no PDF was downloaded or tested independently. The SQL stores only the AISC organization record.

## Manual review checklist

For each entry, record these details in the review notes. Setup reads a dated snapshot and does not save this checklist.

| Evidence | Record |
|---|---|
| Identity | Authority key, issuer name, reviewer, date and independent evidence linking the organization to the domain |
| Destination | Requested URL, final URL, any redirects, access outcome and page title |
| Document | Title, edition, section, corrections, scope and applicable jurisdiction where known |
| Permission | Terms or license link and what use is permitted, including any restrictions on automated retrieval |
| Decision | Keep pending, reject, or recommend as a directory link. Include reasons and unresolved questions. |

Approval as a directory link does not settle API access, publication rights or which law applies. Stop on a database conflict and review the affected record before retrying.

## Subsequent milestone — licensing and API access

For each proposed integration, record the publisher’s documentation, supported endpoint, access requirements, license terms, allowed storage and display, attribution and review date. Keep the organization link as the fallback where no permission is documented. Obtain separate approval for any new persistence or integration. The current directory contains no credentials or code text.

## Review before use

- Confirm the organization, its role and destination in a normal browser, especially both redirects and the three blocked websites. ASTM’s store page is separate from its homepage. Retain the exact reviewed URL and date.
- Treat agency guidance, publisher catalogs, code development pages and enacted law as distinct evidence. For a Design review, separately establish the relevant edition, jurisdiction, adoption instrument, amendments and dates. Arizona's county statute alone cannot resolve a city's requirements.
- For machine access require issuer documentation identifying the endpoint, authentication, permitted use and data format. Check a representative response against the documentation before enabling a connector. No connector was tested here.
- A Super Admin account check controls who can edit an App record. It provides no evidence of URL ownership. Manual Neon SQL bypasses App roles. This report is a manual review record, with no database trust flag or automatic enforcement.
