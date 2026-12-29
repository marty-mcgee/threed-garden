// lib/schema/projects/index.ts
import { pgTable, pgEnum, text, varchar, timestamp, boolean, jsonb, serial, index, unique, uniqueIndex, integer, decimal, uuid, foreignKey, check } from 'drizzle-orm/pg-core';
import { relations, sql } from 'drizzle-orm';
// PROJECT OWNER
import { user } from '../auth';
import type { Organization } from '../../services/project/organization';
import type { Proposal } from '../../services/project/proposal';
import type { ProjectVersionSnapshot } from '../../services/project/version-snapshot';
// MODULE RELATIONSHIPS
import { multimedia } from '../multimedia';
import { threed } from '../threed';
import { traffic } from '../traffic';

// ============================================
// ASSET TYPE ENUM
// ============================================

export const assetTypeEnum = pgEnum('asset_type', [
  // Music v0.8.0
  'multimedia_albums',
  'multimedia_tracks',
  'multimedia_links',
  'multimedia_media',
  
  // ThreeD v0.9.0
  'threed_plants',
  'threed_beds',
  'threed_plantings', // ✅ v0.12.0
  'threed_layers',
  'threed_markers',
  'threed_models',
  'threed_terrains',
  'threed_characters',
  'threed_tasks',
  'threed_harvests',
  'threed_weather_logs',
  'threed_farmbots',
  'threed_watering_schedules',
  
  // Traffic v0.10.0
  'traffic_chp_cad_incidents',
  'traffic_chp_centers',
  'traffic_chp_cases',
  'traffic_caltrans_lane_closures',
  'traffic_caltrans_districts',
  'traffic_caltrans_cctv_cameras',
  'traffic_bay_area_511_events',
  'traffic_calfire_incidents',
]);

export const projectThreeDMarkerTypeEnum = pgEnum('project_threed_marker_type', [
  'plantings',
  'beds',
  'characters',
  'farmbots',
  'models',
]);

export const projectThreeDMarkerPositionSourceEnum = pgEnum(
  'project_threed_marker_position_source',
  ['asset', 'runtime'],
);

// ============================================
// PROJECTS TABLE
// ============================================

export const project = pgTable('project', {
  id: serial('id').primaryKey(),
  userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
  sourceProjectId: integer('source_project_id'),
  duplicateRequestKey: uuid('duplicate_request_key'),
  duplicateRequestHash: text('duplicate_request_hash'),
  name: text('name').notNull(),
  description: text('description'),
  slug: text('slug').unique().notNull(),
  isActive: boolean('is_active').default(true),
  isPublic: boolean('is_public').default(false),
  // One WGS84 origin anchors every ThreeD module and Project marker rendered
  // together in this Project's persistent Scene.
  originLatitude: decimal('origin_latitude', { precision: 10, scale: 7 }),
  originLongitude: decimal('origin_longitude', { precision: 10, scale: 7 }),
  originAltitude: decimal('origin_altitude', { precision: 12, scale: 3 })
    .notNull()
    .default('0'),
  headingDegrees: decimal('heading_degrees', { precision: 8, scale: 3 })
    .notNull()
    .default('0'),
  metersPerSceneUnit: decimal('meters_per_scene_unit', { precision: 12, scale: 6 })
    .notNull()
    .default('0.304800'),
  // Exact surveyed pairs used to solve the current geographic transform.
  calibrationPointALocalX: decimal('calibration_point_a_local_x', { precision: 12, scale: 3 }),
  calibrationPointALocalZ: decimal('calibration_point_a_local_z', { precision: 12, scale: 3 }),
  calibrationPointALatitude: decimal('calibration_point_a_latitude', { precision: 10, scale: 7 }),
  calibrationPointALongitude: decimal('calibration_point_a_longitude', { precision: 10, scale: 7 }),
  calibrationPointBLocalX: decimal('calibration_point_b_local_x', { precision: 12, scale: 3 }),
  calibrationPointBLocalZ: decimal('calibration_point_b_local_z', { precision: 12, scale: 3 }),
  calibrationPointBLatitude: decimal('calibration_point_b_latitude', { precision: 10, scale: 7 }),
  calibrationPointBLongitude: decimal('calibration_point_b_longitude', { precision: 10, scale: 7 }),
  // Project-owned JSONB: threeDViewState and threeDArchitecture are merged by
  // the authenticated marker snapshot transaction. The editor holds a draft,
  // not a client mirror of this column; only successful Project Save persists it.
  config: jsonb('config').default({}),
  // Optional featured_image: App image path or HTTPS URL; null explicitly clears it.
  metadata: jsonb('metadata').default({}),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
}, (table) => ({
  userIdIdx: index('idx_projects_user_id').on(table.userId),
  slugIdx: uniqueIndex('idx_projects_slug').on(table.slug),
  activeIdx: index('idx_projects_active').on(table.isActive),
  sourceIdx: index('idx_project_source').on(table.sourceProjectId),
  sourceFk: foreignKey({
    name: 'project_source_fk',
    columns: [table.sourceProjectId],
    foreignColumns: [table.id],
  }).onDelete('set null'),
  duplicateRequestIdx: uniqueIndex('idx_project_duplicate_request').on(table.userId, table.duplicateRequestKey),
  duplicateRequestValid: check('project_duplicate_request_valid', sql`(${table.duplicateRequestKey} IS NULL AND ${table.duplicateRequestHash} IS NULL) OR (${table.userId} IS NOT NULL AND ${table.duplicateRequestKey} IS NOT NULL AND ${table.duplicateRequestHash} IS NOT NULL AND ${table.duplicateRequestHash} ~ '^[0-9a-f]{64}$')`),
}));

export const projectWalkthroughs = pgTable('project_walkthroughs', {
  id: serial('id').primaryKey(),
  userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
  projectId: integer('project_id').references(() => project.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 96 }).notNull(),
  objective: text('objective').notNull(),
  hints: jsonb('hints').$type<[string, string][]>().notNull(),
  revision: integer('revision').notNull().default(1),
}, table => [
  check('walkthrough_scope', sql`num_nonnulls(${table.userId}, ${table.projectId}) <= 1`),
  index('walkthrough_owner').on(table.userId, table.projectId),
]);

export const projectVersion = pgTable('project_version', {
  id: serial('id').primaryKey(),
  projectId: integer('project_id').notNull().references(() => project.id, { onDelete: 'cascade' }),
  ownerId: text('owner_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).default(sql`clock_timestamp()`).notNull(),
  snapshot: jsonb('snapshot').$type<ProjectVersionSnapshot>().notNull(),
  preview: text('preview'),
}, table => [
  index('project_version_history').on(table.ownerId, table.projectId, table.id),
  check('project_version_format', sql`${table.snapshot} ? 'version' and ${table.snapshot}->'version' = '1'::jsonb`),
  check('project_version_preview', sql`length(${table.preview}) <= 65536`),
]);

export const projectComment = pgTable('project_comment', {
  id: serial('id').primaryKey(),
  projectId: integer('project_id').notNull().references(() => project.id, { onDelete: 'cascade' }),
  ownerId: text('owner_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  authorId: text('author_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  versionId: integer('version_id').references(() => projectVersion.id, { onDelete: 'set null' }),
  requestKey: uuid('request_key').notNull(),
  body: text('body').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).default(sql`clock_timestamp()`).notNull(),
}, table => [
  unique('project_comment_request').on(table.authorId, table.requestKey),
  check('project_comment_length', sql`length(btrim(${table.body})) between 1 and 2000`),
  index('project_comment_thread').on(table.projectId, table.ownerId, table.id),
]);

export const projectCommentRead = pgTable('project_comment_read', {
  commentId: integer('comment_id').notNull().references(() => projectComment.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
}, table => [
  unique('project_comment_reader').on(table.userId, table.commentId),
]);

export const projectOrganization = pgTable('project_organization', {
  projectId: integer('project_id').notNull().references(() => project.id, { onDelete: 'cascade' }),
  ownerId: text('owner_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  revision: integer('revision').notNull().default(1),
  details: jsonb('details').$type<Organization>().notNull(),
}, table => [
  unique('project_organization_owner').on(table.ownerId, table.projectId),
  check('project_organization_revision', sql`${table.revision} > 0`),
]);

export const projectReview = pgTable('project_review', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: integer('project_id').notNull().references(() => project.id, { onDelete: 'cascade' }),
  ownerId: text('owner_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  reviewerId: text('reviewer_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  proposal: jsonb('proposal').$type<Proposal>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  decision: text('decision').$type<'approved' | 'changes'>(),
  feedback: text('feedback'),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
}, table => [
  index('project_review_owner').on(table.ownerId, table.projectId),
  check('project_review_people', sql`${table.ownerId} <> ${table.reviewerId}`),
  check('project_review_expiry', sql`${table.expiresAt} > ${table.createdAt}`),
  check('project_review_decision', sql`(${table.decision} is null and ${table.decidedAt} is null and ${table.feedback} is null) or
    (${table.decision} is not null and ${table.decision} in ('approved','changes') and ${table.decidedAt} is not null)`),
]);

// ============================================
// MODULE JUNCTION TABLES
// ============================================

export const projectUserPermissions = pgTable('project_user_permissions', {
  id: serial('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  projectId: integer('project_id').references(() => project.id, { onDelete: 'cascade' }),
  role: text('role').$type<'contributor' | 'editor' | 'blocked'>().notNull(),
}, table => [
  check('project_user_permissions_role', sql`${table.role} in ('contributor', 'editor') or (${table.role} = 'blocked' and ${table.projectId} is not null)`),
  uniqueIndex('project_user_permissions_specific').on(table.userId, table.projectId).where(sql`${table.projectId} is not null`),
  uniqueIndex('project_user_permissions_all').on(table.userId).where(sql`${table.projectId} is null`),
]);

export const projectShareInvitations = pgTable('project_share_invitations', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: integer('project_id').notNull().references(() => project.id, { onDelete: 'cascade' }),
  ownerUserId: text('owner_user_id').notNull(),
  recipientEmail: text('recipient_email').notNull(),
  role: text('role').$type<'support' | 'contributor' | 'editor'>().notNull(),
  reason: text('reason'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  acceptedAt: timestamp('accepted_at', { withTimezone: true }),
  acceptedByUserId: text('accepted_by_user_id'),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
}, table => [
  index('project_share_invite_project_idx').on(table.projectId, table.createdAt),
  index('project_share_invite_recipient_idx').on(table.recipientEmail, table.expiresAt),
  check('project_share_invite_role', sql`${table.role} in ('support', 'contributor', 'editor')`),
  check('project_share_invite_lifetime', sql`${table.expiresAt} > ${table.createdAt}`),
  check('project_share_invite_acceptance', sql`(${table.acceptedAt} is null) = (${table.acceptedByUserId} is null)`),
  check('project_share_invite_reason', sql`(${table.role} = 'support' and ${table.reason} is not null and char_length(trim(${table.reason})) between 1 and 500) or (${table.role} <> 'support' and ${table.reason} is null)`),
]);

// Retain the audit identities after a User or Project is removed.
export const projectSupportSessions = pgTable('project_support_sessions', {
  id: uuid('id').primaryKey().defaultRandom(),
  actorUserId: text('actor_user_id').notNull(),
  projectOwnerId: text('project_owner_id').notNull(),
  projectId: integer('project_id').notNull(),
  reason: text('reason').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  endedAt: timestamp('ended_at', { withTimezone: true }),
  invitationId: uuid('invitation_id'),
}, table => [
  uniqueIndex('project_support_sessions_invitation_unique').on(table.invitationId),
  index('idx_project_support_sessions_owner_created').on(table.projectOwnerId, table.createdAt),
  check('project_support_lifetime', sql`${table.expiresAt} > ${table.createdAt}`),
  check('project_support_reason_length', sql`char_length(trim(${table.reason})) between 1 and 500`),
]);

export const projectThreed = pgTable('project_threed', {
  id: serial('id').primaryKey(),
  userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
  projectId: integer('project_id').references(() => project.id, { onDelete: 'cascade' }),
  threedId: integer('threed_id').references(() => threed.id, { onDelete: 'cascade' }),
  config: jsonb('config').default({}),
  isActive: boolean('is_active').default(true),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
}, (table) => ({
  projectIdIdx: index('idx_project_threed_project_id').on(table.projectId),
  threedIdIdx: index('idx_project_threed_threed_id').on(table.threedId),
  uniqueProjectThreed: uniqueIndex('idx_project_threed_unique').on(table.projectId, table.threedId),
}));

export const projectTraffic = pgTable('project_traffic', {
  id: serial('id').primaryKey(),
  userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
  projectId: integer('project_id').references(() => project.id, { onDelete: 'cascade' }),
  trafficId: integer('traffic_id').references(() => traffic.id, { onDelete: 'cascade' }),
  config: jsonb('config').default({}),
  isActive: boolean('is_active').default(true),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
}, (table) => ({
  projectIdIdx: index('idx_project_traffic_project_id').on(table.projectId),
  trafficIdIdx: index('idx_project_traffic_traffic_id').on(table.trafficId),
  uniqueProjectTraffic: uniqueIndex('idx_project_traffic_unique').on(table.projectId, table.trafficId),
}));

export const projectMultimedia = pgTable('project_multimedia', {
  id: serial('id').primaryKey(),
  userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
  projectId: integer('project_id').references(() => project.id, { onDelete: 'cascade' }),
  multimediaId: integer('multimedia_id').references(() => multimedia.id, { onDelete: 'cascade' }),
  config: jsonb('config').default({}),
  isActive: boolean('is_active').default(true),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
}, (table) => ({
  projectIdIdx: index('idx_project_multimedia_project_id').on(table.projectId),
  multimediaIdIdx: index('idx_project_multimedia_multimedia_id').on(table.multimediaId),
  uniqueProjectMultimedia: uniqueIndex('idx_project_multimedia_unique').on(table.projectId, table.multimediaId),
}));

// ============================================
// ✅ UPDATED: SINGLE ASSET JUNCTION TABLE with moduleId
// ============================================

export const projectAssets = pgTable('project_assets', {
  id: serial('id').primaryKey(),
  userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
  projectId: integer('project_id').references(() => project.id, { onDelete: 'cascade' }),
  moduleId: integer('module_id').notNull(), // ✅ NEW: References the specific module
  moduleType: text('module_type').notNull(), // ✅ NEW: 'multimedia', 'threed', 'traffic'
  assetType: assetTypeEnum('asset_type').notNull(),
  assetId: integer('asset_id').notNull(),
  config: jsonb('config').default({}),
  isActive: boolean('is_active').default(true),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
}, (table) => ({
  projectIdIdx: index('idx_project_assets_project_id').on(table.projectId),
  moduleIdIdx: index('idx_project_assets_module_id').on(table.moduleId),
  assetTypeIdx: index('idx_project_assets_asset_type').on(table.assetType),
  assetCompositeIdx: index('idx_project_assets_composite').on(table.projectId, table.moduleType, table.assetType, table.assetId),
  uniqueProjectAsset: uniqueIndex('idx_project_assets_unique').on(table.projectId, table.moduleId, table.assetType, table.assetId),
}));

// ============================================
// SAVED THREED PROJECT MARKER SNAPSHOT
// ============================================

/**
 * Current saved Runtime Marker state for a ThreeD Project.
 *
 * This table is written only by an explicit Project-save workflow. It is not
 * an animation-frame, physics, or MQTT event log. The source Sub-Module asset
 * remains addressable through markerType + sourceAssetId, while the saved
 * position and display payload reproduce the Project's current marker view.
 */
export const projectThreedMarkers = pgTable('project_threed_markers', {
  id: serial('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  projectId: integer('project_id')
    .notNull()
    .references(() => project.id, { onDelete: 'cascade' }),
  threedId: integer('threed_id')
    .notNull()
    .references(() => threed.id, { onDelete: 'cascade' }),

  markerType: projectThreeDMarkerTypeEnum('marker_type').notNull(),
  sourceAssetId: integer('source_asset_id').notNull(),
  markerId: text('marker_id').notNull(),
  name: text('name').notNull(),

  positionX: decimal('position_x', { precision: 12, scale: 3 }).notNull(),
  positionY: decimal('position_y', { precision: 12, scale: 3 }).notNull(),
  positionZ: decimal('position_z', { precision: 12, scale: 3 }).notNull(),
  // Geographic representation synchronized from the owning Project ThreeD
  // origin. These remain nullable until existing Project origins are configured
  // and their marker rows are backfilled.
  latitude: decimal('latitude', { precision: 10, scale: 7 }),
  longitude: decimal('longitude', { precision: 10, scale: 7 }),
  altitude: decimal('altitude', { precision: 12, scale: 3 }),
  positionSource: projectThreeDMarkerPositionSourceEnum('position_source')
    .notNull()
    .default('asset'),

  color: text('color').notNull(),
  icon: text('icon').notNull(),
  label: text('label').notNull(),
  isVisible: boolean('is_visible').notNull().default(true),
  isActive: boolean('is_active').notNull().default(true),
  data: jsonb('data').notNull().default({}),
  metadata: jsonb('metadata').notNull().default({}),

  savedAt: timestamp('saved_at').notNull().defaultNow(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
}, (table) => ({
  projectIdIdx: index('idx_project_threed_markers_project_id')
    .on(table.projectId),
  threedIdIdx: index('idx_project_threed_markers_threed_id')
    .on(table.threedId),
  ownerProjectIdx: index('idx_project_threed_markers_owner_project')
    .on(table.userId, table.projectId),
  uniqueRuntimeMarker: uniqueIndex('idx_project_threed_markers_unique_runtime')
    .on(table.projectId, table.markerId),
  typedRuntimeMarker: unique('idx_project_threed_markers_typed_runtime')
    .on(table.projectId, table.markerId, table.markerType),
}));

// ============================================
// RELATIONS
// ============================================

export const projectRelations = relations(project, ({ many }) => ({
  projectThreeds: many(projectThreed),
  projectTraffics: many(projectTraffic),
  projectMultimedias: many(projectMultimedia),
  projectAssets: many(projectAssets),
  projectThreedMarkers: many(projectThreedMarkers),
}));

export const projectAssetsRelations = relations(projectAssets, ({ one }) => ({
  project: one(project, {
    fields: [projectAssets.projectId],
    references: [project.id],
  }),
  user: one(user, {
    fields: [projectAssets.userId],
    references: [user.id],
  }),
}));

export const projectThreedMarkersRelations = relations(
  projectThreedMarkers,
  ({ one }) => ({
    project: one(project, {
      fields: [projectThreedMarkers.projectId],
      references: [project.id],
    }),
    threed: one(threed, {
      fields: [projectThreedMarkers.threedId],
      references: [threed.id],
    }),
    user: one(user, {
      fields: [projectThreedMarkers.userId],
      references: [user.id],
    }),
  }),
);
