import { and, desc, eq, inArray, ne, or } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import type { db } from '@/libraries/db/client'
import {
  buildingAuthorities as issuer,
  buildingStandards as standard,
  buildingStandardEditions as edition,
  buildingStandardRelationships as relationship,
} from '@/libraries/schema/building-standards'
import { directory } from './catalog'

function safeLink(value: string) {
  if (!URL.canParse(value)) return false
  const url = new URL(value)
  return url.protocol === 'https:' && !url.username && !url.password
}

async function publishedHistory(database: typeof db, issuerId: number, ids: number[]) {
  const target = alias(edition, 'target')
  const affected = alias(standard, 'affected')
  const rows = await database.select({
    id: relationship.id,
    revision: relationship.revision,
    sourceId: edition.id,
    sourceTitle: standard.title,
    sourceLabel: edition.editionLabel,
    sourceUrl: edition.sourceUrl,
    targetId: target.id,
    targetTitle: affected.title,
    targetLabel: target.editionLabel,
    targetUrl: target.sourceUrl,
    type: relationship.relationshipType,
    effectiveOn: relationship.effectiveOn,
    verifiedOn: relationship.verifiedOn,
    evidence: relationship.evidenceUrl,
    locator: relationship.evidenceLocator,
  }).from(relationship)
    .innerJoin(edition, eq(edition.id, relationship.sourceEditionId))
    .innerJoin(standard, eq(standard.id, edition.standardId))
    .innerJoin(target, eq(target.id, relationship.targetEditionId))
    .innerJoin(affected, eq(affected.id, target.standardId))
    .where(and(
      or(inArray(edition.id, ids), inArray(target.id, ids)),
      eq(standard.issuerId, issuerId),
      eq(affected.issuerId, issuerId),
      eq(relationship.reviewStatus, 'published'),
      eq(edition.reviewStatus, 'published'),
      eq(target.reviewStatus, 'published'),
      ne(edition.rightsStatus, 'unknown'),
      ne(target.rightsStatus, 'unknown'),
    )).orderBy(desc(relationship.verifiedOn), desc(relationship.id)).limit(26)
  return {
    limited: rows.length > 25,
    entries: rows.slice(0, 25).filter(row => safeLink(row.evidence) && safeLink(row.sourceUrl) && safeLink(row.targetUrl)),
  }
}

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
  const visible = rows.filter(row => safeLink(row.url))
  if (!visible.length) return []
  const history = await publishedHistory(database, issuerId, visible.map(row => row.id)).catch(() => null)
  return visible.map(row => ({
    ...row,
    historyLimited: history?.limited ?? false,
    history: history?.entries.filter(item => item.sourceId === row.id || item.targetId === row.id) ?? null,
  }))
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
