import { and, desc, eq, inArray, ne } from 'drizzle-orm'
import type { db } from '@/libraries/db/client'
import {
  buildingAuthorities as issuer,
  buildingStandards as standard,
  buildingStandardEditions as edition,
} from '@/libraries/schema/building-standards'
import { directory } from './catalog'

// Issuer grouping is for discovery only. It does not establish local applicability.
export async function publishedReferences(database: typeof db, issuerId: number, key: string) {
  const authority = directory.find(item => item.key === key)
  if (!authority) return []
  const rows = await database.select({
    id: edition.id,
    standardId: standard.id,
    title: standard.title,
    label: edition.editionLabel,
    revision: edition.revision,
    publishedOn: edition.publishedOn,
    verifiedOn: edition.verifiedOn,
    url: edition.sourceUrl,
  }).from(edition)
    .innerJoin(standard, eq(standard.id, edition.standardId))
    .innerJoin(issuer, eq(issuer.id, standard.issuerId))
    .where(and(
      eq(standard.issuerId, issuerId),
      eq(issuer.authorityKey, key),
      eq(issuer.officialUrl, authority.url),
      eq(issuer.name, authority.name),
      eq(edition.reviewStatus, 'published'),
      ne(edition.rightsStatus, 'unknown'),
    )).orderBy(desc(edition.verifiedOn), desc(edition.id)).limit(5)
  return rows.filter(row => {
    if (!URL.canParse(row.url)) return false
    const url = new URL(row.url)
    return url.protocol === 'https:' && !url.username && !url.password
  })
}

export type PublishedReferences = Awaited<ReturnType<typeof publishedReferences>>

export async function advisorSources(database: typeof db) {
  const sources = directory.filter(item => item.area === 'us/federal' || item.area.startsWith('us/states/'))
  const saved = await database.select().from(issuer)
    .where(inArray(issuer.authorityKey, sources.map(source => source.key)))
    .catch(() => [])
  return Promise.all(sources.map(async source => {
    const match = saved.find(row => row.authorityKey === source.key
      && row.name === source.name && row.officialUrl === source.url)
    return {
      ...source,
      id: match?.id ?? null,
      editions: match ? await publishedReferences(database, match.id, source.key).catch(() => null) : null,
    }
  }))
}
