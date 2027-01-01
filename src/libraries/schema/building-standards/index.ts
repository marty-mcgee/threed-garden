import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  check,
  date,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { User } from '../auth';
import { project } from '../project';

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

// Private research begins only on explicit Save Progress. Subsequent saves
// compare the owner's revision and update the whole session atomically.
export const buildingAdvisorSessions = pgTable('building_advisor_sessions', {
  id: id(),
  userId: required('user_id').references(() => User.id, { onDelete: 'cascade' }),
  title: required('title'),
  resumeKey: required('resume_key'),
  revision: integer('revision').notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  index('building_advisor_recent_idx').on(t.userId, t.updatedAt, t.id),
  check('building_advisor_session_valid', sql`${t.title} ~ '[^[:space:]]' AND ${t.resumeKey} ~ '[^[:space:]]' AND ${t.revision} > 0`),
]);

const sessionId = () => integer('session_id').notNull();
const sessionForeignKey = (column: AnyPgColumn, name: string) => foreignKey({
  name,
  columns: [column],
  foreignColumns: [buildingAdvisorSessions.id],
}).onDelete('cascade');

export const buildingAdvisorProjects = pgTable('building_advisor_projects', {
  sessionId: sessionId(),
  projectId: integer('project_id').notNull().references(() => project.id, { onDelete: 'cascade' }),
}, t => [
  sessionForeignKey(t.sessionId, 'building_advisor_projects_session_fk'),
  primaryKey({ columns: [t.sessionId, t.projectId] }),
  index('building_advisor_by_project_idx').on(t.projectId, t.sessionId),
]);

export const buildingAdvisorTags = pgTable('building_advisor_tags', {
  sessionId: sessionId(),
  tag: required('tag'),
}, t => [
  sessionForeignKey(t.sessionId, 'building_advisor_tags_session_fk'),
  primaryKey({ columns: [t.sessionId, t.tag] }),
  uniqueIndex('building_advisor_tag_normalized').on(t.sessionId, sql`lower(${t.tag})`),
  check('building_advisor_tag_valid', sql`${t.tag} !~ '(^[[:space:]]|[[:space:]]$)' AND length(${t.tag}) > 0`),
]);

// Exactly one catalog target per bookmark. Derive parents through the catalog.
export const buildingAdvisorReferences = pgTable('building_advisor_references', {
  id: id(),
  sessionId: sessionId(),
  authorityId: integer('authority_id'),
  standardId: integer('standard_id'),
  editionId: integer('edition_id'),
  relationshipId: integer('relationship_id'),
}, t => [
  sessionForeignKey(t.sessionId, 'building_advisor_references_session_fk'),
  foreignKey({
    name: 'building_advisor_authority_fk',
    columns: [t.authorityId],
    foreignColumns: [buildingAuthorities.id],
  }).onDelete('restrict'),
  foreignKey({
    name: 'building_advisor_standard_fk',
    columns: [t.standardId],
    foreignColumns: [buildingStandards.id],
  }).onDelete('restrict'),
  foreignKey({
    name: 'building_advisor_edition_fk',
    columns: [t.editionId],
    foreignColumns: [buildingStandardEditions.id],
  }).onDelete('restrict'),
  foreignKey({
    name: 'building_advisor_relationship_fk',
    columns: [t.relationshipId],
    foreignColumns: [buildingStandardRelationships.id],
  }).onDelete('restrict'),
  unique('building_advisor_reference_scope').on(t.sessionId, t.id),
  unique('building_advisor_reference_authority').on(t.sessionId, t.authorityId),
  unique('building_advisor_reference_standard').on(t.sessionId, t.standardId),
  unique('building_advisor_reference_edition').on(t.sessionId, t.editionId),
  unique('building_advisor_reference_relationship').on(t.sessionId, t.relationshipId),
  check('building_advisor_one_reference', sql`num_nonnulls(${t.authorityId}, ${t.standardId}, ${t.editionId}, ${t.relationshipId}) = 1`),
]);

export const buildingAdvisorProgress = pgTable('building_advisor_progress', {
  sessionId: sessionId(),
  promptKey: required('prompt_key'),
  promptVersion: integer('prompt_version').notNull().default(1),
  referenceId: integer('reference_id'),
  evidenceRevision: integer('evidence_revision'),
  answer: text('answer'),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
}, t => [
  sessionForeignKey(t.sessionId, 'building_advisor_progress_session_fk'),
  primaryKey({ columns: [t.sessionId, t.promptKey] }),
  foreignKey({
    name: 'building_advisor_progress_reference',
    columns: [t.sessionId, t.referenceId],
    foreignColumns: [buildingAdvisorReferences.sessionId, buildingAdvisorReferences.id],
  }).onDelete('cascade'),
  check('building_advisor_prompt_valid', sql`${t.promptKey} ~ '[^[:space:]]' AND ${t.promptVersion} > 0
    AND (${t.evidenceRevision} IS NULL OR (${t.referenceId} IS NOT NULL AND ${t.evidenceRevision} > 0))`),
]);

// Design object IDs live inside the saved Project document. Validate them on
// the server and retain a fingerprint so a changed object needs fresh review.
export const buildingAdvisorObjectLinks = pgTable('building_advisor_object_links', {
  id: id(),
  sessionId: integer('session_id').notNull(),
  projectId: integer('project_id').notNull(),
  promptKey: required('prompt_key'),
  promptVersion: integer('prompt_version').notNull(),
  evidenceRevision: integer('evidence_revision'),
  objectKind: text('object_kind', {
    enum: [
      'door',
      'window',
      'stairs',
    ],
  }).notNull(),
  objectId: required('object_id'),
  fingerprint: required('fingerprint'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  foreignKey({
    name: 'building_advisor_object_project_fk',
    columns: [t.sessionId, t.projectId],
    foreignColumns: [buildingAdvisorProjects.sessionId, buildingAdvisorProjects.projectId],
  }).onDelete('cascade'),
  foreignKey({
    name: 'building_advisor_object_prompt_fk',
    columns: [t.sessionId, t.promptKey],
    foreignColumns: [buildingAdvisorProgress.sessionId, buildingAdvisorProgress.promptKey],
  }).onDelete('cascade'),
  unique('building_advisor_object_identity').on(t.sessionId, t.projectId, t.objectKind, t.objectId, t.promptKey),
  index('building_advisor_object_lookup').on(t.projectId, t.objectKind, t.objectId),
  check('building_advisor_object_valid', sql`${t.objectKind} IN ('door','window','stairs')
    AND ${t.objectId} ~ '[^[:space:]]' AND ${t.fingerprint} ~ '^[a-f0-9]{64}$'
    AND ${t.promptKey} ~ '^(jurisdiction|authority|relationship):.+'
    AND ${t.promptVersion} > 0 AND (${t.evidenceRevision} IS NULL OR ${t.evidenceRevision} > 0)`),
]);
