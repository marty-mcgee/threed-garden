import { eq, or } from 'drizzle-orm'
import type { db } from '@/libraries/db/client'
import { buildingAuthorities, buildingStandards, buildingStandardEditions } from '@/libraries/schema/building-standards'
import { authorize, CatalogError } from './service'
import { federalIssuer, ruleIdentity, type RuleReview } from './govinfo-review'
import type { readFederalRegisterMetadata } from './govinfo-server'

type Lookup = (date: string, documentId: string) => ReturnType<typeof readFederalRegisterMetadata>

export async function saveFederalRule(database: typeof db, actor: string, input: RuleReview, lookup: Lookup) {
  if (input?.confirmed !== true || typeof input.documentId !== 'string' || typeof input.issuedOn !== 'string'
    || !/^\d{4}-\d{1,6}$/.test(input.documentId)) throw new CatalogError('Confirm the document before importing.')
  // Do not hold the database transaction open during the external lookup.
  await database.transaction(tx => authorize(tx, actor))
  const result = await lookup(input.issuedOn, input.documentId)
  if (result.status !== 'preview') throw new CatalogError(result.reason === 'rate-limited'
    ? 'GovInfo request limit reached. Try again later.'
    : 'GovInfo could not confirm this document. No records were added.')
  const citation = result.citation
  if (citation.documentClass !== 'RULE' || citation.documentId !== input.documentId ||
    citation.issuedOn !== input.issuedOn || citation.issuer !== input.issuer ||
    citation.title !== input.title || citation.sourceUrl !== input.sourceUrl) {
    throw new CatalogError('The source changed or is ineligible. Open a fresh preview.')
  }
  const issuer = federalIssuer(citation.issuer)
  if (!issuer) throw new CatalogError('No matching federal issuer in the reviewed directory.')
  const identity = ruleIdentity(citation.documentId)
  return database.transaction(async tx => {
    await authorize(tx, actor)
    const [authority] = await tx.select().from(buildingAuthorities)
      .where(eq(buildingAuthorities.authorityKey, issuer.key)).for('share')
    if (!authority || authority.name !== issuer.name || authority.officialUrl !== issuer.url) {
      throw new CatalogError('Resolve the issuer in Authorities before importing.')
    }
    const duplicate = 'This reference or its identifier already exists. Check Standards and Editions.'
    const [existing] = await tx.select({ id: buildingStandardEditions.id }).from(buildingStandardEditions)
      .where(or(eq(buildingStandardEditions.sourceUrl, citation.sourceUrl),
        eq(buildingStandardEditions.editionLabel, identity.editionLabel))).limit(1)
    if (existing) throw new CatalogError(duplicate, 409)
    // The unique standard key also guards concurrent imports of the same document.
    const [standard] = await tx.insert(buildingStandards).values({
      standardKey: identity.standardKey,
      title: citation.title,
      kind: identity.kind,
      issuerId: authority.id,
    }).onConflictDoNothing().returning({ id: buildingStandards.id })
    if (!standard) throw new CatalogError(duplicate, 409)
    const [edition] = await tx.insert(buildingStandardEditions).values({
      standardId: standard.id,
      editionLabel: identity.editionLabel,
      publishedOn: citation.issuedOn,
      sourceUrl: citation.sourceUrl,
      rightsStatus: 'link_only',
      reviewStatus: 'draft',
    }).returning({ id: buildingStandardEditions.id })
    return {
      standardId: standard.id,
      editionId: edition.id,
    }
  })
}
