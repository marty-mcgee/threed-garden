import { sql } from 'drizzle-orm';
import { boolean, check, index, integer, jsonb, pgTable, primaryKey, serial, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import { User } from '../auth';
import { project } from '../project';
import { threedScenarios } from '../threed';

/** Each Billing module record is a Paid Account owned by one User. */
export const billing = pgTable('billing', {
  id: serial('id').primaryKey(),
  userId: text('user_id').notNull().unique('billing_user_id_unique').references(() => User.id, { onDelete: 'cascade' }),
});

export const billingStripeCustomers = pgTable('billing_stripe_customers', {
  requestId: uuid('request_id').defaultRandom().primaryKey(),
  billingId: integer('billing_id').notNull().references(() => billing.id, { onDelete: 'cascade' }),
  liveMode: boolean('live_mode').notNull(),
  customerId: text('customer_id'),
  ownerName: text('owner_name'),
  ownerEmail: text('owner_email').notNull(),
  requestedAt: timestamp('requested_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [
  unique('billing_stripe_account_scope').on(table.billingId, table.liveMode),
  unique('billing_stripe_customer_scope').on(table.liveMode, table.customerId),
]);

export type ScenarioRunStep = {
  simulationId: number;
  name: string;
  resultRunId: string;
  parallelWithPrevious: boolean;
};

export const billingScenarioRuns = pgTable('billing_scenario_runs', {
  id: uuid('id').primaryKey(),
  userId: text('user_id').notNull().references(() => User.id, { onDelete: 'cascade' }),
  projectId: integer('project_id').notNull().references(() => project.id, { onDelete: 'cascade' }),
  scenarioId: integer('scenario_id').references(() => threedScenarios.id, { onDelete: 'set null' }),
  name: text('name').notNull(),
  steps: jsonb('steps').$type<ScenarioRunStep[]>().notNull(),
  status: text('status').$type<'open' | 'completed' | 'failed' | 'cancelled'>().notNull().default('open'),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  endedAt: timestamp('ended_at', { withTimezone: true }),
}, table => [
  index('billing_scenario_runs_owner_started').on(table.userId, table.startedAt),
  index('billing_scenario_runs_project').on(table.projectId),
  check('billing_scenario_runs_steps', sql`jsonb_typeof(${table.steps}) = 'array' and jsonb_array_length(${table.steps}) between 1 and 100`),
  check('billing_scenario_runs_lifecycle', sql`(${table.status} = 'open' and ${table.endedAt} is null) or (${table.status} in ('completed','failed','cancelled') and ${table.endedAt} is not null)`),
]);


export const billingCheckoutReceipts = pgTable('billing_checkout_receipts', {
  sessionId: text('session_id').primaryKey(),
  customerLink: uuid('customer_link').notNull().references(() => billingStripeCustomers.requestId, { onDelete: 'cascade' }),
  subscriptionId: text('subscription_id').notNull(),
  paymentStatus: text('payment_status').notNull(),
  eventCreated: integer('event_created').notNull(),
});

/** Approved subscriber prices for each configured Stripe environment. */
export const billingPlans = pgTable('billing_plans', {
  liveMode: boolean('live_mode').notNull(),
  stripePriceId: text('stripe_price_id').notNull(),
  stripeProductId: text('stripe_product_id').notNull(),
}, table => [
  primaryKey({ columns: [table.liveMode, table.stripePriceId] }),
  check('billing_plans_stripe_ids', sql`char_length(btrim(${table.stripePriceId})) between 1 and 255
    and char_length(btrim(${table.stripeProductId})) between 1 and 255`),
]);

/** Historical evidence only. Never infer current access from these rows. */
export const billingModuleAccessPeriods = pgTable('billing_module_access_periods', {
  id: uuid('id').defaultRandom().primaryKey(),
  billingId: integer('billing_id').notNull().references(() => billing.id, { onDelete: 'restrict' }),
  liveMode: boolean('live_mode').notNull(),
  stripeAccountId: text('stripe_account_id').notNull(),
  sourceReference: text('source_reference').notNull(),
  moduleKey: text('module_key').notNull(),
  planKey: text('plan_key').notNull(),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
  recordedAt: timestamp('recorded_at', { withTimezone: true }).defaultNow().notNull(),
}, table => [
  unique('billing_module_period_source').on(table.stripeAccountId, table.liveMode, table.moduleKey, table.sourceReference),
  index('billing_module_period_history').on(table.billingId, table.liveMode, table.stripeAccountId, table.moduleKey, table.startsAt),
  check('billing_module_period_module', sql`${table.moduleKey} = 'building-standards'`),
  check('billing_module_period_plan', sql`${table.planKey} in ('plus', 'pro', 'ultra')`),
  check('billing_module_period_dates', sql`isfinite(${table.startsAt}) and isfinite(${table.endsAt}) and ${table.startsAt} < ${table.endsAt}`),
  check('billing_module_period_origin', sql`char_length(${table.stripeAccountId}) between 1 and 255
    and char_length(${table.sourceReference}) between 1 and 255
    and ${table.stripeAccountId} !~ '[[:space:]]' and ${table.sourceReference} !~ '[[:space:]]'`),
]);
