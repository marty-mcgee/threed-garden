import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  check,
  date,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core';
import { User } from '../auth';

// Shared reference material. No Project, Design or Module instance is required.
const id = () => integer('id').generatedByDefaultAsIdentity().primaryKey();
const required = (name: string) => text(name).notNull();
const review = () => ({
  revision: integer('revision').notNull().default(1),
  reviewStatus: text('review_status', {
    enum: ['draft', 'reviewed', 'published', 'superseded', 'withdrawn'],
  }).notNull().default('draft'),
  reviewerId: text('reviewer_id').references(() => User.id, { onDelete: 'set null' }),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  verifiedOn: date('verified_on'),
});

function reviewChecks(prefix: string, row: {
  revision: AnyPgColumn;
  reviewStatus: AnyPgColumn;
  reviewedAt: AnyPgColumn;
  verifiedOn: AnyPgColumn;
}) {
  return [
    check(prefix + '_revision', sql`${row.revision} > 0`),
    check(prefix + '_review', sql`${row.reviewStatus} = 'draft' OR (
      ${row.reviewStatus} IN ('reviewed','published','superseded','withdrawn')
      AND ${row.reviewedAt} IS NOT NULL AND ${row.verifiedOn} IS NOT NULL)`),
  ];
}

export const buildingJurisdictions = pgTable('building_jurisdictions', {
  id: id(),
  jurisdictionKey: required('jurisdiction_key').unique(),
  name: required('name'),
  kind: required('kind'),
  parentId: integer('parent_id').references((): AnyPgColumn => buildingJurisdictions.id, { onDelete: 'restrict' }),
}, t => [
  index('building_jurisdictions_parent_idx').on(t.parentId),
  check('building_jurisdictions_parent', sql`${t.parentId} <> ${t.id}`),
  check('building_jurisdictions_fields', sql`btrim(${t.jurisdictionKey}) <> '' AND btrim(${t.name}) <> '' AND btrim(${t.kind}) <> ''`),
]);

export const buildingAuthorities = pgTable('building_authorities', {
  id: id(),
  authorityKey: required('authority_key').unique(),
  name: required('name'),
  officialUrl: required('official_url'),
}, t => [
  check('building_authorities_fields', sql`btrim(${t.authorityKey}) <> '' AND btrim(${t.name}) <> '' AND btrim(${t.officialUrl}) <> ''`),
]);

export const buildingStandards = pgTable('building_standards', {
  id: id(),
  standardKey: required('standard_key').unique(),
  title: required('title'),
  kind: required('kind'),
  issuerId: integer('issuer_id').notNull().references(() => buildingAuthorities.id, { onDelete: 'restrict' }),
}, t => [
  index('building_standards_issuer_idx').on(t.issuerId),
  check('building_standards_fields', sql`btrim(${t.standardKey}) <> '' AND btrim(${t.title}) <> '' AND btrim(${t.kind}) <> ''`),
]);

export const buildingStandardEditions = pgTable('building_standard_editions', {
  id: id(),
  standardId: integer('standard_id').notNull().references(() => buildingStandards.id, { onDelete: 'restrict' }),
  editionLabel: required('edition_label'),
  publishedOn: date('published_on'),
  sourceUrl: required('source_url'),
  rightsStatus: text('rights_status', {
    enum: ['unknown', 'link_only', 'licensed', 'public_domain'],
  }).notNull().default('unknown'),
  ...review(),
}, t => [
  ...reviewChecks('building_editions', t),
  unique('building_editions_identity').on(t.standardId, t.editionLabel, t.revision),
  check('building_editions_fields', sql`btrim(${t.editionLabel}) <> '' AND btrim(${t.sourceUrl}) <> ''`),
  check('building_editions_rights', sql`${t.rightsStatus} IN ('unknown','link_only','licensed','public_domain')`),
]);

export const buildingStandardProvisions = pgTable('building_standard_provisions', {
  id: id(),
  editionId: integer('edition_id').notNull(),
  locator: required('locator'),
  heading: required('heading'),
  sourceUrl: required('source_url'),
  summary: text('summary'),
  ...review(),
}, t => [
  ...reviewChecks('building_provisions', t),
  foreignKey({
    name: 'building_provisions_edition_fk',
    columns: [t.editionId],
    foreignColumns: [buildingStandardEditions.id],
  }).onDelete('restrict'),
  unique('building_provisions_locator').on(t.editionId, t.locator),
  unique('building_provisions_edition_id').on(t.editionId, t.id),
  check('building_provisions_fields', sql`btrim(${t.locator}) <> '' AND btrim(${t.heading}) <> '' AND btrim(${t.sourceUrl}) <> ''`),
]);

export const buildingStandardAdoptions = pgTable('building_standard_adoptions', {
  id: id(),
  adoptionKey: required('adoption_key'),
  jurisdictionId: integer('jurisdiction_id').notNull(),
  authorityId: integer('authority_id').notNull(),
  editionId: integer('edition_id').notNull(),
  provisionId: integer('provision_id'),
  scopeNote: text('scope_note'),
  effectiveOn: date('effective_on'),
  mandatoryOn: date('mandatory_on'),
  endsOn: date('ends_on'),
  instrumentUrl: required('instrument_url'),
  ...review(),
}, t => [
  ...reviewChecks('building_adoptions', t),
  foreignKey({
    name: 'building_adoptions_jurisdiction_fk',
    columns: [t.jurisdictionId],
    foreignColumns: [buildingJurisdictions.id],
  }).onDelete('restrict'),
  foreignKey({
    name: 'building_adoptions_authority_fk',
    columns: [t.authorityId],
    foreignColumns: [buildingAuthorities.id],
  }).onDelete('restrict'),
  foreignKey({
    name: 'building_adoptions_edition_fk',
    columns: [t.editionId],
    foreignColumns: [buildingStandardEditions.id],
  }).onDelete('restrict'),
  unique('building_adoptions_identity').on(t.adoptionKey, t.revision),
  foreignKey({
    name: 'building_adoptions_provision_fk',
    columns: [t.editionId, t.provisionId],
    foreignColumns: [buildingStandardProvisions.editionId, buildingStandardProvisions.id],
  }).onDelete('restrict'),
  index('building_adoptions_scope_idx').on(t.jurisdictionId, t.editionId, t.effectiveOn),
  index('building_adoptions_authority_idx').on(t.authorityId),
  index('building_adoptions_provision_idx').on(t.editionId, t.provisionId),
  check('building_adoptions_fields', sql`btrim(${t.adoptionKey}) <> '' AND btrim(${t.instrumentUrl}) <> ''`),
  check('building_adoptions_dates', sql`${t.effectiveOn} <= ${t.mandatoryOn}
    AND ${t.effectiveOn} <= ${t.endsOn} AND ${t.mandatoryOn} <= ${t.endsOn}`),
]);

// The source instrument acts on the target. A shared RIN alone is never evidence.
export const buildingStandardRelationships = pgTable('building_standard_relationships', {
  id: id(),
  sourceEditionId: integer('source_edition_id').notNull(),
  targetEditionId: integer('target_edition_id').notNull(),
  relationshipType: text('relationship_type', {
    enum: [
      'amends',
      'corrects',
      'postpones',
      'withdraws',
      'supersedes',
    ],
  }).notNull(),
  evidenceUrl: required('evidence_url'),
  evidenceLocator: required('evidence_locator'),
  effectiveOn: date('effective_on'),
  ...review(),
}, t => [
  ...reviewChecks('building_relationships', t),
  foreignKey({
    name: 'building_relationships_source_fk',
    columns: [t.sourceEditionId],
    foreignColumns: [buildingStandardEditions.id],
  }).onDelete('restrict'),
  foreignKey({
    name: 'building_relationships_target_fk',
    columns: [t.targetEditionId],
    foreignColumns: [buildingStandardEditions.id],
  }).onDelete('restrict'),
  unique('building_relationships_identity').on(t.sourceEditionId, t.targetEditionId, t.relationshipType, t.revision),
  index('building_relationships_target_idx').on(t.targetEditionId),
  check('building_relationships_distinct', sql`${t.sourceEditionId} <> ${t.targetEditionId}`),
  check('building_relationships_type', sql`${t.relationshipType} IN ('amends','corrects','postpones','withdraws','supersedes')`),
  check('building_relationships_evidence', sql`${t.evidenceUrl} ~ '^https://[^/[:space:]]+(/[^[:space:]]*)?$'
    AND ${t.evidenceLocator} ~ '[^[:space:]]'`),
]);
