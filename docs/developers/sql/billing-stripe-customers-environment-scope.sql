BEGIN;

ALTER TABLE billing_stripe_customers
  DROP CONSTRAINT billing_stripe_account_scope,
  DROP CONSTRAINT billing_stripe_customer_scope,
  DROP COLUMN stripe_account_id,
  ADD CONSTRAINT billing_stripe_account_scope UNIQUE (billing_id, live_mode),
  ADD CONSTRAINT billing_stripe_customer_scope UNIQUE (live_mode, customer_id);

COMMIT;
