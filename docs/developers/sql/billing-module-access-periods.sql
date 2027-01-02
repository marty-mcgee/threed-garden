-- Run once per database. Requires public.billing. No grants or backfill.
BEGIN;
SET LOCAL search_path = public;
SET LOCAL lock_timeout = '5s';

CREATE TABLE "billing_module_access_periods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"billing_id" integer NOT NULL,
	"live_mode" boolean NOT NULL,
	"stripe_account_id" text NOT NULL,
	"source_reference" text NOT NULL,
	"module_key" text NOT NULL,
	"plan_key" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "billing_module_period_source" UNIQUE("stripe_account_id","live_mode","module_key","source_reference"),
	CONSTRAINT "billing_module_period_module" CHECK ("billing_module_access_periods"."module_key" = 'building-standards'),
	CONSTRAINT "billing_module_period_plan" CHECK ("billing_module_access_periods"."plan_key" in ('plus', 'pro', 'ultra')),
	CONSTRAINT "billing_module_period_dates" CHECK (isfinite("billing_module_access_periods"."starts_at") and isfinite("billing_module_access_periods"."ends_at") and "billing_module_access_periods"."starts_at" < "billing_module_access_periods"."ends_at"),
	CONSTRAINT "billing_module_period_origin" CHECK (char_length("billing_module_access_periods"."stripe_account_id") between 1 and 255
    and char_length("billing_module_access_periods"."source_reference") between 1 and 255
    and "billing_module_access_periods"."stripe_account_id" !~ '[[:space:]]' and "billing_module_access_periods"."source_reference" !~ '[[:space:]]')
);


ALTER TABLE "billing_module_access_periods" ADD CONSTRAINT "billing_module_access_periods_billing_id_billing_id_fk" FOREIGN KEY ("billing_id") REFERENCES "public"."billing"("id") ON DELETE restrict ON UPDATE no action;

CREATE INDEX "billing_module_period_history" ON "billing_module_access_periods" USING btree ("billing_id","live_mode","stripe_account_id","module_key","starts_at");

COMMIT;
