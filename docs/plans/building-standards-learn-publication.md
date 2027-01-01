# Building Standards Learn publication plan

## Advisor and catalog walkthroughs

Learn category Building Standards (ID 2) contains eight Guides on Test. The [featured category](http://localhost:4444/learn#building-standards) lists the three introductory Guides and User Guides 33 and 34. The three Super Admin walkthroughs remain private drafts. Captures show actual App components rendered in isolation.

- [Explore Building Standards on Test](http://localhost:4444/learn/guides/building-standards-advisor)
- [Find and share a source on Test](http://localhost:4444/learn/guides/building-standards-sources)

- 33 [Explore Building Standards before starting a Design](../learn/building-standards/building-standards-advisor.md)
- 34 [Find and share a Building Standards source](../learn/building-standards/building-standards-sources.md)
- 35 [Build a reference from Authority to Edition](../learn/building-standards/building-standards-catalog.md)
- 36 [Search GovInfo and review a draft import](../learn/building-standards/building-standards-govinfo.md)
- 37 [Review a change in Regulatory History](../learn/building-standards/building-standards-history.md)

## Original introductory guides

December 31, 2026 · Published and public on localhost:4444 after Marty’s approval. A signed-out Edge session verified all three reader titles and complete API bodies. No separate installation was updated.

- [Guide 30 — Origins](http://localhost:4444/learn/guides/building-standards-origins)
- [Guide 31 — Trust](http://localhost:4444/learn/guides/building-standards-trust)
- [Guide 32 — Applicability](http://localhost:4444/learn/guides/building-standards-applicability)

The workflow below remains a reference for other targets.

The records below have IDs 30, 31 and 32 in reading order. Use the existing records for review. Do not recreate them. See [verification evidence](../releases/unreleased.md#building-standards-catalog).

## Reading order and proposed slugs

| Source draft | Stable slug | Editorial check |
|---|---|---|
| [Where do building standards originate?](../learn/building-standards/building-standards-origins.md) | `building-standards-origins` | Distinguish a publisher, an adopting government and a permitting office. |
| [Which building standards sources can I trust?](../learn/building-standards/building-standards-trust.md) | `building-standards-trust` | Distinguish publisher identity, accessibility, rights and legal effect. |
| [Which building standards should I follow?](../learn/building-standards/building-standards-applicability.md) | `building-standards-applicability` | Recheck the California, Oregon and Arizona examples against current primary sources before publication. |

The drafts introduce concepts. Keep the App interface walkthrough separate until actual screen captures are available. The [directory review](building-standards-url-review.md) remains independent of Learn editorial approval.

## Prepare private copies

1. Start with Test after Marty confirms the destination and save operation. Use the existing authenticated Super Admin editor. Confirm the proposed slugs and owner before writing. Compare any occupied slug with the saved record and stop on conflicting ownership or content.
2. Use the first Markdown heading for the title. Remove that heading from the body. Convert the four sibling links to the reader path pattern `/learn/guides/{slug}` only in the editorial copies. Keep relative links in the repository for Setup preview. Avoid replacing unrelated category assignments or bulk-importing starter content.
3. Explicitly set Active on, Published off and Public off for all three copies. The create parser defaults Public to true when omitted. Record returned IDs, slugs and revisions. If a response is ambiguous, look up the slug again before retrying.
4. Reopen all three records and compare content, flags, attribution and cross-links. Verify the signed-in reader renders each full body and all four links resolve. Verify a guest cannot retrieve any private draft. Record actual results before sharing reader URLs.

## Publication decision

Obtain separate authorization for Production saves and public release. Repeat the lookup and private checks on the target. Recheck source dates, amendments and quotations. Use current revisions for updates. The guides link to each other, so avoid exposing broken navigation during rollout. If publishing individually, omit cross-links until all three readers are available, then restore them and check each from a signed-out session. If a check fails, stop rollout and report which records are visible. Do not overwrite a concurrent edit.

## Offline preparation evidence

The existing Learn input parser accepted three in-memory draft bodies with Active true, Published false and Public false. All four relative link targets matched a proposed slug. The mocked Learn validation suite passed. No live slug, owner, reader, visibility or publication claim follows from those checks.
